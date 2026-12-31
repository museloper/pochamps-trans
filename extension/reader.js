// 블로그의 구축 기사 본문을 한국어로 바꿉니다. 포챔스 DB에서 연 기사와 포켓몬 대전 글로 보이는 글은 바로 번역하고,
// 팝업의 "지금 이 페이지 번역"으로 부르면 어떤 글이든 번역합니다.
(() => {
  if (globalThis.KDB_READER) { globalThis.KDB_READER.start(); return; } // 팝업에서 다시 부른 경우
  const { article } = globalThis.KDB;
  const { JAPANESE } = article;
  const BODY = '.entry-title, .entry-content, .o-noteContentHeader__title, .note-common-styles__textnote-body, article h1, main h1';
  const INLINE = new Set(['A', 'B', 'STRONG', 'EM', 'I', 'U', 'S', 'SPAN', 'FONT', 'MARK', 'SMALL', 'SUB', 'SUP', 'CODE', 'RUBY']);
  const IGNORE = 'script, style, noscript, textarea, pre, iframe, svg, [contenteditable="true"], .kdb-reader';

  const records = []; // { node, original, shown } 글자 노드, { added } 새로 넣은 노드, { element, hint } 원문 말풍선
  let state = 'idle'; // idle → working → done, 또는 original(원문 보기)
  let engine; // undefined: 아직 안 만듦, null: 내장 번역을 쓸 수 없음
  let names = [];
  let bar;
  let run = 0; // 번역을 새로 시작할 때마다 올라감. 주소가 바뀌면 하던 번역을 멈추는 데 씀
  const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

  const roots = () => {
    const found = [...document.querySelectorAll(BODY)];
    return found.length ? found : [document.querySelector('article') ?? document.querySelector('main') ?? document.body];
  };

  // 문단 안에서 줄바꿈(<br>)이나 그림으로 나뉜 한 줄. 글자 노드와 글자를 꾸미는 요소로만 이뤄짐
  function segments(root) {
    const out = [];
    const walk = (element) => {
      if (element.matches?.(IGNORE)) return;
      let current = [];
      const flush = () => { if (current.some((node) => JAPANESE.test(node.textContent))) out.push({ host: element, nodes: current }); current = []; };
      for (const node of element.childNodes) {
        if (node.nodeType === Node.TEXT_NODE) current.push(node);
        else if (node.nodeType !== Node.ELEMENT_NODE) continue;
        else if (INLINE.has(node.tagName) && !node.querySelector('br, img, div, p') && !node.matches(IGNORE)) current.push(node);
        else { flush(); walk(node); }
      }
      flush();
    };
    walk(root);
    return out;
  }

  const set = (node, text) => {
    if (node.data === text) return;
    records.push({ node, original: node.data, shown: text });
    node.data = text;
  };

  async function translateSegment({ host, nodes }, mt) {
    const original = nodes.map((node) => node.textContent).join('');
    const whole = await article.line(original, names, mt);
    if (whole === original) return;
    const elements = nodes.filter((node) => node.nodeType === Node.ELEMENT_NODE);
    const single = (element) => { // 글자 노드가 하나뿐인 요소만 통째 번역에 끼워 맞출 수 있음
      const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
      const first = walker.nextNode();
      return first && !walker.nextNode() ? first : null;
    };
    let placed = false;
    if (!elements.length) {
      const texts = nodes.filter((node) => node.data.trim());
      set(texts[0], whole);
      for (const node of texts.slice(1)) set(node, '');
      placed = true;
    } else if (elements.every((element) => !element.textContent.trim() || single(element))) {
      // 굵은 글씨·링크 안의 글자를 따로 번역해 전체 번역에서 그 자리를 찾음. 순서대로 다 찾으면 꾸밈을 유지한 채 바꿈
      const inner = [];
      for (const element of elements) inner.push(element.textContent.trim() ? (await article.line(element.textContent, names, mt)).trim() : '');
      const cuts = [];
      let from = 0;
      for (const text of inner) {
        const at = text ? whole.indexOf(text, from) : from;
        if (at < 0) { cuts.length = 0; break; }
        cuts.push([at, at + text.length]);
        from = at + text.length;
      }
      if (cuts.length === elements.length) {
        let position = 0;
        let index = 0;
        let slot = null; // 요소 사이의 글자를 담을 노드
        const put = (text) => {
          if (slot) set(slot, text);
          else if (text) { const added = document.createTextNode(text); records.push({ added }); (elements[index] ?? null) ? elements[index].before(added) : nodes.at(-1).after(added); }
        };
        for (const node of nodes) {
          if (node.nodeType === Node.TEXT_NODE) { if (slot) set(node, ''); else slot = node; continue; }
          put(whole.slice(position, cuts[index][0]));
          if (inner[index]) set(single(node), whole.slice(cuts[index][0], cuts[index][1]));
          position = cuts[index][1];
          index++;
          slot = null;
        }
        put(whole.slice(position));
        placed = true;
      }
    }
    if (!placed) { // 맞추지 못하면 글자 노드마다 따로 번역
      for (const node of nodes) {
        const walker = node.nodeType === Node.TEXT_NODE ? null : document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
        for (let text = walker ? walker.nextNode() : node; text; text = walker?.nextNode()) {
          if (JAPANESE.test(text.data)) set(text, await article.line(text.data, names, mt));
        }
      }
    }
    if (!host.hasAttribute('title') && host !== document.body) { // 마우스를 올리면 원문 표시
      records.push({ element: host, hint: true });
      host.setAttribute('title', host.textContent === original ? original.trim() : `${host.getAttribute('data-kdb-original') ?? ''}${original.trim()}`.slice(0, 600));
    }
  }

  // 확장 쪽에 하나 만들어 둔 번역기. 사이트마다 클릭을 요구받지 않음
  async function shared() {
    try {
      if (!(await chrome.runtime.sendMessage({ type: 'kdb-mt-open' }))?.ok) return null;
      if (!(await chrome.runtime.sendMessage({ type: 'kdb-mt-state' }))?.ready) return null;
      return { translate: async (text) => {
        const reply = await chrome.runtime.sendMessage({ type: 'kdb-mt', text });
        if (typeof reply?.text !== 'string') throw new Error('번역 실패');
        return reply.text;
      } };
    } catch { return null; }
  }

  async function createEngine() {
    try {
      const far = await shared();
      if (far) return far;
      if (!('Translator' in globalThis)) return null;
      const pair = { sourceLanguage: 'ja', targetLanguage: 'ko' };
      const availability = await globalThis.Translator.availability(pair);
      if (availability === 'unavailable') return null;
      if (availability === 'available') return await globalThis.Translator.create(pair);
      // 번역 모델을 처음 받을 때는 크롬이 사용자의 클릭을 요구함
      if (!navigator.userActivation?.isActive) return 'click';
      show('번역 모델을 받는 중… (처음 한 번)');
      return await globalThis.Translator.create({ ...pair, monitor(m) {
        m.addEventListener('downloadprogress', (event) => { if (state === 'working') show(`번역 모델을 받는 중… ${Math.round(event.loaded * 100)}%`); });
      } });
    } catch { return null; }
  }

  async function start() {
    if (state === 'working') return;
    if (state === 'done' || state === 'original') { flip(state === 'original'); return; }
    state = 'working';
    const mine = ++run;
    show('번역 준비 중…');
    const stored = (await chrome.storage.local.get({ kdbArticles: {} })).kdbArticles[key()];
    names = [...new Set([...(stored?.team ?? []), ...article.team(roots().map((root) => root.textContent).join('\n'))])];
    if (engine === undefined) engine = await createEngine();
    if (run !== mine) return;
    if (engine === 'click') {
      engine = undefined;
      state = 'idle';
      show('처음 한 번 번역 모델을 받아야 합니다', '받고 번역');
      return;
    }
    await pass(mine);
  }

  const cache = new Map(); // 번역기에 보낸 문장 → 결과. 페이지가 본문을 다시 그려도 바로 다시 채움
  const mt = async (text) => {
    if (!engine) return null;
    if (!cache.has(text)) cache.set(text, await engine.translate(text).catch(() => null));
    return cache.get(text);
  };
  const shownLines = new Set(); // 번역해 넣은 줄. 일본어가 조금 남았더라도 다시 번역하지 않음
  const lineOf = (segment) => segment.nodes.map((node) => node.textContent).join('');

  // 본문에서 아직 일본어인 줄을 모두 번역함
  async function pass(mine) {
    state = 'working';
    const todo = roots().flatMap(segments).filter((segment) => !shownLines.has(lineOf(segment)));
    let done = 0;
    for (const segment of todo) {
      if (run !== mine || state !== 'working') return;
      if (segment.host.isConnected) {
        await translateSegment(segment, mt).catch(() => {});
        shownLines.add(lineOf(segment));
      }
      if (++done % 5 === 0) show(`번역 중 ${done}/${todo.length}`);
    }
    if (run !== mine) return;
    state = 'done';
    show(engine ? '한국어로 번역됨' : '이름과 용어만 번역됨 (이 브라우저는 내장 번역 미지원)', '원문 보기');
    watcher.takeRecords(); // 방금 넣은 번역은 변화로 치지 않음
    watcher.observe(document.body, { childList: true, characterData: true, subtree: true });
  }

  // 번역한 뒤 페이지가 본문을 다시 그리거나(note) 더 불러오면 그 부분을 이어서 번역함
  let again;
  const watcher = new MutationObserver(() => {
    if (state !== 'done') return;
    clearTimeout(again);
    again = setTimeout(() => {
      if (state !== 'done') return;
      if (roots().flatMap(segments).some((segment) => !shownLines.has(lineOf(segment)))) pass(run);
    }, 400);
  });

  // 번역과 원문을 오감
  function flip(toKorean) {
    for (const record of records) {
      if (record.node) record.node.data = toKorean ? record.shown : record.original;
      else if (record.added) record.added.data = toKorean ? record.added.kdb ?? record.added.data : ((record.added.kdb ??= record.added.data), '');
    }
    state = toKorean ? 'done' : 'original';
    show(toKorean ? '한국어로 번역됨' : '원문 표시 중', toKorean ? '원문 보기' : '번역 보기');
  }

  const key = () => location.origin + location.pathname;

  // 화면 오른쪽 아래의 작은 안내 막대
  function show(text, action) {
    if (!bar) {
      const host = document.createElement('div');
      host.className = 'kdb-reader';
      host.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:2147483647;';
      const shadow = host.attachShadow({ mode: 'closed' });
      shadow.innerHTML = `<style>
        div { display:flex; align-items:center; gap:8px; padding:8px 10px 8px 14px; border-radius:999px; background:#1f2937; color:#fff;
          font:13px/1.4 system-ui,sans-serif; box-shadow:0 4px 14px rgb(0 0 0 / 25%); }
        button { all:unset; cursor:pointer; padding:4px 10px; border-radius:999px; background:#2563eb; font-weight:600; }
        button:focus-visible { outline:2px solid #fff; }
        button.close { background:none; padding:4px 6px; opacity:.7; font-weight:400; }
      </style><div><span></span><button class="act"></button><button class="close" aria-label="닫기">✕</button></div>`;
      bar = { host, label: shadow.querySelector('span'), act: shadow.querySelector('.act') };
      bar.act.addEventListener('click', start);
      shadow.querySelector('.close').addEventListener('click', () => host.remove());
      document.documentElement.append(host);
    }
    if (!bar.host.isConnected) document.documentElement.append(bar.host);
    bar.label.textContent = text;
    bar.act.textContent = action ?? '';
    bar.act.style.display = action ? '' : 'none';
  }

  globalThis.KDB_READER = { start, get state() { return state; } };

  // 번역할 글인지 살핌. 본문을 늦게 그리는 사이트가 있어 10초까지 기다림
  async function detect() {
    if (globalThis.KDB_READER_NOW) { start(); return; } // 팝업의 "지금 이 페이지 번역"
    const mine = run;
    const { kdbArticles } = await chrome.storage.local.get({ kdbArticles: {} });
    const known = Boolean(kdbArticles[key()]); // 포챔스 DB에서 연 기사
    for (let tries = 0; tries < 20; tries++) {
      if (run !== mine || state !== 'idle') return;
      const text = roots().map((root) => root.textContent).join('\n');
      if (JAPANESE.test(text) && (article.team(text).length >= 4 || (known && tries >= 4))) { start(); return; }
      await sleep(500);
    }
  }
  detect();

  // 새로 고침 없이 다른 글로 넘어가는 사이트(note 등): 주소가 바뀌면 처음부터 다시 살핌
  let href = location.href;
  setInterval(() => {
    if (location.href === href) return;
    href = location.href;
    run++;
    watcher.disconnect();
    shownLines.clear();
    records.length = 0;
    names = [];
    state = 'idle';
    bar?.host.remove();
    globalThis.KDB_READER_NOW = false;
    detect();
  }, 1000);
})();

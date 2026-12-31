// 화면의 텍스트를 한국어로 바꾸고, 사이트가 나중에 그리는 내용도 따라가며 번역합니다.
(() => {
  const { translate, translateTitle, clean, JAPANESE, title } = globalThis.KDB;
  const DEFAULTS = { enabled: true, showOriginal: false, machine: true };
  const ATTRIBUTES = ['placeholder', 'title', 'aria-label', 'alt', 'data-tooltip'];
  // 사용자가 지은 이름과 기사 제목은 우연히 사전과 겹쳐도 건드리지 않음
  const SKIP = [
    'script', 'style', 'noscript', 'textarea', 'code', 'pre', '[contenteditable="true"]', '.kdb-suggest',
    '.trainer-name', '.trainer-card-name', '.article-card-trainer', '[data-trainer-name]',
    '.article-card .card-footer', 'a[data-url]', '[data-title]', '.pokemon-articles ul.is-sr-only a',
    'footer.card-footer > a[target="_blank"]', '.card-header-title .media-content',
    'ins.adsbygoogle', '.google-auto-placed', '[id^="google"]', // 광고
  ].join(',');
  const POKEMON = [
    'a[href*="/pokemon/show/"]', '.pokemon-name', '[data-pokemon-name]', '.pokemon-basis-card__names',
    '.pokemon-floating-bar__name', '.pokemon-show-search__nav-label', '.ac-item:has(.poke-icon-96)', '.ac-item:has(.i-p)',
  ].join(',');

  const records = new Map(); // 노드 → { original, shown }. 끌 때 원문으로 되돌리는 데 사용
  const attrRecords = new Map(); // 요소 → Map(속성 → { original, shown })
  let settings = { ...DEFAULTS };
  let titleRecord = null;

  // 구축 기사 제목. 사용자가 쓴 글이라 일반 번역(SKIP)에서는 빼고, 카드의 파티를 참고해 따로 번역합니다.
  const ARTICLE_TITLE = 'footer.card-footer > a[target="_blank"] > span, a[data-url] > [data-link-title]';
  const TEAM = 'i.poke-icon-96[title], i.i-p[title], [data-pokemon-name]';
  const articles = new Map(); // 제목 요소 → { original, shown, hint }
  const machine = new Map(); // 내장 번역 결과: 문구 → 한국어 (실패하면 null)
  let translator; // undefined: 아직 안 만듦, null: 쓸 수 없음
  let articleTimer = 0;

  const compose = (result, original) => (
    settings.showOriginal && result.isName ? `${result.ko} (${clean(original)})` : result.ko
  );
  const keepSpaces = (original, text) => original.match(/^\s*/)[0] + text + original.match(/\s*$/)[0];

  function translateText(node) {
    const known = records.get(node);
    if (known?.shown === node.data) return;
    if (known) records.delete(node); // 사이트가 내용을 바꿨으므로 새 원문으로 취급
    if (!JAPANESE.test(node.data)) return;
    const parent = node.parentElement;
    if (!parent || parent.closest(SKIP)) return;
    if (parent.localName === 'title') return;
    if (parent.localName === 'option' && !parent.hasAttribute('value')) return; // 글자가 곧 전송값인 경우

    const label = parent.closest('.ac-label');
    if (label && label.childNodes.length > 1) {
      // 자동완성은 일치한 글자를 강조하느라 이름이 여러 조각으로 나뉘어 있음
      const whole = translate(label.textContent, { preferPokemon: Boolean(label.closest(POKEMON)) });
      if (whole) label.textContent = compose(whole, label.textContent);
      return;
    }
    const result = translate(node.data, { preferPokemon: Boolean(parent.closest(POKEMON)) });
    if (!result) return;
    const original = node.data;
    const shown = keepSpaces(original, compose(result, original));
    records.set(node, { original, shown });
    node.data = shown;
  }

  function translateAttribute(element, name) {
    const value = element.getAttribute(name);
    const known = attrRecords.get(element)?.get(name);
    if (known && known.shown === value) return;
    known && attrRecords.get(element).delete(name);
    if (!value || !JAPANESE.test(value) || element.closest(SKIP)) return;
    const result = translate(value, { preferPokemon: Boolean(element.closest(POKEMON)) });
    if (!result) return;
    const shown = compose(result, value);
    if (!attrRecords.has(element)) attrRecords.set(element, new Map());
    attrRecords.get(element).set(name, { original: value, shown });
    element.setAttribute(name, shown);
  }

  function translateTree(root) {
    if (root.nodeType === Node.TEXT_NODE) return translateText(root);
    if (root.nodeType !== Node.ELEMENT_NODE || root.matches('script, style')) return;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach(translateText);
    for (const name of ATTRIBUTES) {
      if (root.hasAttribute(name)) translateAttribute(root, name);
      root.querySelectorAll(`[${name}]`).forEach((element) => translateAttribute(element, name));
    }
  }

  function updateTitle() {
    if (!document.title || document.title === titleRecord?.shown) return;
    const original = document.title;
    const shown = translateTitle(original);
    if (shown === original) return;
    titleRecord = { original, shown };
    document.title = shown;
  }

  const originalName = (element) => (element.localName === 'i'
    ? attrRecords.get(element)?.get('title')?.original ?? element.getAttribute('title')
    : records.get(element.firstChild)?.original ?? element.textContent)?.trim();

  function translateArticle(element) {
    const known = articles.get(element);
    const original = known && element.textContent === known.shown ? known.original : element.textContent;
    if (!JAPANESE.test(original)) return;
    const card = element.closest('article, .card');
    const team = card ? [...card.querySelectorAll(TEAM)].map(originalName).filter(Boolean) : [];
    const prepared = title.prepare(clean(original), team);
    if (prepared.korean) return;
    const wanted = title.pending(prepared).filter((phrase) => title.phrase(phrase) === null && !machine.has(phrase));
    if (wanted.length && settings.machine) requestMachine(wanted);
    const shown = title.render(prepared, (phrase) => title.phrase(phrase) ?? machine.get(phrase) ?? null);
    const link = element.closest('a');
    if (!known) articles.set(element, { original, shown, hint: link.getAttribute('title') });
    else Object.assign(known, { original, shown });
    if (element.textContent !== shown) element.textContent = shown;
    if (link.getAttribute('title') !== clean(original)) link.setAttribute('title', clean(original)); // 마우스를 올리면 원문 표시
  }

  function scheduleArticles() {
    clearTimeout(articleTimer);
    articleTimer = setTimeout(() => { if (settings.enabled) document.querySelectorAll(ARTICLE_TITLE).forEach(translateArticle); }, 30);
  }

  // 사전에 없는 문구는 크롬 내장 번역(기기 안에서 동작)에 맡김. 번역 모델을 처음 받을 때는 사용자의 조작이 필요함
  async function requestMachine(phrases) {
    for (const phrase of phrases) machine.set(phrase, null);
    if (translator === undefined) translator = createTranslator();
    const engine = await translator;
    if (!engine) return;
    for (const phrase of phrases) {
      try {
        const result = (await engine.translate(phrase)).trim();
        const kept = (text) => (text.match(/(?<![A-Za-z])P\d+/gi) ?? []).map((p) => p.toUpperCase()).sort().join();
        if (result && !JAPANESE.test(result) && kept(result) === kept(phrase)) machine.set(phrase, result);
      } catch { /* 번역 실패: 원문 유지 */ }
    }
    scheduleArticles();
  }

  async function createTranslator() {
    try {
      if (!('Translator' in globalThis)) return null;
      const pair = { sourceLanguage: 'ja', targetLanguage: 'ko' };
      const state = await globalThis.Translator.availability(pair);
      if (state === 'unavailable') return null;
      if (state !== 'available' && !navigator.userActivation?.isActive) {
        await new Promise((resolve) => {
          const done = () => { for (const type of ['pointerdown', 'keydown']) document.removeEventListener(type, done, true); resolve(); };
          for (const type of ['pointerdown', 'keydown']) document.addEventListener(type, done, true);
        });
      }
      return await globalThis.Translator.create(pair);
    } catch { return null; }
  }

  const observer = new MutationObserver((mutations) => {
    for (const mutation of mutations) {
      if (mutation.type === 'childList') mutation.addedNodes.forEach(translateTree);
      else if (mutation.type === 'characterData') translateText(mutation.target);
      else translateAttribute(mutation.target, mutation.attributeName);
    }
    updateTitle();
    scheduleArticles();
    if (records.size > 20000) prune();
  });

  function prune() {
    for (const node of records.keys()) if (!node.isConnected) records.delete(node);
    for (const element of attrRecords.keys()) if (!element.isConnected) attrRecords.delete(element);
    for (const element of articles.keys()) if (!element.isConnected) articles.delete(element);
  }

  function start() {
    document.documentElement.classList.add('kdb-on'); // 그림 배너의 설명은 search.css에서 표시
    observer.observe(document.documentElement, {
      childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRIBUTES,
    });
    translateTree(document.documentElement);
    updateTitle();
    scheduleArticles();
  }

  function stop() {
    observer.disconnect();
    document.documentElement.classList.remove('kdb-on');
    for (const [node, { original, shown }] of records) if (node.data === shown) node.data = original;
    for (const [element, attrs] of attrRecords) {
      for (const [name, { original, shown }] of attrs) {
        if (element.getAttribute(name) === shown) element.setAttribute(name, original);
      }
    }
    clearTimeout(articleTimer);
    for (const [element, { original, shown, hint }] of articles) {
      if (element.textContent === shown) element.textContent = original;
      const link = element.closest('a');
      if (hint === null) link?.removeAttribute('title'); else link?.setAttribute('title', hint);
    }
    articles.clear();
    if (titleRecord && document.title === titleRecord.shown) document.title = titleRecord.original;
    records.clear();
    attrRecords.clear();
    titleRecord = null;
  }

  function apply(next) {
    settings = next;
    globalThis.KDB.enabled = settings.enabled;
    stop();
    if (settings.enabled) start();
    document.dispatchEvent(new CustomEvent('kdb-changed'));
  }

  // 그래프 글자(canvas.js)의 번역 요청에 답함
  // 기사를 열 때 그 카드의 파티를 기억해 둠. 블로그에서 본문을 번역할 때 줄임말을 푸는 데 씀
  const remember = async (event) => {
    const link = event.target.closest?.('footer.card-footer > a[target="_blank"], a[data-url]');
    if (!link) return;
    let key;
    try { const url = new URL(link.dataset.url || link.href); key = url.origin + url.pathname; } catch { return; }
    const card = link.closest('article, .card');
    const team = card ? [...card.querySelectorAll(TEAM)].map(originalName).filter(Boolean) : [];
    try {
      const { kdbArticles } = await chrome.storage.local.get({ kdbArticles: {} });
      kdbArticles[key] = { team, at: Date.now() };
      const recent = Object.entries(kdbArticles).sort((a, b) => b[1].at - a[1].at).slice(0, 60);
      await chrome.storage.local.set({ kdbArticles: Object.fromEntries(recent) });
    } catch { /* 저장하지 못해도 기사 열기는 그대로 */ }
  };
  for (const type of ['click', 'auxclick']) document.addEventListener(type, remember, true);

  document.addEventListener('kdb-ask', ({ detail }) => {
    const result = settings.enabled && typeof detail === 'string' ? translate(detail) : null;
    document.dispatchEvent(new CustomEvent('kdb-answer', { detail: result ? compose(result, detail) : detail }));
  });

  chrome.storage.sync.get(DEFAULTS).then(apply, () => apply({ ...DEFAULTS }));
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'sync') return;
    const next = { ...settings };
    for (const key of Object.keys(DEFAULTS)) if (changes[key]) next[key] = changes[key].newValue ?? DEFAULTS[key];
    apply(next);
  });
})();

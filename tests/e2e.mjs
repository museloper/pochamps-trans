// 실제 크롬(임시 프로필)에 확장을 설치하고 사이트에서 확인합니다. 사용법: node tests/e2e.mjs [pages|search|settings|sv|titles|article|real] [스크린샷 폴더]
// 다섯 묶음은 서로 독립이라 동시에 실행할 수 있습니다.
import { spawn } from 'node:child_process';
import { mkdtemp, rm, writeFile, mkdir, readFile, cp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
const CHROME = process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const SITE = 'https://champs.pokedb.tokyo';
const suite = process.argv[2] ?? 'pages';
const shots = resolve(process.argv[3] ?? 'dist/shots');
await mkdir(shots, { recursive: true });
// KDB_PROFILE: 번역 모델을 이미 받아 둔 프로필을 다시 쓸 때 (지우지 않음)
const profile = process.env.KDB_PROFILE ?? await mkdtemp(join(tmpdir(), 'kdb-'));
const scratch = await mkdtemp(join(tmpdir(), 'kdb-ext-'));
const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-pipe', '--enable-unsafe-extension-debugging', `--user-data-dir=${profile}`, '--no-first-run', '--window-size=1280,800', '--lang=ko', 'about:blank'], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
let nextId = 0, buffer = '';
const waiting = new Map(), errors = [];
chrome.stdio[4].setEncoding('utf8').on('data', (chunk) => {
  buffer += chunk;
  const parts = buffer.split('\0');
  buffer = parts.pop();
  for (const part of parts) {
    const message = JSON.parse(part);
    if (message.method === 'Runtime.exceptionThrown') {
      const d = message.params.exceptionDetails;
      const text = `${d.exception?.description ?? d.text}`;
      if (/chrome-extension:/.test(JSON.stringify(d))) errors.push(text);
    }
    const entry = waiting.get(message.id);
    if (!entry) continue;
    waiting.delete(message.id);
    message.error ? entry.reject(new Error(JSON.stringify(message.error))) : entry.resolve(message.result);
  }
});
const send = (method, params = {}, sessionId) => new Promise((res, reject) => {
  const id = ++nextId;
  const timer = setTimeout(() => { waiting.delete(id); reject(new Error(`응답 없음: ${method} ${params.expression?.slice(0, 80) ?? ''}`)); }, 12000);
  waiting.set(id, { resolve: (v) => { clearTimeout(timer); res(v); }, reject: (e) => { clearTimeout(timer); reject(e); } });
  chrome.stdio[3].write(`${JSON.stringify({ id, method, params, sessionId })}\0`);
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = 0;
const check = (label, ok, detail = '') => { if (!ok) failed++; console.log(`${ok ? 'OK  ' : 'FAIL'} ${label} ${ok ? '' : JSON.stringify(detail)}`); };
const watchdog = setTimeout(() => { console.error('시간 초과'); chrome.kill(); process.exit(1); }, suite === 'article' || suite === 'real' ? 170000 : suite === 'titles' ? 90000 : 55000);

async function tab(path) {
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const call = (method, params) => send(method, params, sessionId);
  await call('Runtime.enable'); await call('Page.enable');
  const run = async (expression) => {
    const { result, exceptionDetails } = await call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value;
  };
  const until = async (expression) => { for (let i = 0; i < 60; i++) { if (await run(expression)) return true; await sleep(150); } return false; };
  const open = async (to) => { await call('Page.navigate', { url: /^(chrome|https)/.test(to) ? to : SITE + to }); await sleep(300); await until('document.readyState !== "loading"'); await sleep(1500); };
  const shot = async (name) => { const { data } = await call('Page.captureScreenshot', { format: 'png' }); await writeFile(join(shots, `${name}.png`), Buffer.from(data, 'base64')); };
  await call('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
  await open(path);
  return { run, until, open, shot, call };
}
// 화면에 남은 일본어(사용자 이름, 기사 제목 영역 제외)
const LEFT = `(() => { const out = new Set(); const w = document.createTreeWalker(document.body, 4);
  while (w.nextNode()) { const p = w.currentNode.parentElement, t = w.currentNode.data.replace(/\\s+/g, ' ').trim();
    if (/[ぁ-ヿ一-龥]/.test(t) && !p.closest('script,style,dl.is-sr-only,.trainer-name,.trainer-card-name,.article-card-trainer,.card-header-title .media-content,ins.adsbygoogle,.google-auto-placed,[id^=google],.card-footer,ul.is-sr-only,.kdb-suggest')) out.add(t.slice(0, 90)); }
  return [...out]; })()`;
try {
  // real 묶음: 블로그 권한을 미리 준 사본을 만들어, 팝업에서 권한을 허용한 뒤와 같은 상태로 설치함
  let source = resolve('extension');
  if (suite === 'real') {
    source = join(scratch, 'ext');
    await cp(resolve('extension'), source, { recursive: true });
    const manifest = JSON.parse(await readFile(join(source, 'manifest.json'), 'utf8'));
    manifest.host_permissions = manifest.optional_host_permissions;
    await writeFile(join(source, 'manifest.json'), JSON.stringify(manifest));
  }
  const { id } = await send('Extensions.loadUnpacked', { path: source });
  const text = (t, selector) => t.run(`document.querySelector(${JSON.stringify(selector)})?.textContent.trim()`);

  if (suite === 'pages') {
    const paths = { home: '/', list: '/pokemon/list?rule=0', show: '/pokemon/show/0445-00?rule=0', speed: '/speed', article: '/article/search?rule=0', trainer: '/trainer/list?rule=0', chart: '/pokemon/chart', card: '/card', mask: '/tool/mask-team' };
    // 화면을 맨 앞에 둬야 캡처가 되므로 탭은 동시에 열되 결과는 하나씩 확인
    const tabs = await Promise.all(Object.entries(paths).map(async ([name, path], i) => { await sleep(i * 300); return [name, await tab(path)]; }));
    for (const [name, t] of tabs) {
      try {
        const left = await t.run(LEFT);
        console.log(`\n[${name}] ${await t.run('document.title')}\n  남은 일본어 ${left.length}: ${left.slice(0, 45).join(' | ')}`);
        await t.call('Page.bringToFront');
        await t.shot(name);
      } catch (error) { check(name, false, error.message); }
    }
  }

  if (suite === 'search') {
    const [home, article, list, card] = await Promise.all([tab('/'), tab('/article/search?rule=0'), tab('/pokemon/list?rule=0'), tab('/card')]);
    const type = (t, field, value) => t.run(`(() => { const i = document.querySelector('${field}'); i.focus(); i.value = ${JSON.stringify(value)}; i.dispatchEvent(new InputEvent('input', { bubbles: true })); return [...i.parentNode.querySelectorAll('.kdb-suggest span')].map(e => e.textContent); })()`);
    const enter = (t, field) => t.run(`document.querySelector('${field}').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))`);
    const P = '.pokemon-autocomplete', I = '.item-autocomplete';
    const partial = await type(home, P, '걀');
    check('입력 도중 검색', partial.includes('갸라도스'), partial);
    await type(home, P, '한카');
    await home.call('Page.bringToFront');
    await home.shot('search');
    await enter(home, P);
    check('한국어 검색으로 이동', await home.until(`location.pathname === '/pokemon/show/0445-00'`), await home.run('location.href'));
    const items = await type(article, I, '구애스');
    check('도구 검색', items[0] === '구애스카프', items);
    await enter(article, I);
    check('도구 선택값', await article.until(`document.querySelector('${I}').value === 'こだわりスカーフ'`), await article.run(`document.querySelector('${I}').value`));
    await type(article, P, '야도킹');
    await enter(article, P);
    await sleep(500);
    const options = await article.run(`[...document.querySelectorAll('.autocomplete-items > div')].map(e => e.textContent.trim())`);
    const visible = `[...document.querySelectorAll('[data-pokemon-item]')].filter(e => e.offsetParent).map(e => e.querySelector('.pokemon-name').textContent.trim())`;
    const all = (await list.run(visible)).length;
    await type(list, '#pokemon-filter-input', '가라르');
    await sleep(200);
    const filtered = await list.run(visible);
    check('랭킹 필터', filtered.length > 0 && filtered.length < all && filtered.every((n) => n.includes('가라르')), filtered);
    await type(list, '#pokemon-filter-input', 'ガブリアス');
    check('일본어 필터 유지', await list.until(`(${visible}).join() === '한카리아스'`), await list.run(visible));
    await type(list, '#pokemon-filter-input', '');
    check('필터 해제', await list.until(`(${visible}).length === ${all}`));
    const K = 'input[x-model="pokemonKeyword"]';
    await type(card, K, '한카');
    await enter(card, K);
    check('카드 포켓몬 검색', await card.until(`document.querySelector('.option-grid').textContent.includes('한카리아스')`), await card.run(`document.querySelector('.option-grid').textContent.trim().slice(0, 100)`));
    check('폼이 여럿이면 목록 표시', options.some((o) => o.includes('가라르')), options);
  }

  if (suite === 'settings') {
    const [show, popup] = await Promise.all([tab('/pokemon/show/0445-00?rule=0'), tab(`chrome-extension://${id}/popup.html`)]);
    const title = (expected) => show.until(`document.querySelector('h1.title').textContent.trim() === '${expected}'`);
    const click = (key) => popup.run(`document.getElementById('${key}').click()`);
    check('상세 제목', await title('한카리아스'), await text(show, 'h1.title'));
    const description = `[...document.querySelectorAll('.pokemon-basis-card__ability-description')].map(e => e.textContent.trim()).join()`;
    check('특성 설명', await show.until(`(${description}).includes('최대 HP의 1/8만큼') && !/[ぁ-ヿ]/.test(${description})`), await show.run(description));
    check('기술 이름', (await text(show, '.pokemon-trend__move-name')) === '지진', await text(show, '.pokemon-trend__move-name'));
    await show.run(`document.querySelector('.pokemon-trend__move-name').dispatchEvent(new MouseEvent('mouseenter'))`);
    check('기술 팝업', await show.until(`[...document.querySelectorAll('.move-detail-balloon__name')].some(e => e.textContent === '지진')`));
    check('바로가기 링크', (await popup.run(`[...document.querySelectorAll('nav a')].map(a => a.href).join()`)) === 'https://champs.pokedb.tokyo/,https://sv.pokedb.tokyo/');
    await popup.call('Page.bringToFront');
    await popup.shot('popup');
    await click('showOriginal');
    check('일본어 병기', await title('한카리아스 (ガブリアス)'), await text(show, 'h1.title'));
    await show.call('Page.bringToFront');
    await show.shot('both');
    await click('enabled');
    check('끄면 원문 복원', await title('ガブリアス') && await show.run(`document.title.startsWith('ガブリアス')`), await show.run('document.title'));
    check('끄면 특성 설명도 원문', (await show.run(description)).includes('接触技を受けると'), await show.run(description));
    await click('enabled');
    await click('showOriginal');
    check('다시 켜기', await title('한카리아스'), await text(show, 'h1.title'));
  }
  if (suite === 'titles') {
    const [search, show, sv, popup] = await Promise.all([tab('/article/search?rule=0'), tab('/pokemon/show/0445-00?rule=0'), tab('https://sv.pokedb.tokyo/article/search?rule=0'), tab(`chrome-extension://${id}/popup.html`)]);
    const TITLES = `[...document.querySelectorAll('footer.card-footer > a[target="_blank"] > span, a[data-url] > [data-link-title]')].filter(e => e.offsetParent)`;
    // 제목마다 [화면에 보이는 글, 마우스를 올리면 나오는 원문]
    const read = (t) => t.run(`${TITLES}.map(e => [e.textContent.trim(), e.closest('a').getAttribute('title')])`);
    const body = (text) => text.replace(/( - |｜| \| )[^】\]]*$/, ''); // 블로그·작성자 이름을 뺀 부분
    for (const [name, t] of [['기사 검색', search], ['포켓몬 상세', show], ['스칼렛·바이올렛', sv]]) {
      await t.until(`${TITLES}.some(e => e.closest('a').title)`);
      const rows = await read(t);
      const changed = rows.filter(([text, original]) => original && text !== original);
      const left = rows.filter(([text]) => /[ぁ-ゖァ-ヺ一-龥]/.test(body(text)));
      check(`${name}: 제목 번역`, rows.length > 0 && changed.length >= rows.length * 0.8, rows.slice(0, 3));
      console.log(`  [${name}] 제목 ${rows.length}개, 일본어가 남은 제목 ${left.length}개: ${left.slice(0, 6).map(([text]) => text).join(' | ')}`);
    }
    const first = `${TITLES}[0]`;
    const ranked = await search.run(`${TITLES}.map(e => e.textContent).find(t => /최종 \\d+위/.test(t))`);
    check('순위 표기', Boolean(ranked), ranked);
    await search.call('Page.bringToFront');
    await search.run(`document.querySelector('footer.card-footer').scrollIntoView({ block: 'center' })`);
    await search.shot('titles');
    // 사전에 없는 문구는 내장 번역으로. 번역 모델을 받으려면 실제 클릭이 필요함
    await search.run(`(() => { const card = document.querySelector('article.article-card').cloneNode(true); card.id = 'kdb-test'; card.querySelector('footer a').removeAttribute('title');
      card.querySelector('footer span').textContent = '【M-9 最終3位】たのしいカバマンダ'; document.querySelector('article.article-card').before(card); })()`);
    await search.call('Input.dispatchMouseEvent', { type: 'mousePressed', x: 5, y: 300, button: 'left', clickCount: 1 });
    await search.call('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 5, y: 300, button: 'left', clickCount: 1 });
    const fresh = `document.querySelector('#kdb-test footer span').textContent`;
    check('새 제목: 규칙 번역', await search.until(`${fresh}.includes('하마돈+보만다') && ${fresh}.includes('최종 3위')`), await search.run(fresh));
    let machine = false;
    for (let i = 0; i < 100 && !machine; i++) { machine = await search.run(`!/[ぁ-ヿ]/.test(${fresh})`); if (!machine) await sleep(300); }
    check('새 제목: 내장 번역', machine, await search.run(fresh));
    console.log(`  ${await search.run(fresh)}`);
    const before = await read(search);
    await popup.run(`document.getElementById('enabled').click()`);
    check('끄면 제목도 원문', await search.until(`${first}.textContent.trim() === ${JSON.stringify(before[1][1])} || ${TITLES}[1].textContent.trim() === ${JSON.stringify(before[1][1])}`), await search.run(`${TITLES}[1].textContent`));
    check('끄면 원문 표시도 제거', await search.run(`${TITLES}.every(e => !e.closest('a').hasAttribute('title'))`));
    await popup.run(`document.getElementById('enabled').click()`);
    check('다시 켜면 제목 번역', await search.until(`${TITLES}[1].textContent.trim() === ${JSON.stringify(before[1][0])}`), await search.run(`${TITLES}[1].textContent`));
  }
  if (suite === 'real') {
    const KANA = (body) => `(() => { const root = document.querySelector(${JSON.stringify(body)}); if (!root) return -1; const w = document.createTreeWalker(root, 4); let kana = 0;
      while (w.nextNode()) { const s = w.currentNode.data.trim(); if (s && !w.currentNode.parentElement.closest('script,style,pre') && /[ぁ-ゖァ-ヺ]/.test(s)) kana++; } return kana; })()`;
    const settle = async (t, body) => { let last = -2; for (let i = 0; i < 200; i++) { await sleep(1500); const now = await t.run(KANA(body)); if (now === last && now >= 0 && now <= 6) return now;
      if (now === last && i > 12 && await t.run(`Boolean(document.querySelector('.kdb-reader'))`) && !process.env.KDB_WAIT) return now; last = now; } return last; };
    const popup = await tab(`chrome-extension://${id}/popup.html`);
    await sleep(1500);
    check('권한이 있으면 자동 번역 스크립트 등록', await popup.run(`chrome.scripting.getRegisteredContentScripts().then(l => l.length)`) === 1);
    check('팝업 체크 표시', await popup.run(`document.getElementById('blogs').checked`));
    // 팝업에서 한 번 누르면 번역 모델을 받고, 그 뒤로는 어느 블로그에서든 클릭 없이 번역돼야 함
    await popup.call('Runtime.evaluate', { expression: 'warm()', userGesture: true, awaitPromise: true }).catch(() => {});
    for (let i = 0; i < 80 && await popup.run(`Translator.availability({ sourceLanguage: 'ja', targetLanguage: 'ko' })`) !== 'available'; i++) await sleep(1500);
    check('팝업에서 번역 모델 준비', await popup.run(`Translator.availability({ sourceLanguage: 'ja', targetLanguage: 'ko' })`) === 'available');
    // 1) 열기만 해도 번역
    const auto = await tab(process.env.KDB_HATENA ?? 'https://oniyan0916.hatenablog.com/entry/2026/12/05/212923');
    await auto.call('Page.bringToFront');
    let left = await settle(auto, '.entry-content');
    if (left > 6) { // 새 프로필에는 번역 모델이 없음: 안내 막대의 "받고 번역"을 실제 클릭으로 누름
      console.log('  번역 모델이 없어 안내 막대의 단추를 누름');
      for (const type of ['mousePressed', 'mouseReleased']) await auto.call('Input.dispatchMouseEvent', { type, x: 1168, y: 763, button: 'left', clickCount: 1 });
      left = await settle(auto, '.entry-content');
    }
    check('하테나: 열면 자동 번역', left >= 0 && left <= 6, left);
    await auto.shot('real-hatena');
    for (const [name, at] of [['real-hatena-body', 0.3], ['real-hatena-body2', 0.5]]) { // 글이 많은 본문 부분
      await auto.run(`window.scrollTo(0, document.querySelector('.entry-content').getBoundingClientRect().top + scrollY + document.querySelector('.entry-content').offsetHeight * ${at}); 0`);
      await sleep(800);
      await auto.shot(name);
    }
    // 같은 자리의 원문 (스토어용 전후 비교 그림에 씀)
    await auto.run(`window.scrollTo(0, document.querySelector('.entry-content').getBoundingClientRect().top + scrollY + document.querySelector('.entry-content').offsetHeight * 0.3); 0`);
    for (const type of ['mousePressed', 'mouseReleased']) await auto.call('Input.dispatchMouseEvent', { type, x: 1168, y: 763, button: 'left', clickCount: 1 });
    await sleep(800);
    await auto.shot('real-hatena-body-ja');
    check('안내 막대: 원문 보기', (await auto.run(KANA('.entry-content'))) > 50);
    for (const type of ['mousePressed', 'mouseReleased']) await auto.call('Input.dispatchMouseEvent', { type, x: 1168, y: 763, button: 'left', clickCount: 1 });
    await sleep(800);
    check('안내 막대: 번역 보기', (await auto.run(KANA('.entry-content'))) <= 6);
    // 2) 팝업 단추로 번역 (자동 번역 대상이 아닌 글: 포켓몬 이름이 적은 페이지)
    const note = await tab(process.env.KDB_NOTE ?? 'https://note.com/pokemons2/n/n0486fb758a66');
    await note.call('Page.bringToFront');
    const noteLeft = await settle(note, '.note-common-styles__textnote-body');
    check('note: 열면 자동 번역', noteLeft >= 0 && noteLeft <= 6, noteLeft);
    check('note: 제목도 번역', !/[ぁ-ゖァ-ヺ]/.test(await note.run(`document.querySelector('h1')?.textContent ?? 'あ'`)), await note.run(`document.querySelector('h1')?.textContent`));
    await note.shot('real-note');
    const reply = await popup.run(`chrome.tabs.query({ url: 'https://note.com/*' }).then(([t]) => chrome.runtime.sendMessage({ type: 'kdb-translate-tab', tabId: t.id }))`);
    check('팝업 단추: 이미 번역된 탭에 다시 넣어도 오류 없음', reply?.ok === true, reply);
  }
  if (suite === 'article') {
    // 블로그 접근은 사용자가 팝업에서 허용해야 하는 선택 권한이라, 여기서는 본문 번역 스크립트를 페이지에 직접 넣어 확인함
    const files = ['dict/names.js', 'dict/forms.js', 'dict/ui.js', 'dict/glossary.js', 'translator.js', 'titles.js', 'article.js', 'reader.js'];
    const sources = await Promise.all(files.map((file) => readFile(resolve('extension', file), 'utf8')));
    const pages = [['하테나 블로그', process.env.KDB_HATENA ?? 'https://oniyan0916.hatenablog.com/entry/2026/12/05/212923', '.entry-content'],
      ['note', process.env.KDB_NOTE ?? 'https://note.com/pokemons2/n/n0486fb758a66', '.note-common-styles__textnote-body']];
    for (const [name, url, body] of pages) {
      const t = await tab(url);
      await t.call('Page.bringToFront');
      if (!await t.until(`document.querySelector(${JSON.stringify(body)})?.textContent.length > 500`)) { check(`${name}: 본문 찾기`, false, url); continue; }
      const KANA = `(() => { const w = document.createTreeWalker(document.querySelector(${JSON.stringify(body)}), 4); let all = 0, kana = 0;
        while (w.nextNode()) { const s = w.currentNode.data.trim(); if (!s || w.currentNode.parentElement.closest('script,style,pre')) continue; all++; if (/[ぁ-ゖァ-ヺ]/.test(s)) kana++; } return [all, kana]; })()`;
      const before = await t.run(`document.querySelector(${JSON.stringify(body)}).innerText`);
      const [, kanaBefore] = await t.run(KANA);
      const links = await t.run(`document.querySelectorAll(${JSON.stringify(`${body} a`)}).length`);
      await t.run(`globalThis.chrome ??= {}; chrome.storage ??= { local: { get: async (defaults) => defaults } }; 0`);
      for (const source of sources) await t.run(`${source};0`);
      await t.call('Runtime.evaluate', { expression: 'KDB_READER.start()', userGesture: true });
      let done = false;
      for (let i = 0; i < 400 && !done; i++) { done = await t.run(`KDB_READER.state === 'done'`); if (!done) await sleep(300); }
      check(`${name}: 번역 완료`, done, await t.run('KDB_READER.state'));
      const [all, kana] = await t.run(KANA);
      check(`${name}: 본문이 한국어로`, kanaBefore > 30 && kana <= kanaBefore * 0.05, [all, kanaBefore, kana]);
      console.log(`  [${name}] 글자 노드 ${all}개, 일본어 ${kanaBefore} → ${kana}개`);
      check(`${name}: 링크 유지`, await t.run(`document.querySelectorAll(${JSON.stringify(`${body} a`)}).length`) === links, links);
      check(`${name}: 원문 말풍선`, await t.run(`[...document.querySelectorAll(${JSON.stringify(`${body} [title]`)})].some(e => /[ぁ-ゖ]/.test(e.title))`));
      await t.run(`document.querySelector(${JSON.stringify(body)}).scrollIntoView()`);
      await t.shot(`article-${name === 'note' ? 'note' : 'hatena'}`);
      await t.run('KDB_READER.start()'); // 원문 보기
      check(`${name}: 원문으로 되돌리기`, await t.run(`document.querySelector(${JSON.stringify(body)}).innerText`) === before);
      await t.run('KDB_READER.start()'); // 다시 번역 보기
      check(`${name}: 다시 번역 보기`, (await t.run(KANA))[1] === kana);
    }
    // 권한 없이 팝업 단추를 눌러도 오류 없이 안내만 나와야 함
    const popup = await tab(`chrome-extension://${id}/popup.html`);
    check('팝업: 본문 번역 항목', await popup.run(`Boolean(document.getElementById('blogs') && document.getElementById('translatePage'))`));
    check('서비스 워커 응답', (await popup.run(`chrome.runtime.sendMessage({ type: 'kdb-translate-tab', tabId: -1 }).then(r => r.ok)`)) === false);
  }
  if (suite === 'sv') {
    const SV = 'https://sv.pokedb.tokyo';
    const paths = { home: '/', list: '/pokemon/list?rule=0', show: '/pokemon/show/0149-00?rule=0', article: '/article/search?rule=0', trainer: '/trainer/list', speed: '/speed', chart: '/pokemon/chart' };
    const tabs = Object.fromEntries(await Promise.all(Object.entries(paths).map(async ([name, path], i) => { await sleep(i * 300); return [name, await tab(SV + path)]; })));
    for (const [name, t] of Object.entries(tabs)) {
      const left = await t.run(LEFT);
      console.log(`\n[${name}] ${await t.run('document.title')}\n  남은 일본어 ${left.length}: ${left.slice(0, 40).join(' | ')}`);
      await t.call('Page.bringToFront');
      await t.shot(`sv-${name}`);
    }
    const { home, list, article, trainer, chart, show } = tabs;
    // 그래프를 그릴 때 확장이 돌려준 글자를 모음
    const watch = `window.drawn = []; document.addEventListener('kdb-answer', (e) => drawn.push(e.detail)); document.dispatchEvent(new CustomEvent('kdb-changed'))`;
    await show.call('Page.bringToFront');
    await show.run(watch);
    const tooltip = await show.run(`[...document.querySelectorAll('[data-tooltip]')].find(e => e.textContent.trim() === '멀티스케일')?.dataset.tooltip`);
    check('특성 설명 말풍선', tooltip === 'HP가 꽉 찼을 때 받는 데미지가 줄어든다.', tooltip);
    check('원그래프 글자', await show.until(`drawn.includes('멀티스케일')`), await show.run('drawn.slice(0, 20)'));
    await chart.call('Page.bringToFront');
    await chart.run(watch);
    // 첫 번째 선의 가운데 점을 가리킴. 광고가 그래프를 덮을 때가 있어 이벤트를 그래프에 직접 보냄
    await chart.run(`(() => { const c = document.querySelector('canvas'); const r = c.getBoundingClientRect(); const d = Chart.getChart(c).getDatasetMeta(0).data; const p = d[Math.floor(d.length / 2)]; c.dispatchEvent(new MouseEvent('mousemove', { clientX: r.x + p.x, clientY: r.y + p.y, bubbles: true })); })()`);
    await sleep(500);
    const tips = await chart.run('drawn');
    check('추이 그래프 말풍선', tips.length > 0 && tips.every((x) => /^[가-힣].*: \d+$/.test(x)), tips);
    await chart.shot('sv-chart');
    const caption = `getComputedStyle(document.querySelector('a:has(> img[src*="banner_article_search"])'), '::after').content`;
    check('배너 설명', (await home.run(caption)).includes('상위 구축 기사 모음'), await home.run(caption));
    const popup = await tab(`chrome-extension://${id}/popup.html`);
    await popup.run(`document.getElementById('enabled').click()`);
    check('끄면 그래프도 원문', await chart.until(`(() => { let a; const f = (e) => { a = e.detail; }; document.addEventListener('kdb-answer', f); document.dispatchEvent(new CustomEvent('kdb-ask', { detail: 'カイリュー' })); document.removeEventListener('kdb-answer', f); return a === 'カイリュー'; })()`));
    check('끄면 배너 설명도 사라짐', await home.until(`${caption} === 'none'`), await home.run(caption));
    await popup.run(`document.getElementById('enabled').click()`);
    check('다시 켜면 배너 설명 표시', await home.until(`${caption} !== 'none'`));
    const type = (t, field, value) => t.run(`(() => { const i = document.querySelector('${field}'); i.focus(); i.value = ${JSON.stringify(value)}; i.dispatchEvent(new InputEvent('input', { bubbles: true })); return [...i.parentNode.querySelectorAll('.kdb-suggest span')].map(e => e.textContent); })()`);
    const enter = (t, field) => t.run(`document.querySelector('${field}').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))`);
    const value = (field) => article.run(`document.querySelector('${field}').value`);
    const names = await trainer.run(`[...document.querySelectorAll('td.trainer-name')].filter(e => /[ぁ-ヿ]/.test(e.textContent)).length`);
    check('트레이너 이름 유지', names > 0, names);
    const P = '.pokemon-autocomplete', T = '.tera-autocomplete', I = '.item-autocomplete';
    for (const [field, query, ja] of [[P, '망나', 'カイリュー'], [T, '강철', 'はがね'], [I, '구애스', 'こだわりスカーフ']]) {
      await type(article, field, query);
      await enter(article, field);
      check(`기사 검색 ${query}`, await article.until(`document.querySelector('${field}').value === '${ja}' && !document.querySelector('.autocomplete-items')`), await value(field));
    }
    const visible = `[...document.querySelectorAll('[data-pokemon-name][data-category]')].filter(e => e.offsetParent).map(e => e.querySelector('.pokemon-ranking-name').textContent.trim())`;
    const L = 'form[action="#"] input[name="pokemon"]';
    const all = (await list.run(visible)).length;
    await type(list, L, '버드');
    const filtered = await list.run(visible);
    check('랭킹 필터', filtered.length > 0 && filtered.length < all && filtered.every((n) => n.includes('버드')), filtered);
    await type(list, L, '');
    check('필터 해제', (await list.run(visible)).length === all);
    const H = 'form[action="/pokemon/list"] input[name="name"]';
    await type(home, H, '망나');
    await enter(home, H);
    check('홈 검색', await home.until(`location.pathname.startsWith('/pokemon/') && document.body?.textContent.includes('망나뇽')`), await home.run('location.href'));
    console.log(await home.run('decodeURI(location.href)'));
  }
  check('확장 오류 없음', errors.length === 0, errors);
} finally {
  clearTimeout(watchdog);
  await Promise.race([send('Browser.close').catch(() => {}), sleep(3000)]);
  chrome.kill();
  await sleep(500);
  if (!process.env.KDB_PROFILE) await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }).catch(() => {});
  await rm(scratch, { recursive: true, force: true }).catch(() => {});
}
console.log(failed ? `실패 ${failed}건` : '모두 통과');
process.exit(failed ? 1 : 0);

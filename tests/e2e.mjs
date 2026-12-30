// 실제 크롬(임시 프로필)에 확장을 설치하고 사이트에서 확인합니다. 사용법: node tests/e2e.mjs [pages|search|settings|sv] [스크린샷 폴더]
// 네 묶음은 서로 독립이라 동시에 실행할 수 있습니다.
import { spawn } from 'node:child_process';
import { mkdtemp, rm, writeFile, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
const CHROME = process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const SITE = 'https://champs.pokedb.tokyo';
const suite = process.argv[2] ?? 'pages';
const shots = resolve(process.argv[3] ?? 'dist/shots');
await mkdir(shots, { recursive: true });
const profile = await mkdtemp(join(tmpdir(), 'kdb-'));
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
const watchdog = setTimeout(() => { console.error('시간 초과'); chrome.kill(); process.exit(1); }, 55000);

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
  const { id } = await send('Extensions.loadUnpacked', { path: resolve('extension') });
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
    await click('enabled');
    await click('showOriginal');
    check('다시 켜기', await title('한카리아스'), await text(show, 'h1.title'));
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
  await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }).catch(() => {});
}
console.log(failed ? `실패 ${failed}건` : '모두 통과');
process.exit(failed ? 1 : 0);

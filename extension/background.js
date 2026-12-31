// 구축 기사 본문 번역을 블로그 페이지에 넣는 일을 맡습니다.
// 블로그 접근 권한은 사용자가 팝업에서 켤 때만 받고(선택 권한), 켜져 있는 동안만 자동 번역 스크립트를 등록합니다.
const BLOGS = [
  'https://*.hatenablog.com/*', 'https://*.hatenablog.jp/*', 'https://*.hateblo.jp/*', 'https://*.hatenadiary.jp/*', 'https://*.hatenadiary.com/*',
  'https://note.com/*', 'https://pokesol.app/*',
];
const FILES = ['dict/names.js', 'dict/forms.js', 'dict/ui.js', 'dict/glossary.js', 'translator.js', 'titles.js', 'article.js', 'reader.js'];
const ID = 'kdb-reader';

async function sync() {
  const granted = await chrome.permissions.contains({ origins: BLOGS });
  const registered = (await chrome.scripting.getRegisteredContentScripts({ ids: [ID] })).length > 0;
  if (granted && !registered) await chrome.scripting.registerContentScripts([{ id: ID, matches: BLOGS, js: FILES, runAt: 'document_idle' }]);
  if (!granted && registered) await chrome.scripting.unregisterContentScripts({ ids: [ID] });
}

chrome.runtime.onInstalled.addListener(sync);
chrome.runtime.onStartup.addListener(sync);
chrome.permissions.onAdded.addListener(sync);
chrome.permissions.onRemoved.addListener(sync);

// 번역기를 돌릴 보이지 않는 문서를 준비함 (offscreen.js)
let opening;
async function openTranslator() {
  if (await chrome.offscreen.hasDocument()) return;
  opening ??= chrome.offscreen.createDocument({ url: 'offscreen.html', reasons: ['WORKERS'], justification: '크롬 내장 번역기로 구축 기사 본문을 이 컴퓨터 안에서 번역합니다.' }).finally(() => { opening = undefined; });
  await opening;
}

// 팝업의 "이 페이지 번역": 지금 보고 있는 탭에만 한 번 넣음 (activeTab)
chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (message?.type === 'kdb-mt-open') {
    openTranslator().then(() => respond({ ok: true }), (error) => respond({ ok: false, error: String(error?.message ?? error) }));
    return true;
  }
  if (message?.type !== 'kdb-translate-tab') return undefined;
  (async () => {
    try {
      const target = { tabId: message.tabId };
      await chrome.scripting.executeScript({ target, func: () => { globalThis.KDB_READER_NOW = true; } });
      await chrome.scripting.executeScript({ target, files: FILES });
      respond({ ok: true });
    } catch (error) {
      respond({ ok: false, error: String(error?.message ?? error) });
    }
  })();
  return true;
});

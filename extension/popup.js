const DEFAULTS = { enabled: true, showOriginal: false, machine: true };
const inputs = Object.keys(DEFAULTS).map((key) => document.getElementById(key));
const BLOGS = chrome.runtime.getManifest().optional_host_permissions;
const status = (text) => { document.getElementById('status').textContent = text; };
const sync = () => { for (const id of ['showOriginal', 'machine']) document.getElementById(id).disabled = !document.getElementById('enabled').checked; };

chrome.storage.sync.get(DEFAULTS).then((settings) => {
  for (const input of inputs) {
    input.checked = settings[input.id];
    input.addEventListener('change', () => {
      sync();
      chrome.storage.sync.set({ [input.id]: input.checked });
    });
  }
  sync();
});

// 번역 모델을 처음 받을 때는 크롬이 클릭을 요구하므로, 팝업에서 누른 김에 받아 둠
const PAIR = { sourceLanguage: 'ja', targetLanguage: 'ko' };
async function warm() {
  try {
    if (!('Translator' in globalThis) || await globalThis.Translator.availability(PAIR) === 'available') return;
    status('번역 모델을 받는 중… (처음 한 번, 이 창을 닫지 마세요)');
    const made = await globalThis.Translator.create({ ...PAIR, monitor(m) {
      m.addEventListener('downloadprogress', (event) => status(`번역 모델을 받는 중… ${Math.round(event.loaded * 100)}% (이 창을 닫지 마세요)`));
    } });
    made.destroy?.();
    status('번역 모델을 받았습니다.');
  } catch { /* 페이지 쪽 안내 막대에서 다시 받을 수 있음 */ }
}

// 구축 기사 본문: 블로그 접근 권한은 사용자가 켤 때만 요청함
const blogs = document.getElementById('blogs');
chrome.permissions.contains({ origins: BLOGS }).then((granted) => { blogs.checked = granted; });
blogs.addEventListener('change', async () => {
  const warming = blogs.checked ? warm() : null;
  const done = blogs.checked ? await chrome.permissions.request({ origins: BLOGS }) : await chrome.permissions.remove({ origins: BLOGS });
  if (!done) blogs.checked = !blogs.checked;
  else if (blogs.checked) { await warming; status('켜졌습니다. 이미 열어 둔 기사는 새로 고침하면 번역됩니다.'); }
});

document.getElementById('translatePage').addEventListener('click', async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) { status('이 페이지에서는 쓸 수 없습니다.'); return; }
  await warm();
  const result = await chrome.runtime.sendMessage({ type: 'kdb-translate-tab', tabId: tab.id });
  status(result?.ok ? '번역을 시작했습니다. 페이지 오른쪽 아래를 확인하세요.' : `이 페이지에는 넣을 수 없습니다. ${result?.error ?? ''}`);
});

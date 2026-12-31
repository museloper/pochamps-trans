// 보이지 않는 확장 문서에서 크롬 내장 번역기를 돌립니다.
// 블로그 페이지 안에서 번역기를 만들면 크롬이 사이트마다 클릭을 한 번씩 요구하므로, 확장 쪽에 하나만 만들어 함께 씁니다.
// 받은 문장은 이 컴퓨터 안에서만 번역되고 어디에도 저장하거나 보내지 않습니다.
const PAIR = { sourceLanguage: 'ja', targetLanguage: 'ko' };
let engine;

async function get() {
  if (engine) return engine;
  if (!('Translator' in globalThis)) return null;
  if (await globalThis.Translator.availability(PAIR) !== 'available') return null; // 모델을 아직 안 받음: 팝업이나 페이지에서 클릭이 필요
  engine = await globalThis.Translator.create(PAIR);
  return engine;
}

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (message?.type === 'kdb-mt-state') {
    get().then((found) => respond({ ready: Boolean(found) }), () => respond({ ready: false }));
    return true;
  }
  if (message?.type === 'kdb-mt') {
    get().then((found) => (found ? found.translate(message.text) : null)).then((text) => respond({ text }), () => respond({ text: null }));
    return true;
  }
  return undefined;
});

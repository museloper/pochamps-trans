// 그래프 글자 번역. 캔버스에 그려지는 글자는 화면 요소가 아니라서, 그리기 직전에 바꿉니다.
// 페이지의 그리기 함수를 바꿔야 하므로 페이지 쪽(MAIN world)에서 실행되고, 번역은 content.js에 이벤트로 물어봅니다.
(() => {
  const JAPANESE = /[ぁ-ヿ一-龥]/;
  const cache = new Map();
  let answer = null;
  document.addEventListener('kdb-answer', (event) => { answer = event.detail; });

  function convert(text) {
    if (typeof text !== 'string' || !JAPANESE.test(text)) return text;
    if (!cache.has(text)) {
      answer = null;
      document.dispatchEvent(new CustomEvent('kdb-ask', { detail: text })); // 이벤트는 바로 처리되므로 여기서 답이 채워짐
      if (answer === null) return text;
      cache.set(text, answer);
    }
    return cache.get(text);
  }

  // measureText도 함께 바꿔야 말풍선 크기가 번역된 글자에 맞음
  const proto = CanvasRenderingContext2D.prototype;
  for (const method of ['fillText', 'strokeText', 'measureText']) {
    const native = proto[method];
    proto[method] = function (text, ...rest) { return native.call(this, convert(text), ...rest); };
  }

  // 설정이 바뀌면 이미 그려진 그래프를 다시 그림
  document.addEventListener('kdb-changed', () => {
    cache.clear();
    for (const canvas of document.querySelectorAll('canvas')) globalThis.Chart?.getChart?.(canvas)?.update('none');
  });
})();

// 한국어 검색: 한글을 입력하면 후보를 보여주고, 고르면 일본어 이름으로 바꿔 사이트의 검색에 넘깁니다.
(() => {
  const { item, JAPANESE } = globalThis.KDB;
  const NAMES = globalThis.KDB_NAMES;
  const HANGUL = /[ㄱ-ㅎㅏ-ㅣ가-힣]/;
  const ITEM_FIELDS = '.item-autocomplete, input[x-model="itemKeyword"]';
  const TYPE_FIELDS = '.terastal-autocomplete, .tera-autocomplete';
  const FORM_FIELD = 'form[action="/pokemon/list"] input[name="name"]'; // 자동완성 없이 폼으로만 검색하는 입력창
  const FIELDS = `.pokemon-autocomplete, input[x-model="pokemonKeyword"], ${TYPE_FIELDS}, ${FORM_FIELD}, ${ITEM_FIELDS}`;
  const LIST_FILTER = '#pokemon-filter-input, form[action="#"] input[name="pokemon"]';
  const MAX = 12;
  // 자모로 풀어서 비교하면 "갸라"를 치는 도중의 "걀"도 "갸라도스"와 맞음
  const JAMO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
  const TAIL = ['', 'ㄱ', 'ㄲ', 'ㄱㅅ', 'ㄴ', 'ㄴㅈ', 'ㄴㅎ', 'ㄷ', 'ㄹ', 'ㄹㄱ', 'ㄹㅁ', 'ㄹㅂ', 'ㄹㅅ', 'ㄹㅌ', 'ㄹㅍ', 'ㄹㅎ', 'ㅁ', 'ㅂ', 'ㅂㅅ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];
  const decompose = (text) => [...text.toLowerCase().replace(/[\s()]/g, '')].map((char) => {
    const code = char.charCodeAt(0) - 0xac00;
    if (code < 0 || code > 11171) return char;
    return JAMO[Math.floor(code / 588)] + String.fromCharCode(0x314f + Math.floor((code % 588) / 28)) + TAIL[code % 28];
  }).join('');

  const indexes = {};
  let state = null; // { input, list, matches, active }

  function buildIndex(kind) {
    const entries = new Map(); // 한국어 → 일본어
    const add = (ja, ko) => { if (ko && !entries.has(ko)) entries.set(ko, ja); };
    if (kind === 'pokemon') {
      for (const [ja, ko] of Object.entries(NAMES.pokemon)) if (JAPANESE.test(ja)) add(ja, ko);
    } else if (kind === 'item') {
      for (const [ja, ko] of Object.entries(NAMES.item)) if (JAPANESE.test(ja)) add(ja, ko);
      for (const ja of ['アブソルナイトＺ', 'ガブリアスナイトＺ', 'ルカリオナイトＺ']) add(ja, item(ja));
    } else {
      for (const [ja, ko] of Object.entries(NAMES.type)) if (JAPANESE.test(ja)) add(ja, ko);
    }
    return [...entries].map(([ko, ja]) => ({ ko, ja, key: decompose(ko) }));
  }

  const kindOf = (input) => (input.matches(ITEM_FIELDS) ? 'item' : input.matches(TYPE_FIELDS) ? 'type' : 'pokemon');

  function search(input) {
    const kind = kindOf(input);
    const entries = (indexes[kind] ??= buildIndex(kind));
    const query = decompose(input.value);
    return entries
      .map((entry) => ({ entry, at: entry.key.indexOf(query) }))
      .filter(({ at }) => at >= 0)
      .sort((a, b) => (a.at > 0) - (b.at > 0) || a.entry.key.length - b.entry.key.length)
      .slice(0, MAX)
      .map(({ entry }) => entry);
  }

  function close() {
    state?.list.remove();
    state = null;
  }

  function highlight(index) {
    state.active = index;
    [...state.list.children].forEach((row, i) => {
      row.classList.toggle('is-active', i === index);
      row.setAttribute('aria-selected', String(i === index));
      if (i === index) row.scrollIntoView({ block: 'nearest' });
    });
  }

  function open(input) {
    close();
    input.parentNode.querySelectorAll('.autocomplete-items').forEach((list) => list.remove());
    const matches = search(input);
    if (!matches.length) return;
    const list = document.createElement('div');
    list.className = 'kdb-suggest';
    list.setAttribute('role', 'listbox');
    matches.forEach((entry, index) => {
      const row = document.createElement('div');
      row.setAttribute('role', 'option');
      const ko = document.createElement('span');
      ko.textContent = entry.ko;
      const ja = document.createElement('small');
      ja.textContent = entry.ja;
      row.append(ko, ja);
      row.addEventListener('mousedown', (event) => { event.preventDefault(); pick(entry); });
      row.addEventListener('mouseenter', () => highlight(index));
      list.append(row);
    });
    input.parentNode.append(list);
    state = { input, list, matches, active: 0 };
    highlight(0);
  }

  // 일본어 이름을 넣고 사이트의 자동완성을 띄움. 폼이 여럿이면 사용자가 그 목록에서 고름
  function pick(entry) {
    const { input } = state;
    close();
    input.value = entry.ja;
    if (input.matches(FORM_FIELD)) return input.form.requestSubmit();
    input.dispatchEvent(new Event('input', { bubbles: true }));
    let tries = 0;
    const timer = setInterval(() => {
      const options = input.parentNode.querySelectorAll('.autocomplete-items [role="option"], .autocomplete-items > div');
      if (options.length === 1) options[0].click();
      if (options.length || ++tries > 40) clearInterval(timer);
    }, 50);
  }

  // 랭킹 페이지의 필터는 목록에 보이는 한국어 이름으로 직접 거름
  function filterList(event) {
    const cards = document.querySelectorAll('[data-pokemon-item], [data-pokemon-name][data-category]');
    const korean = globalThis.KDB.enabled && HANGUL.test(event.target.value);
    const query = korean ? decompose(event.target.value) : '';
    if (korean) {
      event.stopImmediatePropagation();
      window.dispatchEvent(new CustomEvent('filter-pokemon', { detail: '' })); // 사이트 쪽 필터는 비워 둠
    }
    for (const card of cards) {
      const name = card.querySelector('.pokemon-name, .pokemon-ranking-name')?.textContent ?? '';
      card.classList.toggle('kdb-hidden', korean && !decompose(name).includes(query));
    }
  }

  const target = (event) => (
    globalThis.KDB.enabled && event.target instanceof HTMLInputElement && event.target.matches(FIELDS) ? event.target : null
  );

  document.addEventListener('input', (event) => {
    if (event.target.matches?.(LIST_FILTER)) return filterList(event);
    const input = target(event);
    if (!input) return;
    if (!HANGUL.test(input.value)) return close();
    event.stopImmediatePropagation();
    open(input);
  }, true);

  document.addEventListener('keydown', (event) => {
    // 필터 입력창의 엔터는 한글로 폼을 전송해 목록을 비우므로 막음
    if (event.key === 'Enter' && event.target.matches?.(LIST_FILTER) && globalThis.KDB.enabled && HANGUL.test(event.target.value)) return event.preventDefault();
    if (!state || event.target !== state.input) return;
    const { matches, active } = state;
    if (event.key === 'ArrowDown') highlight((active + 1) % matches.length);
    else if (event.key === 'ArrowUp') highlight((active - 1 + matches.length) % matches.length);
    else if (event.key === 'Escape') close();
    else if (event.key === 'Enter') { if (!event.isComposing) pick(matches[active]); }
    else return;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);

  document.addEventListener('focusout', (event) => { if (state && event.target === state.input) close(); }, true);
})();

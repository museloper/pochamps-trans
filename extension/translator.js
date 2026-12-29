// 일본어 문구 하나를 한국어로 바꾸는 순수 함수 모음. DOM을 다루지 않습니다.
(() => {
  const NAMES = globalThis.KDB_NAMES;
  const FORMS = globalThis.KDB_FORMS;
  const UI = globalThis.KDB_UI;
  const own = (obj, key) => (Object.hasOwn(obj, key) ? obj[key] : null);
  const JAPANESE = /[ぁ-ヿ一-龥]/;
  const clean = (s) => s.replace(/\s+/g, ' ').trim();
  const half = (s) => s.replace(/[Ａ-Ｚ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0));

  function pokemon(text) {
    const exact = own(NAMES.pokemon, text);
    if (exact) return exact;

    const form = text.match(/^(.+?)(?: ?[(（](.+)[)）]|:(.+))$/);
    if (form) {
      const base = pokemon(form[1]);
      const key = form[2] ?? form[3];
      const label = own(FORMS.species[form[1]] ?? {}, key) ?? own(FORMS.common, key) ?? own(NAMES.type, key);
      return base && label ? `${base} (${label})` : null;
    }
    const mega = text.match(/^メガ(.+?)([XYZＸＹＺ]?)$/);
    const base = mega && own(NAMES.pokemon, mega[1]);
    return base ? `메가${base}${half(mega[2])}` : null;
  }

  function item(text) {
    const exact = own(NAMES.item, text);
    if (exact) return exact;
    // ガブリアスナイトＺ처럼 사전에 없는 메가스톤은 기본 메가스톤 이름에 글자를 붙임
    const stone = text.match(/^(.+ナイト)([ＸＹＺXYZ])$/);
    const base = stone && own(NAMES.item, stone[1]);
    return base ? base + half(stone[2]) : null;
  }

  // 고유명사. preferPokemon은 ゴースト(고우스트/고스트)처럼 겹치는 표기를 구분합니다.
  function name(text, preferPokemon = false) {
    return (preferPokemon ? pokemon(text) : null)
      ?? own(NAMES.type, text)
      ?? pokemon(text)
      ?? own(NAMES.move, text)
      ?? own(NAMES.ability, text)
      ?? item(text)
      ?? own(NAMES.nature, text);
  }

  const any = (text) => own(UI, text) ?? name(text) ?? pattern(text);
  const list = (text, separator, joiner) => {
    const parts = text.split(separator).map((part) => (JAPANESE.test(part) ? any(part) : part));
    return parts.every((part) => part !== null) ? parts.join(joiner) : null;
  };
  const wrap = (text, build) => {
    const ko = any(text);
    return ko === null ? null : build(ko);
  };

  const PATTERNS = [
    [/^([\d,]+)位$/, (m) => `${m[1]}위`],
    [/^([\d,]+)位 (.+)$/, (m) => wrap(m[2], (ko) => `${m[1]}위 ${ko}`)],
    [/^([\d,]+)位（(.+)）$/, (m) => `${m[1]}위 (${m[2]})`],
    [/^(.*)：([\d,]*)位$/, (m) => (m[1] ? wrap(m[1], (ko) => `${ko}: ${m[2]}위`) : `: ${m[2]}위`)],
    [/^ポケモン(\d)$/, (m) => `포켓몬 ${m[1]}`],
    [/^(\d)体目$/, (m) => `${m[1]}번째`],
    [/^優先度([+-]\d)$/, (m) => `우선도 ${m[1]}`],
    [/^([\d,]+)件$/, (m) => `${m[1]}건`],
    [/^([\d,]+)件を合算$/, (m) => `${m[1]}건 합산`],
    [/^([\d,]+)件\/ページ$/, (m) => `${m[1]}건/페이지`],
    [/^残りを表示（([\d,]+)件）$/, (m) => `나머지 보기 (${m[1]}건)`],
    [/^シーズン(M-\d+)$/, (m) => `시즌 ${m[1]}`],
    [/^シーズン(M-\d+)( ?)[(（](M-\w+)[)）](.*)$/, (m) => `시즌 ${m[1]} (${m[3]})${m[4]}`],
    [/^シーズン(M-\d+) (.+)$/, (m) => (m[2] === '開催中' ? `시즌 ${m[1]} 진행 중` : wrap(m[2], (ko) => `시즌 ${m[1]} ${ko}`))],
    [/^シーズン(M-\d+)の使用率順位の推移（期間内で最初の順位と最新の順位）$/, (m) => `시즌 ${m[1]} 사용률 순위 추이 (기간 내 첫 순위와 최신 순위)`],
    [/^（シーズン(M-\d+) 最終(\d+)位）$/, (m) => `(시즌 ${m[1]} 최종 ${m[2]}위)`],
    [/^レギュレーション(M-\w+)$/, (m) => `레귤레이션 ${m[1]}`],
    [/^マンスリーチャレンジ ([\d.]+)$/, (m) => `Monthly Challenge Series ${m[1]}`],
    [/^(\d+)族( [\dS+\-.]+)?$/, (m) => `${m[1]}족${m[2] ?? ''}`],
    [/^(\d+)族 ([\d.]+)倍$/, (m) => `${m[1]}족 ${m[2]}배`],
    [/^(\d+)族 (.+)$/, (m) => wrap(m[2], (ko) => `${m[1]}족 ${ko}`)],
    [/^(.+)の基本データ$/, (m) => wrap(m[1], (ko) => `${ko} 기본 데이터`)],
    [/^(.+)のデータ・採用技・テラスタイプ シーズン(M-\d+)（(シングル|ダブル)バトル）$/, (m) => wrap(m[1], (ko) => `${ko} 데이터·채용 기술·테라스탈타입 시즌 ${m[2]} (${UI[`${m[3]}バトル`]})`)],
    [/^(.+) シーズン(M-\d+)（(シングル|ダブル)バトル）$/, (m) => wrap(m[1], (ko) => `${ko} 시즌 ${m[2]} (${UI[`${m[3]}バトル`]})`)],
    [/^(持ち物|特性|能力補正|技|テラスタイプ)の採用率: (.+)$/, (m) => {
      const parts = m[2].split('、').map((part) => {
        const entry = part.match(/^(.+) ([\d.]+%)$/);
        return entry && wrap(entry[1], (ko) => `${ko} ${entry[2]}`);
      });
      return parts.every(Boolean) ? `${UI[m[1]]} 채용률: ${parts.join(', ')}` : null;
    }],
    [/^(.+): ([\d.]+%)$/, (m) => wrap(m[1], (ko) => `${ko}: ${m[2]}`)],
    [/^(.+参戦！)$/, (m) => {
      const intro = m[1].match(/^(.+?)(など)?が参戦！$/);
      const names = intro && list(intro[1], /や|、/, ', ');
      return names ? `${names}${intro[2] ? ' 등' : ''} 참전!` : null;
    }],
  ];

  function pattern(text) {
    for (const [regex, build] of PATTERNS) {
      const match = text.match(regex);
      const result = match && build(match);
      if (result) return result;
    }
    return null;
  }

  /**
   * @returns {{ko: string, isName: boolean} | null} 모르는 문구면 null
   */
  function translate(raw, { preferPokemon = false } = {}) {
    const text = clean(raw);
    if (!text || text.length > 200 || !JAPANESE.test(text)) return null;
    const ui = own(UI, text);
    if (ui) return { ko: ui, isName: false };
    const proper = name(text, preferPokemon);
    if (proper) return { ko: proper, isName: true };
    const built = pattern(text);
    return built ? { ko: built, isName: false } : null;
  }

  function translateTitle(raw) {
    const parts = raw.split(/\s*([｜|])\s*/);
    return parts.map((part) => (/^[｜|]$/.test(part) ? ' | ' : translate(part)?.ko ?? part)).join('');
  }

  globalThis.KDB = { translate, translateTitle, pokemon, item, clean, JAPANESE };
})();

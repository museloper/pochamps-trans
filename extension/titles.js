// 구축 기사 제목 번역. 순위·시즌 같은 정해진 형식과 포켓몬 줄임말은 규칙으로 바꾸고,
// 남은 문구는 미리 번역해 둔 사전(dict/phrases.js)이나 번역기에 넘길 수 있게 잘라 줍니다. DOM을 다루지 않습니다.
(() => {
  const NAMES = globalThis.KDB_NAMES;
  const POKEMON = NAMES.pokemon;
  const JAPANESE = /[ぁ-ゖァ-ヺ一-龥々]/; // 가운뎃점·장음 기호만 있는 것은 일본어로 치지 않음
  const bar = (s) => s.replace(/ー/g, ''); // 줄임말은 장음을 빼고 쓰는 일이 많음 (サーフゴー → サフゴ)

  // 파티에 있을 때만 인정하는 불규칙한 줄임말
  const IRREGULAR = { ドパ: 'ドラパルト', 武者: 'グソクムシャ', ソク: 'グソクムシャ', ガラキン: 'ヤドキング', ミトム: 'ウォッシュロトム', ヒトム: 'ヒートロトム' };
  // 파티에 없어도(상대 포켓몬 등) 뜻이 분명한 줄임말
  const COMMON = {
    カバ: 'カバルドン', マンダ: 'ボーマンダ', ガブ: 'ガブリアス', ドヒド: 'ドヒドイデ', サザン: 'サザンドラ', グロス: 'メタグロス', アマガ: 'アーマーガア',
    イダイ: 'イダイトウ', スコヴィ: 'スコヴィラン', エスバ: 'エースバーン', サフゴ: 'サーフゴー', ラッシャ: 'ヘイラッシャ', ムドー: 'エアームド', ニンフ: 'ニンフィア',
    ドパ: 'ドラパルト', ブリジュ: 'ブリジュラス', マスカ: 'マスカーニャ', アシレ: 'アシレーヌ', グライ: 'グライオン', ギャラ: 'ギャラドス', セグ: 'セグレイブ',
    ガルド: 'ギルガルド', ロップ: 'ミミロップ', ゲッコ: 'ゲッコウガ', リザ: 'リザードン', バンギ: 'バンギラス', ハッサ: 'ハッサム',
  };
  const TERMS = {
    サイクル: '사이클', スタン: '스탠', スタンパ: '스탠 파티', スタンダード: '스탠다드', 対面: '대면', 対面操作: '대면 조작', 受け: '막이', 受けループ: '막이 루프', ループ: '루프',
    壁: '벽', 構築: '구축', 軸: '축', 改: '개', 展開: '전개', 展開構築: '전개 구축', 積み: '랭업', 偽装: '위장', 統一: '통일', 御三家: '스타팅', トリオ: '트리오',
    トリル: '트릭룸', バトン: '바톤', メガ: '메가', 入り: '채용', パ: '파티', パーティ: '파티', ポケモン: '포켓몬', ポケモンパーティ構築: '포켓몬 파티 구축',
    使用構築: '사용 구축', 構築記事: '구축 기사', 構築紹介: '구축 소개', 達成: '달성', 順位: '순위', 記録用: '기록용', 備忘録: '비망록', 優勝: '우승', 準優勝: '준우승',
    レギュレーション: '레귤레이션', レギュ: '레귤레이션', ランクバトル: '랭크배틀', 催眠: '최면', 砂: '모래', 雨: '비', 晴れ: '쾌청', 雪: '눈',
    襷: '기합의띠', タスキ: '기합의띠', 珠: '생명의구슬', スカーフ: '구애스카프', ハチマキ: '구애머리띠', 鉢巻: '구애머리띠', メガネ: '구애안경', 眼鏡: '구애안경',
    チョッキ: '돌격조끼', 残飯: '먹다남은음식', ゴツメ: '울퉁불퉁멧',
  };
  const META = [
    [/ポケモン\s*(?:チャンピオンズ|champions)|Pok[ée]mon\s*Champions|チャンピオンズ|Champions|ポケチャン/gi, '포켓몬 챔피언스'],
    [/シングルバトル|シングル/g, '싱글'], [/ダブルバトル|ダブル/g, '더블'],
    [/シーズン\s*/g, '시즌 '], [/マンスリー(?:チャレンジ)?|マンチャレ/g, '먼슬리 '],
    [/最高\s*[/／,&＆･・]?\s*最終(?![日回章的兵決進演盤戦])/g, '최고·최종 '], [/最終(?![日回章的兵決進演盤戦])\s*/g, '최종 '], [/最高(?=\s*(?:[RＲ\d順レ/／・:：【】)）]|$))\s*/g, '최고 '], [/瞬間\s*/g, '순간 '],
    [/(\d)\s*位/g, '$1위'], [/命の珠/g, ' 생명의구슬 '], [/レート\s*/g, '레이트 '], [/チャンピオン級/g, '챔피언급'],
  ];
  // 번역할 필요가 없는 낱말: 순위·시즌 표기, 숫자가 든 말, 기호
  const FIXED = /^(?:시즌|최종|최고|최고·최종|순간|레이트|싱글|더블|포켓몬|챔피언스|먼슬리|달성|순위|사용|구축|기사|[^ぁ-ゖァ-ヺ一-龥々가-힣]+|[^ぁ-ゖァ-ヺ一-龥々]*\d[^ぁ-ゖァ-ヺ一-龥々]*)$/;
  const OKURIGANA = ['受け', '積み', '入り', '晴れ'];
  const RUN = new RegExp(`(?:${OKURIGANA.join('|')}|[ァ-ヶー一-龥々])+(?:[ＸＹＺXYZ](?![A-Za-z]))?`, 'g');

  const full = new Map(); // 장음을 뺀 정식 이름 → 한국어
  for (const [ja, ko] of Object.entries(POKEMON)) if (ja.length >= 3 && !full.has(bar(ja))) full.set(bar(ja), ko);
  const terms = new Map(Object.entries(TERMS).map(([ja, ko]) => [bar(ja), ko]));
  for (const [ja, ko] of Object.entries(NAMES.type)) if (/^[ァ-ヶー]{2,}$/.test(ja) && !terms.has(bar(ja))) terms.set(bar(ja), ko);
  const commonDash = new Set(Object.keys(COMMON).filter((ja) => ja.endsWith('ー')).map(bar));
  const common = new Map(Object.entries(COMMON).map(([ja, name]) => [bar(ja), POKEMON[name]]));
  // 기술·특성·도구의 정식 이름 (네 글자 이상). 가타카나는 덩어리 풀이에서, 히라가나가 섞인 것은 먼저 치환
  const kana = new Map();
  for (const group of [NAMES.move, NAMES.ability, NAMES.item]) {
    for (const [ja, ko] of Object.entries(group)) {
      if (ja.length < 4) continue;
      if (/^[ァ-ヶー]+$/.test(ja)) { if (!terms.has(bar(ja)) && !full.has(bar(ja))) terms.set(bar(ja), ko); } else if (/^[ぁ-ヿ]+$/.test(ja) && !kana.has(ja)) kana.set(ja, ko);
    }
  }
  const KANA = new RegExp([...kana.keys()].sort((a, b) => b.length - a.length).join('|'), 'g');
  const MAX = Math.max(...[...full.keys(), ...terms.keys()].map((key) => key.length));

  // 카드에 표시된 파티의 기본 이름(메가·폼 표기 제거) → 한국어
  function members(team) {
    const out = new Map();
    for (const shown of team) {
      let base = shown.replace(/[ＸＹＺXYZ]$/, '').replace(/\s*[(（:].*$/, '').trim();
      if (!POKEMON[base] && base.startsWith('メガ') && POKEMON[base.slice(2)]) base = base.slice(2);
      const ko = POKEMON[base];
      if (ko) out.set(bar(base), ko);
    }
    for (const [abbr, name] of Object.entries(IRREGULAR)) if (out.has(bar(name))) out.set(`=${abbr}`, out.get(bar(name)));
    return out;
  }

  // 글자열을 파티 이름의 조각·정식 이름·용어로 빈틈없이 덮음. 이름끼리는 한 글자 겹침 허용 (カバ+ルカ+カイリュー)
  function cover(run, team, dashAfter = new Set(), skip = null, extra = null) {
    const n = run.length;
    const memo = new Map();
    const inTeam = new Set(team.values());
    const go = (p, used) => {
      if (p >= n) return { cost: 0, out: [] };
      const key = `${p}|${used}`;
      if (memo.has(key)) return memo.get(key);
      let best = null;
      const take = (len, ko, mon, cost) => {
        for (const next of mon && len >= 2 ? [p + len, p + len - 1] : [p + len]) {
          const overlap = next === p + len - 1;
          if (overlap && next >= n) continue;
          const rest = go(next, mon ? `${used}/${ko}` : used);
          if (!rest || (overlap && !rest.out[0]?.mon)) continue;
          const total = cost + rest.cost + (overlap ? 0.5 : 0);
          if (!best || total < best.cost) best = { cost: total, out: [{ ko, mon }, ...rest.out] };
        }
      };
      const taken = (ko) => used.split('/').includes(ko);
      for (let len = Math.min(n - p, MAX); len >= 1; len--) {
        const piece = run.slice(p, p + len);
        if (terms.has(piece) && !skip?.has(piece)) take(len, terms.get(piece), false, 1);
        else if (extra?.has(piece)) take(len, extra.get(piece), false, 1);
        if (len >= 3 && full.has(piece) && !taken(full.get(piece))) take(len, full.get(piece), true, inTeam.has(full.get(piece)) ? 1 : 3);
        const cutShort = dashAfter.has(p + len); // 원문에서 바로 뒤가 장음이면 줄임말이 아님 (カバー ≠ カバ)
        if (common.has(piece) && !(cutShort && !commonDash.has(piece)) && !inTeam.has(common.get(piece)) && !taken(common.get(piece))) take(len, common.get(piece), true, 2.5);
        for (const [name, ko] of team) {
          if (taken(ko)) continue;
          if (name[0] === '=') { if (name.slice(1) === piece && !cutShort) take(len, ko, true, 1); continue; }
          if (cutShort && !name.endsWith(piece)) continue; // 이름 끝 조각에 장음을 덧붙인 것은 허용 (ムドー)
          const edge = name.startsWith(piece) || name.endsWith(piece);
          if (len >= 2 && name.includes(piece) && (edge || len >= 3)) take(len, ko, len === 2 && name !== piece && !common.has(piece) ? 'short' : true, name === piece ? 1 : name.startsWith(piece) ? 1.2 : name.endsWith(piece) ? 1.4 : 2);
        }
      }
      memo.set(key, best);
      return best;
    };
    return go(0, '');
  }

  const join = (tokens) => tokens.map((token, i) => {
    const prev = tokens[i - 1];
    return (prev ? (prev.mon && token.mon ? '+' : prev.ko === '메가' ? '' : ' ') : '') + token.ko;
  }).join('');
  const hasMon = (found) => Boolean(found?.out.some((token) => token.mon));
  const to3 = (found) => found.out.every((token) => !token.mon); // 용어만으로 이뤄진 조각
  const boundary = (a, b) => /[ァ-ヶー]/.test(a) !== /[ァ-ヶー]/.test(b); // 한자 ↔ 가타카나

  // 본문에서는 뜻이 달라지기 쉬운 낱말
  const LOOSE = new Set(['改', '入り', 'パ', '軸', '壁', '雪', '砂', '雨', '珠', '晴れ', '達成', '順位', '展開', '統一', '優勝']);
  // strict: 본문용. 두 글자짜리 조각 하나만으로는 포켓몬으로 보지 않음 (メタ ≠ メタグロス)
  function convertRun(run, team, strict = false, extra = null) {
    const tail = run.match(/[ＸＹＺXYZ]$/)?.[0] ?? '';
    const original = tail ? run.slice(0, -1) : run;
    const body = bar(original);
    const at0 = []; // body의 위치 → 원문 위치 (풀리지 않은 쪽은 장음을 살려 돌려줌)
    for (let i = 0; i < original.length; i++) if (original[i] !== 'ー') at0.push(i);
    const dashes = new Set(at0.map((at, i) => (original[at + 1] === 'ー' ? i + 1 : -1)));
    const weak = (found) => strict && found.out.filter((token) => token.mon).length === 1 && found.out.some((token) => token.mon === 'short');
    const part = (from, to) => { const found = cover(body.slice(from, to), team, new Set([...dashes].map((end) => end - from)), strict ? LOOSE : null, extra); return found && !weak(found) ? found : null; };
    const usable = (found) => hasMon(found) || (found && found.out.reduce((sum, token) => sum + token.ko.length, 0) >= 2 && to3(found));
    const suffix = tail.normalize('NFKC');
    const whole = body && part(0, body.length);
    if (whole) return ` ${join(whole.out)}${suffix} `;
    if (strict) {
      // 본문: 글자 종류가 바뀌는 곳마다 잘라, 풀리는 토막만 바꿈 (兼ブラッキー入り → 兼 + 블래키 + 入り)
      const cuts = [0];
      for (let at = 1; at < body.length; at++) if (boundary(body[at - 1], body[at])) cuts.push(at);
      cuts.push(body.length);
      let changed = false;
      let out = '';
      for (let i = 0; i < cuts.length - 1; i++) {
        let done = false;
        for (let j = cuts.length - 1; j > i && !done; j--) { // 가능한 한 긴 토막부터
          const found = part(cuts[i], cuts[j]);
          if (!usable(found)) continue;
          out += ` ${join(found.out)} `;
          i = j - 1;
          done = changed = true;
        }
        if (!done) out += original.slice(at0[cuts[i]], cuts[i + 1] < body.length ? at0[cuts[i + 1]] : original.length);
      }
      return changed ? `${out}${suffix ? `${suffix} ` : ''}` : run;
    }
    // 덩어리의 한쪽만 풀리는 경우 (破壊ガブゲンアマガ → 破壊 + 이름들). 글자 종류가 바뀌는 곳에서만 자름
    for (let at = 1; at < (strict ? body.length : body.length - 1); at++) {
      if (!boundary(body[at - 1], body[at])) continue;
      const back = part(at, body.length);
      if (usable(back)) return `${original.slice(0, at0[at])} ${join(back.out)}${suffix} `;
      const front = part(0, at);
      if (usable(front)) return ` ${join(front.out)} ${original.slice(at0[at])}${tail}`;
    }
    return run;
  }

  /**
   * 제목을 규칙으로 바꾼 뒤 조각으로 나눔.
   * @returns {{korean: boolean, suffix: string, parts: Array<{text: string} | {open: string, close: string, masked: string, held: string[], plain: string}>}}
   *   masked는 한국어로 바뀐 부분을 P1, P2…로 감춘 문구이며 사전과 번역기의 입력입니다.
   */
  function prepare(title, teamNames = []) {
    if ((title.match(/[가-힣]/g)?.length ?? 0) >= 3 && !/[ぁ-ヿ]/.test(title)) return { korean: true, suffix: '', parts: [{ text: title }] };
    let rest = title;
    let suffix = '';
    const cut = Math.max(rest.lastIndexOf(' - '), rest.lastIndexOf('｜'), rest.lastIndexOf(' | '));
    if (cut > 0 && !/[】\]]/.test(rest.slice(cut))) { suffix = rest.slice(cut); rest = rest.slice(0, cut); } // 블로그·작성자 이름은 원문 유지
    for (const [regex, to] of META) rest = rest.replace(regex, to);
    rest = rest.replace(KANA, (name) => ` ${kana.get(name)} `);
    const team = members(teamNames);
    rest = rest.replace(RUN, (run) => convertRun(run, team));
    rest = rest
      .replace(/([가-힣\d])(최종|최고|순간|레이트|시즌|싱글|더블|포켓몬 챔피언스|사용 구축)/g, '$1 $2')
      .replace(/(챔피언스|싱글|더블|\d위)(?=[A-Za-z가-힣])/g, '$1 ')
      .replace(/[ 　]+/g, ' ').replace(/([【[（(「『]) | ([】\]）)」』])/g, '$1$2').trim();
    const parts = [];
    for (const piece of rest.split(/(【[^】]*】|\[[^\]]*\])/)) {
      if (!piece.trim()) continue;
      if (!JAPANESE.test(piece)) { parts.push({ text: piece.trim() }); continue; }
      const open = /^[【[]/.test(piece) ? piece[0] : '';
      const close = open ? piece.at(-1) : '';
      // 앞뒤의 순위·시즌 표기는 떼어 내고, 일본어 문구와 거기 붙은 이름만 번역 대상으로 삼음
      const words = (open ? piece.slice(1, -1) : piece).trim().split(' ');
      let from = 0;
      let to = words.length;
      while (from < to && FIXED.test(words[from])) from++;
      while (to > from && FIXED.test(words[to - 1])) to--;
      const plain = words.slice(from, to).join(' ');
      const held = [];
      const masked = plain.replace(/(?:[A-Za-z\d][A-Za-z\d.\-/]*)?[가-힣]+(?:[ +·]?[가-힣A-Za-z\d]+)*/g, (kept) => { held.push(kept); return `P${held.length}`; });
      parts.push({ text: `${open}${words.slice(0, from).join(' ')}` }, { open: '', close: '', masked, held, plain }, { text: `${words.slice(to).join(' ')}${close}` });
    }
    return { korean: false, suffix, parts: parts.filter((part) => !('text' in part) || part.text) };
  }

  // 자리표시자 뒤의 조사를 받침에 맞게 고침
  const JOSA = { 으로: ['으로', '로'], 로: ['으로', '로'], 와: ['과', '와'], 과: ['과', '와'], 을: ['을', '를'], 를: ['을', '를'], 이: ['이', '가'], 가: ['이', '가'], 은: ['은', '는'], 는: ['은', '는'] };
  function josa(word, particle) {
    const code = word.replace(/[^가-힣]+$/, '').at(-1)?.charCodeAt(0);
    if (!code) return particle;
    const final = (code - 0xac00) % 28;
    const [closed, open] = JOSA[particle];
    if (closed === '으로') return final && final !== 8 ? closed : open; // ㄹ 받침은 '로'
    return final ? closed : open;
  }
  function fill(template, held) {
    return template.replace(/(?<![A-Za-z])[Pp] ?(\d+)(?: ?(으로|로|와|과|을|를|이|가|은|는)(?![가-힣]))?/g, (all, n, particle) => {
      const word = held[n - 1];
      return word === undefined ? all : word + (particle ? josa(word, particle) : '');
    });
  }
  const attach = (word, particle) => word + (particle ? josa(word, particle) : '');

  /**
   * @param lookup masked 문구 → 한국어 틀(P1… 포함). 모르면 null을 돌려주면 일본어 문구를 그대로 둡니다.
   */
  function render(prepared, lookup = () => null) {
    const body = prepared.parts.map((part) => {
      if ('text' in part) return part.text;
      const template = lookup(part.masked);
      return part.open + (template ? fill(template, part.held) : part.plain) + part.close;
    }).join(' ').replace(/ +/g, ' ').replace(/([【[]) | ([】\]])/g, '$1$2').trim();
    return body + prepared.suffix;
  }

  const pending = (prepared) => prepared.parts.filter((part) => 'masked' in part).map((part) => part.masked);
  const phrase = (masked) => (Object.hasOwn(globalThis.KDB_PHRASES ?? {}, masked) ? globalThis.KDB_PHRASES[masked] : null);

  /**
   * 본문 문장용. 포켓몬·기술·도구 이름과 용어를 한국어로 바꾼 뒤 자리표시자(U+E000 번호 U+E001)로 감춰 번역기에 넘길 수 있게 함.
   * @param glossary { regex, map, short } 미리 바꿀 용어 (긴 것부터 찾는 정규식과 일본어 → 한국어).
   *   short는 이름에 붙여 쓰는 줄임말(スカガブ의 スカ)로, 덩어리를 풀 때만 씀
   */
  function prose(text, teamNames = [], glossary = null) {
    let rest = text;
    for (const [regex, to] of META) rest = rest.replace(regex, to);
    if (glossary) rest = rest.replace(glossary.regex, (term) => ` ${glossary.map.get(term)} `);
    rest = rest.replace(KANA, (name) => ` ${kana.get(name)} `);
    const team = members(teamNames);
    rest = rest.replace(RUN, (run) => convertRun(run, team, true, glossary?.short));
    rest = rest.replace(/[ 　]+/g, ' ').trim();
    const held = [];
    const masked = rest.replace(/[가-힣]+(?:[ +·]?[가-힣]+)*/g, (kept) => { held.push(kept); return `\uE000${held.length}\uE001`; })
      .replace(/ ?(\uE000\d+\uE001) ?/g, '$1');
    return { masked, held, plain: rest };
  }

  globalThis.KDB.title = { prepare, render, pending, phrase, fill, prose, attach };
})();

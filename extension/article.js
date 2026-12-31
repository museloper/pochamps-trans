// 구축 기사 본문의 문장 번역. 이름과 대전 용어는 사전으로 먼저 바꿔 자리표시자로 감추고,
// 남은 문장만 번역기에 맡긴 뒤 되돌려 끼웁니다. DOM을 다루지 않습니다.
(() => {
  const { title, translate } = globalThis.KDB;
  const NAMES = globalThis.KDB_NAMES;
  const DICT = globalThis.KDB_GLOSSARY ?? {};
  const JAPANESE = /[ぁ-ゖァ-ヺ一-龥々]/;
  const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  // 미리 바꿀 용어: 대전 용어, 블로그식 표기(地震 → 지진), 네 글자 이상인 성격 이름
  const terms = new Map(Object.entries(DICT.words ?? {}));
  const natures = Object.entries(NAMES.nature).filter(([ja]) => ja.length >= 4 && !terms.has(ja));
  for (const [ja, ko] of natures) terms.set(ja, ko);
  // 세 글자 히라가나 이름(おにび, ようき)은 다른 낱말의 일부일 수 있어 앞뒤를 확인하고 바꿈
  const SHORT_SKIP = new Set(['のろい', 'いかり', 'あられ', 'はねる', 'あまえる', 'ねむる', 'たたく', 'なげる', 'まもる', 'うたう', 'ほのお', 'こおり']);
  const brief = [];
  for (const group of [NAMES.move, NAMES.ability, NAMES.nature, NAMES.type]) {
    for (const [ja, ko] of Object.entries(group)) if (/^[ぁ-ん]{3}$/.test(ja) && !SHORT_SKIP.has(ja) && !terms.has(ja)) { terms.set(ja, ko); brief.push(ja); }
  }
  const glossary = {
    regex: new RegExp([DICT.regex, ...natures.map(([ja]) => escape(ja)), brief.length ? `(?<![ぁ-ん])(?:${brief.join('|')})(?=[をがはでにのもとや]|[^ぁ-ん]|$)` : ''].filter(Boolean).join('|') || '(?!)', 'g'),
    map: terms,
    short: new Map([...Object.entries(DICT.words ?? {}).filter(([ja]) => !/[ぁ-ん]/.test(ja) && ja.length >= 2), ...Object.entries(DICT.short ?? {})]),
  };
  const LINES = DICT.lines ?? {}; // 소제목처럼 한 줄 전체가 정해진 문구
  // 번역기가 헷갈리는 대전 말투를 평범한 일본어로 풀어 씀 (일본어 → 일본어)
  const REWRITES = (DICT.rewrites ?? []).map(([from, to]) => [new RegExp(from, 'g'), to]);
  // 번역 결과에서 되풀이되는 어색한 표현을 고침 (한국어 → 한국어)
  const FIXES = (DICT.fixes ?? []).map(([from, to]) => [new RegExp(from, 'g'), to]);

  // 본문에 정식 이름으로 나온 포켓몬. 줄임말을 풀 때 파티 대신 씀
  function team(text) {
    const found = new Set();
    for (const [run] of text.matchAll(/[ァ-ヶー]{3,}/g)) {
      const base = run.startsWith('メガ') && NAMES.pokemon[run.slice(2)] ? run.slice(2) : run;
      if (NAMES.pokemon[base]) found.add(base);
    }
    return [...found];
  }

  // 이름·기술만 늘어놓은 줄 (じしん / つるぎのまい / まもる)
  function list(text) {
    const parts = text.split(/(\s*[/／・、,，|｜＋+→]\s*|\s{1,}|[()（）@＠:：])/);
    if (parts.length > 40) return null;
    let japanese = 0;
    const out = parts.map((part, i) => {
      if (i % 2 || !JAPANESE.test(part)) return part;
      japanese++;
      return translate(part)?.ko ?? null;
    });
    return japanese && out.every((part) => part !== null) ? out.join('') : null;
  }

  // 이웃한 자리표시자는 하나로 묶어 번역기가 다룰 개수를 줄임
  const LINK = { と: (a, b) => `${title.fill('P1와', [a])} ${b}`, や: (a, b) => `${a}, ${b}`, の: (a, b) => `${a}의 ${b}`, '、': (a, b) => `${a}, ${b}`, '・': (a, b) => `${a}·${b}` };
  function merge(masked, held) {
    const words = [...held];
    let text = masked;
    for (let before; before !== text;) {
      before = text;
      text = text.replace(/\uE000(\d+)\uE001([とやの、・+＋&＆/／]?)\uE000(\d+)\uE001/, (all, a, link, b) => {
        const join = LINK[link] ?? ((x, y) => `${x}${link.normalize('NFKC') || ' '}${y}`);
        words[a - 1] = join(words[a - 1], words[b - 1]);
        return `\uE000${a}\uE001`;
      });
    }
    return { text, words };
  }

  const PARTICLES = { を: '을', は: '은', が: '이', に: '에', で: '로', と: '와', の: '의', も: '도', や: ',', へ: '로', から: '에서', より: '보다', まで: '까지' };
  const TOKENS = [[(n) => `N${n}N`, /N ?(\d+) ?N/gi], [(n) => `Z${n}Z`, /Z ?(\d+) ?Z/gi]];
  const ids = (text, regex) => [...text.matchAll(regex)].map((match) => Number(match[1])).sort((a, b) => a - b).join();

  // 자리표시자를 하나도 잃지 않고 일본어가 남지 않은 번역만 받아들임
  async function attempt(text, mt) {
    const wanted = ids(text, /\uE000(\d+)\uE001/g);
    for (const [make, find] of TOKENS) {
      const result = (await mt(text.replace(/\uE000(\d+)\uE001/g, (all, n) => make(n))))?.trim();
      if (result && !/[ぁ-ゖァ-ヺ]/.test(result) && ids(result, find) === wanted) return result.replace(find, '\uE000$1\uE001');
      if (!wanted) break; // 자리표시자가 없으면 표기를 바꿔 다시 해 볼 이유가 없음
    }
    return null;
  }

  const tidy = (text) => text.replace(/ +([:：、。,.)）」』】])/g, '$1').replace(/([(（「『【]) +/g, '$1');

  async function sentence(text, names, mt) {
    // 글머리 기호와 능력치 머리글(HB:, S:)은 번역기에 넣지 않음
    const lead = text.match(/^(?:[\s・※■□◆◇●○▶▷▼▽★☆→⇒＊*\-–—〇◎①-⑳]|[A-ZＡ-Ｚ]{1,3}\d*\s*[:：…])+/)?.[0] ?? '';
    const body = text.slice(lead.length);
    if (!JAPANESE.test(body)) return text;
    let source = body;
    for (const [from, to] of REWRITES) source = source.replace(from, to);
    const { masked, held, plain } = title.prose(source, names, glossary);
    if (!JAPANESE.test(plain)) return lead + tidy(plain);
    const { text: merged, words } = merge(masked, held);
    const finish = (result) => {
      // 자리표시자 뒤의 조사와 '이었다'를 받침에 맞춤
      let out = result.replace(/\uE000(\d+)\uE001(?: ?(으로|로|와|과|을|를|이|가|은|는)(?![가-힣]))?/g, (all, n, particle) => title.attach(words[n - 1] ?? '', particle))
        .replace(/([가-힣])이었(?=[습다고지으])/g, (all, last) => ((last.charCodeAt(0) - 0xac00) % 28 ? all : `${last}였`));
      for (const [from, to] of FIXES) out = out.replace(from, to);
      return out;
    };
    const whole = await attempt(merged, mt);
    if (whole) return lead + finish(whole);
    // 자리표시자가 많아 번역기가 놓치면 쉼표에서 나눠 다시 시도
    const clauses = merged.split(/(?<=[、，])/);
    if (clauses.length > 1) {
      const parts = [];
      for (const clause of clauses) parts.push(JAPANESE.test(clause) ? await attempt(clause, mt) : clause);
      if (parts.every((part) => part !== null)) return lead + finish(parts.join(' '));
    }
    // 그래도 안 되면 자리표시자 사이의 토막을 따로 번역해 이어 붙임. 어순은 어색해도 읽을 수는 있음
    const bits = [];
    for (const bit of merged.split(/(\uE000\d+\uE001)/)) {
      if (!JAPANESE.test(bit)) { bits.push(bit); continue; }
      const particle = bit.match(/^(を|は|が|に|で|と|の|も|や|へ|から|より|まで)([、，]?)$/);
      const done = particle ? PARTICLES[particle[1]] + (particle[2] ? ', ' : ' ') : await attempt(bit, mt);
      if (done === null) return lead + plain; // 번역기를 쓸 수 없으면 이름과 용어만 한국어로 바꾼 채 둠
      bits.push(particle ? done : ` ${done} `);
    }
    return lead + finish(bits.join('').replace(/\uE001 (?=[을은이에로와의도])/g, '\uE001')).replace(/ {2,}/g, ' ').trim();
  }

  /**
   * 본문의 한 줄(문단)을 번역.
   * @param names 줄임말을 풀 때 참고할 포켓몬의 일본어 이름
   * @param mt 일본어 문장 → 한국어 문장 (비동기). 번역기를 쓸 수 없으면 null을 돌려주는 함수
   */
  async function line(text, names, mt) {
    const trimmed = text.trim();
    if (!JAPANESE.test(trimmed)) return text;
    const pad = (ko) => text.match(/^\s*/)[0] + ko + text.match(/\s*$/)[0];
    if (Object.hasOwn(LINES, trimmed)) return pad(LINES[trimmed]);
    const known = translate(trimmed)?.ko ?? list(trimmed);
    if (known) return pad(known);
    const out = [];
    // 문장 단위로, 화살표로 이은 메모는 화살표에서도 나눠 번역 (번역기가 화살표 앞뒤 순서를 뒤집음)
    for (const piece of trimmed.split(/(?<=[。！？!?]+)(?![。！？!?」』）)】])|(\s*(?:→|⇒|=>|->|⇨)\s*)/)) {
      if (piece) out.push(/^\s*(?:→|⇒|=>|->|⇨)\s*$/.test(piece) ? piece.trim() : await sentence(piece, names, mt));
    }
    return pad(out.join(' ').replace(/ {2,}/g, ' '));
  }

  globalThis.KDB.article = { line, team, JAPANESE };
})();

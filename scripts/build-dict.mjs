// PokeAPI의 CSV에서 일본어→한국어 사전을 만들어 extension/dict/names.js로, 특성의 공식 설명을 official.js로 저장합니다.
// 사용법: node scripts/build-dict.mjs [--refresh]
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const cacheDir = join(here, '.cache');
const outFile = join(here, '..', 'extension', 'dict', 'names.js');
const officialFile = join(here, '..', 'extension', 'dict', 'official.js');
const BASE = 'https://raw.githubusercontent.com/PokeAPI/pokeapi/master/data/v2/csv/';
const SOURCES = {
  pokemon: 'pokemon_species_names',
  move: 'move_names',
  ability: 'ability_names',
  item: 'item_names',
  nature: 'nature_names',
  type: 'type_names',
};
const JA = ['1', '11']; // ja-hrkt, ja
const KO = '3';
const refresh = process.argv.includes('--refresh');

async function load(name) {
  const file = join(cacheDir, `${name}.csv`);
  if (refresh || !existsSync(file)) {
    const res = await fetch(`${BASE}${name}.csv`);
    if (!res.ok) throw new Error(`${name}: HTTP ${res.status}`);
    await writeFile(file, await res.text());
  }
  return readFile(file, 'utf8');
}

function parseCsv(text) {
  const rows = [];
  let row = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (c !== '\r') cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

await mkdir(cacheDir, { recursive: true });
const overrides = JSON.parse(await readFile(join(here, 'overrides.json'), 'utf8'));
const dict = {};
await Promise.all(Object.entries(SOURCES).map(async ([category, source]) => {
  const byId = new Map();
  for (const [id, lang, name] of parseCsv(await load(source)).slice(1)) {
    if (!byId.has(id)) byId.set(id, {});
    byId.get(id)[lang] = name;
  }
  const out = {};
  for (const names of byId.values()) {
    if (!names[KO]) continue;
    for (const lang of JA) {
      // 이름이 겹치면 먼저 나온(낮은 ID) 항목을 유지
      if (names[lang] && !(names[lang] in out)) out[names[lang]] = names[KO];
    }
  }
  dict[category] = Object.assign(out, overrides[category]);
}));

const ordered = Object.fromEntries(Object.keys(SOURCES).map((k) => [k, dict[k]]));
await writeFile(outFile, `// 자동 생성 파일: scripts/build-dict.mjs로 다시 만드세요. 데이터 출처: PokeAPI (BSD-3-Clause)\nglobalThis.KDB_NAMES = ${JSON.stringify(ordered)};\n`);

// 스칼렛·바이올렛판은 특성 설명에 게임 문구를 그대로 씁니다. 띄어쓰기가 사이트와 달라 공백을 빼고 비교합니다.
const SV_VERSION = 25; // PokeAPI의 scarlet-violet. 이후 버전(DLC 등)의 문구도 포함
const flavor = new Map();
for (const [id, version, lang, text] of parseCsv(await load('ability_flavor_text')).slice(1)) {
  if (!flavor.has(id)) flavor.set(id, { ja: new Set(), ko: '', version: 0 });
  const entry = flavor.get(id);
  if (JA.includes(lang) && Number(version) >= SV_VERSION) entry.ja.add(text.replace(/\s+/g, ''));
  if (lang === KO && Number(version) >= entry.version) { entry.ko = text.replace(/\s+/g, ' ').trim(); entry.version = Number(version); }
}
const official = {};
for (const { ja, ko } of flavor.values()) if (ko) for (const text of ja) official[text] ??= ko;
await writeFile(officialFile, `// 자동 생성 파일: scripts/build-dict.mjs로 다시 만드세요. 데이터 출처: PokeAPI (BSD-3-Clause)\nglobalThis.KDB_OFFICIAL = ${JSON.stringify(official)};\n`);

// 메가스톤 이름의 앞부분이 다른 포켓몬 이름이면 원본 데이터 오류일 가능성이 큼
for (const [ja, ko] of Object.entries(ordered.item)) {
  const stem = ja.match(/^(.{2,})ナイト[ＸＹＺ]?$/)?.[1];
  const koStem = ko.match(/^(.+)나이트[A-Z]?$/)?.[1];
  if (!stem || !koStem) continue;
  const candidates = Object.entries(ordered.pokemon).filter(([p]) => p.startsWith(stem) || (stem.length > 2 && p.startsWith(stem.slice(0, -1))));
  if (candidates.length && !candidates.some(([, k]) => k === koStem)) {
    console.warn(`확인 필요: ${ja} → ${ko} (예상: ${candidates.map(([, k]) => k).join('/')})`);
  }
}
console.log(Object.entries(ordered).map(([k, v]) => `${k} ${Object.keys(v).length}`).join(', '), `, 특성 설명 ${Object.keys(official).length}`);

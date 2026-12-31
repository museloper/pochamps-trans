// 구축 기사 제목의 문구 사전(extension/dict/phrases.js)을 만듭니다.
// 사용법: node scripts/build-titles.mjs [--refresh]
//   1. 챔피언스판의 구축 기사 카드(제목과 파티)를 모읍니다. --refresh를 주면 다시 받습니다.
//   2. 규칙으로 바꾸고 남은 문구 가운데 scripts/title-phrases.json에 없는 것을 scripts/.cache/title-jobs.json에 적습니다.
//   3. scripts/title-phrases.json을 extension/dict/phrases.js로 옮깁니다.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const cacheDir = join(here, '.cache');
const extension = join(here, '..', 'extension');
const phrasesFile = join(here, 'title-phrases.json');
const SITE = 'https://champs.pokedb.tokyo';
const refresh = process.argv.includes('--refresh');
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const decode = (s) => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim();

async function cards(rule) {
  const file = join(cacheDir, `article-cards-${rule}.json`);
  if (!refresh && existsSync(file)) return JSON.parse(await readFile(file, 'utf8'));
  const out = [];
  let last = 1;
  for (let page = 1; page <= last; page++) {
    const res = await fetch(`${SITE}/article/search?rule=${rule}&page=${page}`, { headers: { 'user-agent': 'Mozilla/5.0' } });
    if (!res.ok) throw new Error(`rule ${rule} page ${page}: HTTP ${res.status}`);
    const html = await res.text();
    if (page === 1) last = Math.max(1, ...[...html.matchAll(/page=(\d+)/g)].map((m) => Number(m[1])));
    for (const card of html.split('<article class="card article-card">').slice(1)) {
      const title = card.match(/card-footer-item[^>]*>\s*<span>([^<]*)<\/span>/)?.[1];
      if (title) out.push({ title: decode(title), team: [...card.matchAll(/poke-icon-96[^>]*\s+title="([^"]*)"/g)].map((m) => decode(m[1])) });
    }
    await sleep(800); // 사이트에 부담을 주지 않도록 천천히
  }
  await writeFile(file, JSON.stringify(out));
  return out;
}

await mkdir(cacheDir, { recursive: true });
for (const file of ['dict/names', 'dict/forms', 'dict/ui', 'dict/official', 'dict/abilities', 'translator', 'titles']) await import(pathToFileURL(join(extension, `${file}.js`)));
const { prepare, pending } = globalThis.KDB.title;
const phrases = existsSync(phrasesFile) ? JSON.parse(await readFile(phrasesFile, 'utf8')) : {};
const all = [...await cards(0), ...await cards(1)];
const jobs = new Map();
let done = 0;
for (const { title, team } of all) {
  const prepared = prepare(title, team);
  const parts = prepared.parts.filter((part) => 'masked' in part);
  if (parts.every((part) => Object.hasOwn(phrases, part.masked))) done++;
  for (const part of parts) {
    if (Object.hasOwn(phrases, part.masked) || jobs.has(part.masked)) continue;
    jobs.set(part.masked, { masked: part.masked, held: part.held, title, team: team.map((name) => globalThis.KDB.pokemon(name) ?? name) });
  }
}
await writeFile(join(cacheDir, 'title-jobs.json'), JSON.stringify([...jobs.values()], null, 1));
const sorted = Object.fromEntries(Object.entries(phrases).sort(([a], [b]) => (a < b ? -1 : 1)));
await writeFile(join(extension, 'dict', 'phrases.js'), `// 자동 생성 파일: scripts/title-phrases.json을 고친 뒤 scripts/build-titles.mjs로 다시 만드세요.\n// 구축 기사 제목에서 규칙으로 바꾸고 남은 문구 → 한국어. P1, P2…는 이미 한국어로 바뀐 이름이 들어갈 자리입니다.\nglobalThis.KDB_PHRASES = ${JSON.stringify(sorted, null, 0).replace(/","/g, '",\n"')};\n`);
console.log(`제목 ${all.length}개 중 ${done}개 완성, 사전 ${Object.keys(phrases).length}문구, 번역할 문구 ${jobs.size}개 (scripts/.cache/title-jobs.json)`);

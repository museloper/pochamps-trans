// scripts/glossary.json(손으로 고치는 원본)에서 extension/dict/glossary.js를 만듭니다.
// 사용법: node scripts/build-glossary.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const source = JSON.parse(readFileSync(`${root}scripts/glossary.json`, 'utf8'));
const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const KATAKANA = /[ァ-ヶー]/;

// 용어가 더 긴 가타카나 낱말의 일부일 때는 바꾸지 않도록 앞뒤를 확인하는 정규식으로 만듦 (メタ ≠ メタグロス)
// verbal: する를 붙여 동사로도 쓰는 낱말. 동사로 쓰일 때는 가리지 않고 번역기에 맡김 (採用した → 채용했다)
const verbal = new Set(source.verbal);
const entries = Object.entries(source.terms).map(([ja, ko]) => [
  `${KATAKANA.test(ja[0]) ? '(?<![ァ-ヶー])' : ''}${escape(ja)}${KATAKANA.test(ja.at(-1)) ? '(?![ァ-ヶー])' : ''}${verbal.has(ja) ? '(?![しすさ]|でき|出来)' : ''}`, ko, ja.length,
]);
const words = { ...source.terms };
// patterns: [낱말, 앞 조건, 뒤 조건, 한국어]. 한 글자짜리처럼 앞뒤를 봐야 하는 용어
for (const [ja, before, after, ko] of source.patterns) { entries.push([`${before}${escape(ja)}${after}`, ko, ja.length]); words[ja] = ko; }
entries.sort((a, b) => b[2] - a[2] || b[0].length - a[0].length); // 긴 용어부터

for (const [pattern] of [...entries, ...source.rewrites, ...source.fixes]) new RegExp(pattern); // 잘못된 정규식은 여기서 걸림

const data = {
  regex: entries.map(([pattern]) => pattern).join('|'),
  words,
  short: source.short,
  lines: source.lines,
  rewrites: source.rewrites,
  fixes: source.fixes,
};
writeFileSync(`${root}extension/dict/glossary.js`,
  `// scripts/build-glossary.mjs가 만든 파일입니다. 직접 고치지 말고 scripts/glossary.json을 고치세요.\nglobalThis.KDB_GLOSSARY = ${JSON.stringify(data)};\n`);
console.log(`용어 ${entries.length}, 줄임말 ${Object.keys(data.short).length}, 한 줄 문구 ${Object.keys(data.lines).length}, 고쳐 쓰기 ${data.rewrites.length + data.fixes.length}`);

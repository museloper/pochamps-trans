// 사용법: node --test tests/translator.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
for (const file of ['dict/names', 'dict/forms', 'dict/ui', 'translator']) await import(`../extension/${file}.js`);
const { translate, translateTitle } = globalThis.KDB;
const ko = (text, options) => translate(text, options)?.ko ?? null;

const CASES = {
  'ガブリアス': '한카리아스', 'じしん': '지진', 'さめはだ': '까칠한피부', 'きあいのタスキ': '기합의띠', 'ようき': '명랑', 'じめん': '땅',
  'メガガブリアスＺ': '메가한카리아스Z', 'メガリザードンＸ': '메가리자몽X', 'メガニウム': '메가니움', 'メガメガニウム': '메가메가니움', 'メガヤンマ': '메가자리',
  'メガシャリタツ (そった)': '메가싸리용 (젖힌 모습)', 'ヤドキング (ガラル)': '야도킹 (가라르)', 'ケンタロス:炎': '켄타로스 (불꽃)',
  'ゲッコウガ（きずなへんげ）': '개굴닌자 (유대변화)', 'フラエッテ:永遠': '플라엣테 (영원의 꽃)', 'シルヴァディ (ファイヤー)': '실버디 (불꽃)',
  'ガブリアスナイトＺ': '한카리아스나이트Z', 'フラエッテナイト': '플라엣테나이트',
  'マンスリーチャレンジ 2026.12': 'Monthly Challenge Series 2026.12',
  '12位': '12위', 'ガブリアス：2位': '한카리아스: 2위', '優先度-6': '우선도 -6', '3体目': '3번째', '2,487件': '2,487건', '200族 S+1': '200족 S+1', '108族 こだわりスカーフ': '108족 구애스카프',
  'シーズンM-9 (M-D) 2026/12/2 - 2027/1/6': '시즌 M-9 (M-D) 2026/12/2 - 2027/1/6',
  'メガヒードランやヘイラッシャ、メガシャリタツなどが参戦！': '메가히드런, 어써러셔, 메가싸리용 등 참전!',
  '持ち物の採用率: リザードナイトＹ 62.4%、オボンのみ 0.3%': '도구 채용률: 리자몽나이트Y 62.4%, 자뭉열매 0.3%',
};
for (const [ja, expected] of Object.entries(CASES)) test(ja, () => assert.equal(ko(ja), expected));

test('ゴースト는 위치에 따라 포켓몬과 타입을 구분', () => {
  assert.equal(ko('ゴースト'), '고스트');
  assert.equal(ko('ゴースト', { preferPokemon: true }), '고우스트');
});
test('모르는 문장과 일부만 겹치는 문장은 그대로 둠', () => {
  for (const text of ['【M-8 最終8位】王の豪運', 'ガブリアス最強', 'toString', 'constructor', 'アシレーヌ (なぞ)', '123']) assert.equal(ko(text), null);
});
test('탭 제목', () => assert.equal(
  translateTitle('ガブリアスのデータ・採用技・テラスタイプ シーズンM-9（シングルバトル）｜バトルデータベース チャンピオンズ'),
  '한카리아스 데이터·채용 기술·테라스탈타입 시즌 M-9 (싱글배틀) | 배틀 데이터베이스 챔피언스'));

// 사용법: node --test tests/translator.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
for (const file of ['dict/names', 'dict/forms', 'dict/ui', 'dict/official', 'dict/abilities', 'dict/phrases', 'dict/glossary', 'translator', 'titles', 'article']) await import(`../extension/${file}.js`);
const { translate, translateTitle } = globalThis.KDB;
const ko = (text, options) => translate(text, options)?.ko ?? null;

const CASES = {
  'ガブリアス': '한카리아스', 'じしん': '지진', 'さめはだ': '까칠한피부', 'とくじょう': '특상', 'きあいのタスキ': '기합의띠', 'ようき': '명랑', 'じめん': '땅',
  'メガガブリアスＺ': '메가한카리아스Z', 'メガリザードンＸ': '메가리자몽X', 'メガニウム': '메가니움', 'メガメガニウム': '메가메가니움', 'メガヤンマ': '메가자리',
  'メガシャリタツ (そった)': '메가싸리용 (젖힌 모습)', 'ヤドキング (ガラル)': '야도킹 (가라르)', 'ケンタロス:炎': '켄타로스 (불꽃)',
  'ゲッコウガ（きずなへんげ）': '개굴닌자 (유대변화)', 'フラエッテ:永遠': '플라엣테 (영원의 꽃)', 'シルヴァディ (ファイヤー)': '실버디 (불꽃)',
  'ガブリアスナイトＺ': '한카리아스나이트Z', 'フラエッテナイト': '플라엣테나이트',
  'マンスリーチャレンジ 2026.12': 'Monthly Challenge Series 2026.12',
  '12位': '12위', 'ガブリアス：2位': '한카리아스: 2위', '優先度-6': '우선도 -6', '3体目': '3번째', '2,487件': '2,487건', '200族 S+1': '200족 S+1', '108族 こだわりスカーフ': '108족 구애스카프',
  'シーズンM-9 (M-D) 2026/12/2 - 2027/1/6': '시즌 M-9 (M-D) 2026/12/2 - 2027/1/6',
  'シーズン41(I) 2026/4/1 - 2099/12/31': '시즌 41 (I) 2026/4/1 - 2099/12/31', 'シーズン10(D+)': '시즌 10 (D+)', 'S41 シングル': '시즌 41 싱글', 'レギュレーションD(+DLC)': '레귤레이션 D(+DLC)',
  'オーガポン (いど)': '오거폰 (우물의 가면)', 'バドレックス (黒馬)': '버드렉스 (흑마 탄 모습)', 'カイリュー （シーズン41）': '망나뇽 (시즌 41)', 'カイリューが採用されている': '망나뇽 채용',
  'コライドン: 1': '코라이돈: 1', 'いじっぱり: 78.6%（11件）': '고집: 78.6% (11건)',
  '235,889人': '235,889명', '重さ: 210.0kg （けたぐり等の威力: 120）': '몸무게: 210.0kg (안다리걸기 등의 위력: 120)',
  'メガヒードランやヘイラッシャ、メガシャリタツなどが参戦！': '메가히드런, 어써러셔, 메가싸리용 등 참전!',
  '持ち物の採用率: リザードナイトＹ 62.4%、オボンのみ 0.3%': '도구 채용률: 리자몽나이트Y 62.4%, 자뭉열매 0.3%',
};
for (const [ja, expected] of Object.entries(CASES)) test(ja, () => assert.equal(ko(ja), expected));

test('ゴースト는 위치에 따라 포켓몬과 타입을 구분', () => {
  assert.equal(ko('ゴースト'), '고스트');
  assert.equal(ko('ゴースト', { preferPokemon: true }), '고우스트');
});
test('특성 설명', () => {
  assert.deepEqual(translate('物理技のダメージを受けると防御が1段階下がり、素早さが2段階上がる。'), { ko: '물리 기술의 데미지를 받으면 방어가 1랭크 떨어지고 스피드가 2랭크 올라간다.', isName: false });
  assert.equal(ko('ＨＰが満タンのときに 受けるダメージが少なくなる。'), 'HP가 꽉 찼을 때 받는 데미지가 줄어든다.'); // 스칼렛·바이올렛판
});
test('구축 기사 제목', () => {
  const { prepare, render, pending, fill } = globalThis.KDB.title;
  const show = (text, team = []) => render(prepare(text, team));
  // 순위·시즌 표기와 블로그 이름
  assert.equal(show('【M-8 最終9位】バナゲッコウガ - そらぽけ', ['メガフシギバナ', 'ゲッコウガ']), '【M-8 최종 9위】 이상해꽃+개굴닌자 - そらぽけ');
  assert.equal(show('チャンピオンズ　シーズン8 最終46位｜こん'), '포켓몬 챔피언스 시즌 8 최종 46위｜こん');
  // 줄임말은 카드의 파티로 풂. 같은 조각이라도 파티에 따라 달라짐
  assert.equal(show('ミミガブ対面構築', ['メガミミロップ', 'ガブリアス']), '이어롭+한카리아스 대면 구축');
  assert.equal(show('ミミガブ対面構築', ['ミミッキュ', 'ガブリアス']), '따라큐+한카리아스 대면 구축');
  assert.equal(show('珠キングソク壁サイクル', ['ヤドキング (ガラル)', 'メガグソクムシャ']), '생명의구슬 야도킹+갑주무사 벽 사이클');
  assert.equal(show('お別れロップムドーキング', ['メガミミロップ', 'エアームド', 'ヤドキング (ガラル)']), 'お別れ 이어롭+무장조+야도킹');
  assert.equal(show('エスパー統一', ['クエスパトラ']), '에스퍼 통일');
  // 줄임말처럼 보여도 다른 낱말이면 건드리지 않음
  assert.equal(show('大草原でカバーする', ['カバルドン']), '大草原でカバーする');
  assert.equal(show('ムシャクシャフロル', ['メガグソクムシャ', 'メガキラフロル']), 'ムシャクシャフロル');
  // 한국어 제목은 그대로
  assert.equal(show('[포켓몬 챔피언스] M-8 싱글 최종 15위 리자그로스 구축'), '[포켓몬 챔피언스] M-8 싱글 최종 15위 리자그로스 구축');
  // 남은 문구는 이름을 감춘 채 사전·번역기로 넘기고, 조사는 받침에 맞춤
  const prepared = prepare('【M-8 最終69位】ハラバリーで始める対戦', ['ハラバリー']);
  assert.deepEqual(pending(prepared), ['P1 で始める対戦']);
  assert.equal(render(prepared, () => 'P1로 시작하는 대전'), '【M-8 최종 69위】 찌리배리로 시작하는 대전');
  assert.equal(fill('P1로 P2를', ['한카리아스', '보만다']), '한카리아스로 보만다를');
  assert.equal(fill('P1로 P2를', ['팬텀', '이어롭']), '팬텀으로 이어롭을');
});
test('구축 기사 본문', async () => {
  const { line, team } = globalThis.KDB.article;
  // 번역기 흉내: 받은 문장을 기록하고, 일본어 부분만 '번역'이라는 글자로 바꿈 (자리표시자는 그대로 둠)
  const seen = [];
  const fake = async (text) => { seen.push(text); return text.replace(/[ぁ-ゖァ-ヺ一-龥々、。]+/g, ' 번역 ').trim(); };
  const none = async () => null; // 내장 번역을 쓸 수 없는 브라우저
  // 번역기 없이 끝나는 줄: 소제목, 기술 목록, 항목 줄, 이름만 있는 줄
  assert.equal(await line('構築経緯', [], none), '구축 경위');
  assert.equal(await line('じしん / つるぎのまい / まもる', [], none), '지진 / 칼춤 / 방어');
  assert.equal(await line('性格: ひかえめ', [], none), '성격: 조심');
  assert.equal(await line('ガブリアス @ こだわりスカーフ', [], none), '한카리아스 @ 구애스카프');
  assert.equal(await line('175(30)-108-101(11)', [], none), '175(30)-108-101(11)');
  // 이름과 용어는 번역기에 보내지 않고 자리표시자로 감춤
  const out = await line('ガブリアスを起点にする。', [], fake);
  assert.ok(out.includes('한카리아스') && out.includes('기점'), out);
  assert.ok(seen.every((text) => !/ガブリアス|起点|한카리아스/.test(text)) && /N1N/.test(seen[0]), seen.join(' | '));
  // 줄임말은 본문에 나온 포켓몬으로 풂. 줄임말처럼 보이는 낱말은 건드리지 않음
  const names = team('カバルドンとボーマンダとメタグロスを使った');
  assert.deepEqual(names, ['カバルドン', 'ボーマンダ', 'メタグロス']);
  assert.ok((await line('カバマンダが強い。', names, fake)).includes('하마돈+보만다'));
  assert.ok(!(await line('環境メタとして使う。', names, fake)).includes('메타그로스'));
  // 조사는 받침에 맞춤
  assert.ok((await line('ゲンガーを使う。', [], async (text) => text.replace('を使う。', '를 사용합니다.'))).startsWith('팬텀을 사용합니다.'));
  // 번역기가 자리표시자를 잃으면 받아들이지 않고, 번역기가 없으면 이름과 용어만 바꿈
  const broken = await line('ガブリアスを採用した。', [], async () => '채택했습니다.');
  assert.ok(broken.includes('한카리아스'), broken);
  assert.equal(await line('ガブリアスが強い。', [], none), '한카리아스 が強い。');
});
test('모르는 문장과 일부만 겹치는 문장은 그대로 둠', () => {
  for (const text of ['【M-8 最終8位】王の豪運', 'ガブリアス最強', 'toString', 'constructor', 'アシレーヌ (なぞ)', '123']) assert.equal(ko(text), null);
});
test('스칼렛·바이올렛판 탭 제목', () => assert.equal(
  translateTitle('カイリューの使用率・上位構築・対策（シーズン41・シングル）【ポケモンSV】 | ポケモンバトルデータベース スカーレット・バイオレット'),
  '망나뇽 사용률·상위 구축·대책 (시즌 41·싱글) [포켓몬 SV] | 포켓몬 배틀 데이터베이스 스칼렛·바이올렛'));
test('탭 제목', () => assert.equal(
  translateTitle('ガブリアスのデータ・採用技・テラスタイプ シーズンM-9（シングルバトル）｜バトルデータベース チャンピオンズ'),
  '한카리아스 데이터·채용 기술·테라스탈타입 시즌 M-9 (싱글배틀) | 배틀 데이터베이스 챔피언스'));

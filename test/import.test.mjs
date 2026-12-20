// © 2026 김용현
// 큐티엠 쇼핑몰에서 책 불러오기. 실제 화면과 같은 뼈대로 만든 짧은 흉내 자료를 쓴다.
import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { makeServer } from './fake-gas.mjs';

const item = (title, id, sale, list, about) => `<li class="sct_li col-row-5" data-css="nocss"><div class="sct_img">
<a href="https://www.qtm.or.kr/shop/${id}"><img src="https://www.qtm.or.kr/data/item/${id}/a.jpg" width="380" height="560" alt="${title}"></a></div>
<div class="sct_basic">
   ${about}   </div><div class="sct_cost">
 ${sale}원 <span class="sct_dict">${list}원</span></div></li>`;
const page = (...items) => `<ul class="sct">${items.join('\n')}</ul>`;
const jan = '2027년 01월호', dec = '2026년 12월호';
const adult = m => item(`큐티인(QTIN)(작은글씨) ${m}`, m === jan ? 101 : 91, '3,600', '4,000', '장년층을 위한 묵상지, 큐티인');
const young = m => item(`청년 큐티인(Young) (QTIN) ${m}`, m === jan ? 102 : 92, '3,600', '4,000', '청년층을 위한 묵상지, 큐티인');
const NAME = '큐티인(작은글씨)', cover = id => `https://www.qtm.or.kr/data/item/${id}/a.jpg`;

let s;
const books = () => s.rows('책 목록').filter(r => r[0]);
const find = name => books().find(r => r[0] === name);
const editSeason = value => {
  s.setConfig('월호', value);
  const sh = s.sheets.get('설정'), row = sh.cells.findIndex(r => r[0] === '월호') + 1;
  s.ctx.onSeasonEdit({ range: { getSheet: () => sh, getColumn: () => 2, getRow: () => row, getNumRows: () => 1 } });
  return s.toasts.at(-1);
};
beforeEach(() => {
  s = makeServer();
  s.toasts.length = 0;
  s.shop.html = page(adult(jan), young(jan), adult(dec), young(dec));
});

test('월호를 바꾸면 그 달 책만 가져오고 예시 책을 지운다', () => {
  assert.match(editSeason('2027년 1월호'), /2권 넣었어요/);
  assert.deepEqual(books(), [
    [NAME, '장년층을 위한 묵상지', 3600, cover(101), true],
    ['청년 큐티인(Young)', '청년층을 위한 묵상지', 3600, cover(102), true],
  ]);
  assert.equal(s.get().books.length, 2);
});
test('다음 달에는 표지만 바뀌고 판매와 가격은 남는다', () => {
  editSeason('2026년 12월호');
  s.sheets.get('책 목록').cells.find(r => r[0] === '청년 큐티인(Young)')[4] = false;
  const row = s.sheets.get('책 목록').cells.find(r => r[0] === NAME);
  row[4] = true; row[2] = 3000;
  const msg = editSeason('2027년 1월호');
  assert.deepEqual(find(NAME), [NAME, '장년층을 위한 묵상지', 3000, cover(101), true]);
  assert.equal(books().length, 2);
  assert.equal(find('청년 큐티인(Young)')[4], false);
  assert.match(msg, /가격이 다른 책: 큐티인\(작은글씨\)/);
  assert.equal(s.get().books[0].cover, cover(101));
});
test('아직 안 올라온 월호나 쇼핑몰 오류면 지난 표지만 비우고 나머지는 둔다', () => {
  editSeason('2027년 1월호');
  const before = JSON.stringify(books().map(r => [r[0], r[1], r[2], '', r[4]]));
  assert.match(editSeason('2027년 2월호'), /아직 쇼핑몰에 없어요/);
  s.shop.html = '<html>점검 중</html>';
  assert.match(editSeason('2027년 1월호'), /읽지 못했어요/);
  s.shop.code = 503;
  assert.match(editSeason('2027년 1월호'), /읽지 못했어요/);
  s.shop.error = 'UrlFetchApp.fetch을(를) 호출할 수 있는 권한이 없습니다';
  assert.match(editSeason('2027년 1월호'), /구글 권한이 빠져 있어요/);
  s.shop.error = '';
  assert.match(editSeason('이번 달'), /처럼 적어 주세요/);
  assert.equal(JSON.stringify(books()), before);
});
test('이번 달에 없는 책은 지난 표지를 비우고, 직접 붙인 표지는 남긴다', () => {
  editSeason('2026년 12월호');
  const cells = s.sheets.get('책 목록').cells;
  cells.find(r => r[0] === '청년 큐티인(Young)')[4] = true;
  const at = cells.findIndex((r, i) => i && !r[0]);
  const mine = ['직접 넣은 책', '', 1000, 'https://example.com/a.jpg', true];
  if (at > 0) cells[at] = mine; else cells.push(mine);
  s.shop.html = page(adult(jan), adult(dec));
  assert.match(editSeason('2027년 1월호'), /찾지 못한 책: 청년 큐티인\(Young\)/);
  assert.equal(find('청년 큐티인(Young)')[3], '');
  assert.equal(find('직접 넣은 책')[3], 'https://example.com/a.jpg');
});
test('매달 시작일에 다음 달로 넘어가고, 책이 늦게 올라오면 날마다 다시 찾는다', () => {
  s = makeServer('2026-12-20');
  s.shop.html = page(adult(jan), adult(dec));
  s.ctx.dailyCheck();
  assert.deepEqual(['월호', '신청 시작', '신청 마감'].map(s.config), ['2027년 1월호', '2026-12-10', '2026-12-25']);
  assert.equal(find(NAME)[3], cover(101));

  s.setToday('2027-01-09');
  s.ctx.dailyCheck();
  assert.equal(s.config('월호'), '2027년 1월호');
  s.setToday('2027-01-10');
  s.ctx.dailyCheck();
  assert.deepEqual(['월호', '신청 시작', '신청 마감'].map(s.config), ['2027년 2월호', '2027-01-10', '2027-01-25']);
  assert.equal(s.get().status, 'open');
  assert.equal(find(NAME)[3], '');
  s.shop.html = page(adult(jan), item('큐티인(QTIN)(작은글씨) 2027년 02월호', 111, '3,600', '4,000', '장년'));
  s.setToday('2027-01-11');
  s.ctx.dailyCheck();
  assert.equal(find(NAME)[3], cover(111));

  s.setToday('2027-02-10');
  s.ctx.dailyCheck();
  assert.deepEqual(['월호', '신청 마감'].map(s.config), ['2027년 3월호', '2027-02-23']);
});
test('담당자가 고친 날짜와 끈 자동 넘기기를 지킨다', () => {
  s = makeServer('2026-12-12');
  s.setConfig('신청 마감', '2026-12-29');
  s.ctx.dailyCheck();
  assert.equal(s.config('신청 마감'), '2026-12-29');
  s.setConfig('자동 넘기기', '끔');
  s.setToday('2027-01-12');
  s.ctx.dailyCheck();
  assert.equal(s.config('월호'), '2027년 1월호');
});
test('예전 코드로 만든 설정 시트에 새 줄을 더하고 이번 기간을 맞춘다', () => {
  s = makeServer('2026-12-20');
  const c = s.sheets.get('설정').cells;
  c.splice(c.findIndex(r => r[0] === '자동 넘기기'), 4);
  s.setConfig('신청 마감', '2026-12-29');
  s.setConfig('은행', '진짜은행');
  s.ctx.setup();
  assert.equal(s.config('다른 마감일'), '2월 23일');
  assert.deepEqual([s.config('신청 시작'), s.config('신청 마감'), s.config('은행')], ['2026-12-10', '2026-12-25', '진짜은행']);
  s.setConfig('신청 마감', '2026-12-27');
  s.ctx.setup();
  assert.equal(s.config('신청 마감'), '2026-12-27');
});
test('매달 날짜를 이상하게 적으면 신청 기간을 바꾸지 않는다', () => {
  s = makeServer('2026-12-20');
  s.setConfig('매달 마감일', '5');
  assert.match(s.ctx.applyPeriod_(), /정하지 못했어요/);
  assert.equal(s.config('신청 마감'), '2026-12-25');
  s.setConfig('매달 마감일', '31');
  s.setConfig('월호', '2027년 5월호');
  s.ctx.applyPeriod_();
  assert.equal(s.config('신청 마감'), '2027-04-30');
});
test('월호가 아닌 칸을 고치면 불러오지 않고, 트리거는 하나만 건다', () => {
  const sh = s.sheets.get('설정'), row = sh.cells.findIndex(r => r[0] === '은행') + 1;
  s.ctx.onSeasonEdit({ range: { getSheet: () => sh, getColumn: () => 2, getRow: () => row, getNumRows: () => 1 } });
  assert.equal(s.toasts.length, 0);
  s.ctx.setup();
  assert.deepEqual(s.triggers, ['onSeasonEdit', 'dailyCheck']);
});

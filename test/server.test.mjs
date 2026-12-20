// © 2026 김용현
// 돌리는 법: node --test test/server.test.mjs
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { beforeEach, test } from 'node:test';
import { dayText, makeServer } from './fake-gas.mjs';

let s;
beforeEach(() => {
  s = makeServer();
  s.setConfig('월호', '2027년 1월호');
  s.setConfig('신청 시작', dayText(0));
  s.setConfig('신청 마감', dayText(0));
});
const who = { name: '홍길동', phone: '010-1234-5678' };
const order = (more = {}) => ({
  action: 'order', requestId: randomUUID(), season: '2027년 1월호', kind: '가정', ...who, group: '1교구', agree: true,
  items: [{ name: '예시 장년 QT', qty: 2 }, { name: '예시 어린이 QT', qty: 1 }], total: 14000, ...more,
});

test('시작일과 마감일 당일에 열려 있고 목록에 계좌가 없다', () => {
  const c = s.get();
  assert.equal(c.status, 'open');
  assert.equal(c.books.length, 3);
  assert.ok(!JSON.stringify(c).includes('000-0000-0000'));
});
test('신청하면 목록과 상세에 저장하고 계좌를 준다', () => {
  const r = s.post(order());
  assert.ok(r.ok, r.message);
  assert.equal(r.order.total, 14000);
  assert.equal(r.account.number, '000-0000-0000');
  assert.equal(s.rows('주문 목록').length, 1);
  assert.equal(s.rows('주문 목록')[0][7], '예시 장년 QT 2권, 예시 어린이 QT 1권');
  assert.equal(s.rows('주문 상세').length, 2);
  assert.match(r.order.id, /^\d{6}-001$/);
  assert.match(s.post(order()).order.id, /-002$/);
});
test('같은 요청을 두 번 보내도 한 건만 저장한다', () => {
  const o = order();
  assert.equal(s.post(o).order.id, s.post(o).order.id);
  assert.equal(s.rows('주문 목록').length, 1);
  assert.equal(s.rows('주문 상세').length, 2);
});
test('잘못된 신청은 저장하지 않는다', () => {
  const cases = [
    [{ total: 1 }, 'changed'], [{ season: '옛날' }, 'changed'], [{ items: [] }, 'input'], [{ agree: false }, 'input'], [{ group: '없는 곳' }, 'input'],
    [{ kind: '개인' }, 'input'], [{ kind: '개인', items: [{ name: '예시 장년 QT', qty: 1 }, { name: '예시 어린이 QT', qty: 1 }], total: 9000 }, 'input'], [{ phone: '123' }, 'input'], [{ name: ' ' }, 'input'], [{ requestId: '' }, 'bad'],
    [{ items: [{ name: '없는 책', qty: 1 }] }, 'changed'], [{ items: [{ name: '예시 장년 QT', qty: -1 }] }, 'input'], [{ items: [{ name: '예시 장년 QT', qty: 1.5 }] }, 'input'],
    [{ items: [{ name: '예시 장년 QT', qty: 1 }, { name: '예시 장년 QT', qty: 1 }], total: 10000 }, 'changed'],
  ];
  for (const [more, code] of cases) assert.equal(s.post(order(more)).code, code, JSON.stringify(more));
  assert.equal(s.post('{깨진').code, 'bad');
  assert.equal(s.rows('주문 목록').length, 0);
  assert.equal(s.rows('주문 상세').length, 0);
});
test('이름에 수식을 넣을 수 없다', () => {
  s.post(order({ name: '=HYPERLINK("x")' }));
  assert.equal(s.rows('주문 목록')[0][4], 'HYPERLINK("x")');
});
test('신청 기간 밖에는 받지 않는다', () => {
  s.setConfig('신청 시작', dayText(1)); s.setConfig('신청 마감', dayText(3));
  assert.equal(s.get().status, 'before');
  assert.equal(s.post(order()).code, 'closed');
  s.setConfig('신청 시작', dayText(-3)); s.setConfig('신청 마감', dayText(-1));
  assert.equal(s.get().status, 'closed');
  assert.equal(s.post(order()).code, 'closed');
  s.setConfig('신청 마감', '');
  assert.equal(s.get().status, 'preparing');
});
test('마감 시각을 적으면 그 시각을 쓴다', () => {
  s.setConfig('신청 마감', '2099-03-02 18:30');
  assert.equal(new Date(s.get().close).toISOString(), '2099-03-02T09:30:00.000Z');
});
test('이름과 번호가 모두 맞아야 조회된다', () => {
  s.post(order());
  const r = s.post({ action: 'lookup', name: '홍 길동', phone: '01012345678' });
  assert.equal(r.orders.length, 1);
  assert.equal(r.orders[0].canCancel, true);
  const other = s.post({ action: 'lookup', name: '홍길동', phone: '01099999999' });
  assert.equal(other.orders.length, 0);
  assert.equal(other.account, undefined);
});
test('취소는 본인만, 입금 전과 마감 전에만', () => {
  const id = s.post(order()).order.id;
  assert.equal(s.post({ action: 'cancel', id, name: '다른이', phone: who.phone }).code, 'missing');
  const row = s.sheets.get('주문 목록').cells[1];
  row[10] = true;
  assert.equal(s.post({ action: 'cancel', id, ...who }).code, 'locked');
  row[10] = false;
  s.setConfig('신청 마감', dayText(-1));
  assert.equal(s.post({ action: 'cancel', id, ...who }).code, 'locked');
  s.setConfig('신청 마감', dayText(1));
  assert.equal(s.post({ action: 'cancel', id, ...who }).order.canceled, true);
  assert.equal(row[12], '취소');
});
test('판매를 끈 책과 가격이 빈 책은 보이지 않고, 드라이브 표지 주소를 바꾼다', () => {
  const b = s.sheets.get('책 목록').cells;
  b[1][3] = 'https://drive.google.com/file/d/abc_12-3/view?usp=sharing';
  b[2][4] = false;
  b[3][2] = '';
  s.ctx.onEdit();
  const { books } = s.get();
  assert.deepEqual(books.map(x => x.name), ['예시 장년 QT']);
  assert.equal(books[0].cover, 'https://drive.google.com/thumbnail?id=abc_12-3&sz=w400');
});
test('처음 설정을 다시 눌러도 주문이 남는다', () => {
  s.post(order());
  s.ctx.setup();
  assert.equal(s.rows('주문 목록').length, 1);
});

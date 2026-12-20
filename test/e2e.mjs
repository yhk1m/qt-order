// © 2026 김용현
// 실제 화면과 실제 Code.gs를 이어서 처음부터 끝까지 눌러 본다.
// 돌리는 법: node test/e2e.mjs <puppeteer-core 폴더> <그림 저장 폴더>
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import http from 'node:http';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { dayText, makeServer } from './fake-gas.mjs';

const [, , pptrDir, shots] = process.argv;
const puppeteer = createRequire(import.meta.url)(path.resolve(pptrDir));
const root = fileURLToPath(new URL('..', import.meta.url));
const s = makeServer();
s.setConfig('신청 시작', dayText(-1));
s.setConfig('신청 마감', dayText(5));
let down = false, loseReply = false, delay = 400;

const types = { html: 'text/html', css: 'text/css', js: 'text/javascript' };
const server = http.createServer(async (req, res) => {
  const p = new URL(req.url, 'http://x').pathname;
  if (p === '/api') {
    let body = '';
    for await (const c of req) body += c;
    await new Promise(r => setTimeout(r, delay));
    if (down) return req.socket.destroy();
    const out = req.method === 'POST' ? s.post(body) : s.get();
    // 소켓을 끊으면 크롬이 알아서 다시 보내 버리므로, 저장한 뒤 엉뚱한 답을 준다
    if (loseReply && req.method === 'POST') { loseReply = false; return res.end('<html>502</html>'); }
    return res.end(JSON.stringify(out));
  }
  if (p === '/js/config.js') return res.end("window.QT_API = '/api';");
  try {
    const f = p === '/' ? 'index.html' : p.slice(1);
    const data = readFileSync(path.join(root, f));
    res.setHeader('content-type', `${types[f.split('.').pop()]}; charset=utf-8`);
    res.end(data);
  } catch { res.statusCode = 404; res.end(); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/`;

const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--disable-gpu'] });
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const text = () => page.$eval('#app', e => e.innerText);
  const shot = async name => {
    const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    assert.ok(over <= 0, `${name} 가로 넘침 ${over}`);
    await new Promise(r => setTimeout(r, 300));
    await page.screenshot({ path: path.join(shots, `${name}.png`) });
  };
  const see = t => page.waitForFunction(x => document.getElementById('app').innerText.includes(x), { timeout: 8000 }, t)
    .catch(async () => { throw new Error(`"${t}"가 안 보임. 지금 화면:\n${await text()}`); });
  const tap = async el => {
    await el.evaluate(x => x.closest('.bar, dialog') || x.scrollIntoView({ block: 'center' }));
    await el.click();
  };
  const press = async label => {
    const el = await page.evaluateHandle(x => [...document.querySelectorAll('button, a, label')].filter(b => b.offsetParent && b.innerText.trim().includes(x)).pop(), label);
    await tap(el.asElement());
  };

  // 첫 방문: 스켈레톤이 먼저, 그다음 책 목록
  delay = 1500;
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  assert.equal(await page.$eval('#app', e => e.getAttribute('aria-busy')), 'true');
  await shot('1-skeleton');
  await see('책을 골라 주세요');
  delay = 400;
  assert.equal(await page.$eval('.bar button', b => b.disabled), true);
  await press('예시 청소년 QT');
  assert.match(await text(), /1권\s+4,500원/);
  await press('예시 장년 QT');
  assert.equal((await page.$$('.book.on')).length, 1);
  await shot('2-personal');
  assert.match(await text(), /5,000원/);

  // 가정 신청
  await press('가정');
  for (const n of ['예시 장년 QT', '예시 장년 QT', '예시 어린이 QT']) await tap(await page.$(`[aria-label="${n} 1권 더하기"]`));
  await shot('3-family');
  assert.match(await text(), /3권\s+14,000원/);
  await press('신청자 적으러 가기');
  await see('대표자가 누구인가요?');
  await see('신청하면 바로 입금 계좌를 알려 드려요');
  await see('고른 책 3권');
  await press('신청하기');
  await see('이름을 적어 주세요');
  await shot('4-errors');
  await page.type('#name', '홍길동');
  await page.type('#phone', '01012345678');
  assert.equal(await page.$eval('#phone', e => e.value), '010-1234-5678');
  await page.select('#group', '2교구');
  await press('개인정보 안내에 동의해요');
  await shot('5-info');

  // 저장은 됐는데 답이 끊긴 경우: 다시 눌러도 한 건
  loseReply = true;
  await press('신청하기');
  await see('신청이 들어갔는지 확인하지 못했어요');
  assert.equal(s.rows('주문 목록').length, 1);
  await press('신청하기');
  await see('신청했어요');
  assert.equal(s.rows('주문 목록').length, 1);
  await shot('6-done');

  // 내 신청 찾기와 취소
  await press('내 신청 보기');
  await see('내 신청을 찾아볼까요?');
  await press('내 신청 찾기');
  await page.waitForSelector('.sk');
  await see('입금 전');
  await shot('7-my');
  await page.evaluate(() => scrollTo(0, 9999));
  await press('신청 취소하기');
  await page.waitForSelector('dialog[open]');
  await shot('8-cancel');
  await press('신청 취소하기');
  await see('취소함');
  assert.equal(s.rows('주문 목록')[0][12], '취소');

  // 가격이 그사이 바뀐 경우
  await page.goto(url);
  await see('책을 골라 주세요');
  await press('예시 장년 QT');
  await press('신청자 적으러 가기');
  await see('누가 신청하나요?');
  await press('개인정보 안내에 동의해요');
  s.sheets.get('책 목록').cells[1][2] = 6000;
  s.ctx.onEdit();
  await press('신청하기');
  await see('6,000원');
  assert.equal(s.rows('주문 목록').length, 1);

  // 다시 방문: 저장한 목록이 바로 보이고, 연결이 끊기면 알려 준다
  down = true;
  await page.reload();
  await see('저번에 본 목록');
  await shot('9-stale');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await see('책 목록을 불러오지 못했어요');
  await shot('10-error');
  down = false;
  await press('다시 불러오기');
  await see('책을 골라 주세요');

  // 양식 화면에서 새로 고침해도 멈추지 않는다
  await press('신청자 적으러 가기');
  await see('누가 신청하나요?');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await see('누가 신청하나요?');

  s.setConfig('신청 마감', dayText(-1));
  s.setConfig('신청 시작', dayText(-2));
  await page.goto(`${url}#/`);
  await page.reload();
  await see('신청이 끝났어요');
  await shot('11-closed');

  // 마감까지 남은 날 배지
  for (const [left, label, cls] of [[6, 'D-6', 'dday'], [5, 'D-5', 'dday yellow'], [3, 'D-3', 'dday yellow'], [2, 'D-2', 'dday red'], [1, 'D-1', 'dday red'], [0, 'D-DAY', 'dday red']]) {
    s.setConfig('신청 마감', dayText(left));
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await see('책을 골라 주세요');
    assert.deepEqual(await page.$eval('.dday', e => [e.textContent, e.className]), [label, cls]);
    if (left === 3 || left === 0) await shot(`dday${left}`);
  }

  // 좁은 화면, 넓은 화면
  s.setConfig('신청 마감', dayText(5));
  for (const [w, hgt] of [[320, 640], [820, 1180], [1280, 800]]) {
    await page.setViewport({ width: w, height: hgt });
    await page.reload();
    await see('책을 골라 주세요');
    await press('가정');
    await tap(await page.$('[aria-label$="1권 더하기"]'));
    await shot(`w${w}`);
  }
  assert.deepEqual(errors, []);
  console.log('e2e 통과');
} finally {
  await browser.close();
  server.close();
}

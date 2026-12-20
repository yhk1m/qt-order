/**
 * © 2026 김용현
 * QT 책 신청: 스프레드시트에 붙여 쓰는 앱스스크립트
 * 처음 한 번: 시트 메뉴 [QT 신청] > [처음 설정하기]
 * 그다음: 배포 > 새 배포 > 웹 앱 (실행: 나, 액세스: 모든 사용자)
 */
var TZ = 'Asia/Seoul';
var SHEET = { config: '설정', books: '책 목록', orders: '주문 목록', items: '주문 상세', sum: '집계' };
var ORDER_HEAD = ['신청번호', '신청 일시', '월호', '구분', '이름', '소속', '휴대폰', '신청 내용', '권수', '합계', '입금', '전달', '상태', '요청번호'];
var ITEM_HEAD = ['신청번호', '월호', '책', '권수', '단가', '금액', '상태'];
var BOOK_HEAD = ['책 이름', '대상', '가격', '표지 주소', '판매'];
var MAX_QTY = 50;

/* ---------- 시트 메뉴와 처음 설정 ---------- */

function onOpen() {
  SpreadsheetApp.getUi().createMenu('QT 신청').addItem('처음 설정하기', 'setup').addToUi();
}

/** 설정이나 책 목록을 고치면 신청 화면에 바로 반영되게 저장해 둔 값을 지운다 */
function onEdit() {
  CacheService.getScriptCache().remove('raw');
}

/** 없는 시트만 만든다. 이미 있는 시트는 건드리지 않으므로 다시 눌러도 된다 */
function setup() {
  var ss = SpreadsheetApp.getActive();
  ss.setSpreadsheetTimeZone(TZ);

  makeSheet_(ss, SHEET.config, ['항목', '값', '설명'], function (sh) {
    var now = new Date();
    var ym = Utilities.formatDate(now, TZ, 'yyyy-MM').split('-').map(Number);
    var next = ym[1] === 12 ? [ym[0] + 1, 1] : [ym[0], ym[1] + 1];
    var close = new Date(Date.UTC(next[0], next[1] - 1, 1) - 3 * 86400000);
    var rows = [
      ['월호', next[0] + '년 ' + next[1] + '월호', '달마다 바꿔 주세요. 예: 2027년 1월호'],
      ['신청 시작', Utilities.formatDate(now, TZ, 'yyyy-MM-dd'), '이날 0시부터 받아요'],
      ['신청 마감', Utilities.formatDate(close, TZ, 'yyyy-MM-dd'), '이날 밤 12시까지 받아요'],
      ['은행', '예시은행', ''],
      ['계좌번호', '000-0000-0000', '신청을 마친 사람에게만 보여요'],
      ['예금주', '예시 교회', ''],
      ['안내 문구', '', '신청 화면 위에 보여 줄 말. 비워 두면 안 보여요'],
      ['소속 칸 이름', '소속', '예: 교구, 구역, 목장, 셀'],
      ['소속 목록', '1교구, 2교구, 3교구, 청년부', '쉼표로 나눠 적어요. 비워 두면 묻지 않아요'],
      ['개인정보 안내', '이름, 소속, 휴대폰 번호를 QT 책 주문과 전달에만 쓰고, 책을 전달하고 3개월 안에 지워요. 동의하지 않으면 온라인으로 신청할 수 없어요.', '실제로 지키는 내용으로 고쳐 주세요']
    ];
    sh.getRange(2, 1, 50, 3).setNumberFormat('@');
    sh.getRange(2, 1, rows.length, 3).setValues(rows);
    sh.getRange(2, 2, 50, 1).setWrap(true);
    sh.setColumnWidth(1, 120);
    sh.setColumnWidth(2, 360);
    sh.setColumnWidth(3, 320);
  });

  makeSheet_(ss, SHEET.books, BOOK_HEAD, function (sh) {
    sh.getRange(2, 5, 30, 1).insertCheckboxes();
    sh.getRange(2, 3, 30, 1).setNumberFormat('#,##0');
    sh.getRange(2, 1, 3, 5).setValues([
      ['예시 장년 QT', '장년', 5000, '', true],
      ['예시 청소년 QT', '중고등부', 4500, '', true],
      ['예시 어린이 QT', '초등부', 4000, '', true]
    ]);
    sh.setColumnWidth(1, 220);
    sh.setColumnWidth(4, 320);
  });

  makeSheet_(ss, SHEET.orders, ORDER_HEAD, function (sh) {
    sh.setColumnWidth(2, 140);
    sh.setColumnWidth(7, 130);
    sh.setColumnWidth(8, 320);
    sh.hideColumns(14);
  });
  makeSheet_(ss, SHEET.items, ITEM_HEAD, function (sh) { sh.setColumnWidth(3, 220); });

  makeSheet_(ss, SHEET.sum, ['월호', '', '지난 월호를 보려면 B1에 월호를 직접 적으세요'], function (sh) {
    sh.getRange('B1').setFormula("=IFERROR(VLOOKUP(\"월호\",'설정'!A:B,2,FALSE),\"\")");
    sh.getRange(3, 1, 4, 1).setValues([['신청 건수'], ['받을 돈'], ['입금한 돈'], ['아직 안 들어온 돈']]);
    sh.getRange('B3').setFormula("=COUNTIFS('주문 목록'!C:C,B1,'주문 목록'!M:M,\"신청\")");
    sh.getRange('B4').setFormula("=SUMIFS('주문 목록'!J:J,'주문 목록'!C:C,B1,'주문 목록'!M:M,\"신청\")");
    sh.getRange('B5').setFormula("=SUMIFS('주문 목록'!J:J,'주문 목록'!C:C,B1,'주문 목록'!M:M,\"신청\",'주문 목록'!K:K,TRUE)");
    sh.getRange('B6').setFormula('=B4-B5');
    sh.getRange('B4:B6').setNumberFormat('#,##0');
    sh.getRange('A8').setFormula("=IFERROR(QUERY('주문 상세'!A2:G,\"select C, sum(D), sum(F) where B = '\"&B1&\"' and G = '신청' group by C label C '책', sum(D) '주문 권수', sum(F) '금액'\",0),\"아직 주문이 없어요\")");
    sh.setColumnWidth(1, 220);
    sh.setColumnWidth(2, 140);
  });

  CacheService.getScriptCache().remove('raw');
  ss.toast('시트를 준비했어요. 설정과 책 목록을 바꿔 주세요.', 'QT 신청', 8);
}

function makeSheet_(ss, name, head, fill) {
  if (ss.getSheetByName(name)) return;
  var sh = ss.insertSheet(name, ss.getNumSheets());
  sh.getRange(1, 1, 1, head.length).setValues([head]).setFontWeight('bold').setBackground('#f4f4f5');
  sh.setFrozenRows(1);
  fill(sh);
}

/* ---------- 웹에서 부르는 곳 ---------- */

function doGet() {
  return respond_(function () { return catalog_(readRaw_(true)); });
}

function doPost(e) {
  return respond_(function () {
    var body;
    try { body = JSON.parse(e.postData.contents); } catch (err) { fail_('bad', '신청 내용을 읽지 못했어요'); }
    if (!body || typeof body !== 'object') fail_('bad', '신청 내용을 읽지 못했어요');
    if (body.action === 'order') return withLock_(function () { return order_(body); });
    if (body.action === 'lookup') return lookup_(body);
    if (body.action === 'cancel') return withLock_(function () { return cancel_(body); });
    fail_('bad', '알 수 없는 요청이에요');
  });
}

function respond_(work) {
  var out;
  try {
    out = work();
    out.ok = true;
  } catch (err) {
    if (!err.code) console.error(err);
    out = { ok: false, code: err.code || 'server', message: err.code ? err.message : '잠시 뒤 다시 시도해 주세요' };
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

function fail_(code, message) {
  var err = new Error(message);
  err.code = code;
  throw err;
}

function withLock_(work) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) fail_('busy', '신청이 한꺼번에 몰렸어요. 잠시 뒤 다시 눌러 주세요');
  try {
    var out = work();
    SpreadsheetApp.flush();
    return out;
  } finally {
    lock.releaseLock();
  }
}

/* ---------- 설정과 책 목록 ---------- */

function readRaw_(useCache) {
  var cache = CacheService.getScriptCache();
  var hit = useCache && cache.get('raw');
  if (hit) return JSON.parse(hit);

  var range = sheet_(SHEET.config).getDataRange();
  var values = range.getValues(), shown = range.getDisplayValues();
  var conf = {}, dates = {};
  for (var i = 1; i < values.length; i++) {
    var key = String(shown[i][0]).trim();
    conf[key] = String(shown[i][1]).trim();
    dates[key] = values[i][1];
  }
  var seen = {};
  var books = sheet_(SHEET.books).getDataRange().getValues().slice(1).map(function (r) {
    return {
      name: String(r[0]).trim(),
      target: String(r[1]).trim(),
      price: typeof r[2] === 'number' ? r[2] : parseInt(String(r[2]).replace(/[^\d]/g, ''), 10),
      cover: cover_(r[3]),
      on: r[4] === true
    };
  }).filter(function (b) {
    if (!b.on || !b.name || !(b.price >= 0) || seen['b:' + b.name]) return false;
    seen['b:' + b.name] = true;
    delete b.on;
    return true;
  });
  var raw = {
    season: conf['월호'] || '',
    open: time_(dates['신청 시작'], false),
    close: time_(dates['신청 마감'], true),
    notice: conf['안내 문구'] || '',
    privacy: conf['개인정보 안내'] || '',
    groupLabel: conf['소속 칸 이름'] || '소속',
    groups: (conf['소속 목록'] || '').split(/[,\n]/).map(function (s) { return s.trim(); }).filter(String),
    books: books,
    account: { bank: conf['은행'] || '', number: conf['계좌번호'] || '', holder: conf['예금주'] || '' }
  };
  cache.put('raw', JSON.stringify(raw), 300);
  return raw;
}

/** 계좌는 빼고 내보낸다. 계좌는 신청을 마친 사람에게만 order_와 lookup_이 알려 준다 */
function catalog_(raw) {
  return {
    season: raw.season, open: raw.open, close: raw.close, status: status_(raw),
    notice: raw.notice, privacy: raw.privacy, groupLabel: raw.groupLabel, groups: raw.groups, books: raw.books
  };
}

function status_(raw) {
  var now = Date.now();
  if (!raw.season || !raw.open || !raw.close) return 'preparing';
  if (now < raw.open) return 'before';
  if (now > raw.close) return 'closed';
  return 'open';
}

/** 날짜만 적으면 시작은 그날 0시, 마감은 그날 밤 12시 직전. 시각까지 적으면 그대로 쓴다 */
function time_(v, isEnd) {
  var text = v instanceof Date ? Utilities.formatDate(v, TZ, 'yyyy-MM-dd HH:mm') : String(v || '');
  var m = text.match(/(\d{4})\D+(\d{1,2})\D+(\d{1,2})(?:\D+(\d{1,2}):(\d{2}))?/);
  if (!m) return null;
  var h = Number(m[4] || 0), min = Number(m[5] || 0);
  var t = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), h - 9, min);
  return isEnd && h === 0 && min === 0 ? t + 86400000 - 1000 : t;
}

/** 구글 드라이브 공유 주소는 그림 주소로 바꾼다 */
function cover_(v) {
  var url = String(v || '').trim();
  var m = url.match(/^https:\/\/drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?.*?id=)([\w-]+)/);
  if (m) return 'https://drive.google.com/thumbnail?id=' + m[1] + '&sz=w400';
  return /^https:\/\//.test(url) ? url : '';
}

/* ---------- 신청, 조회, 취소 ---------- */

function order_(body) {
  var raw = readRaw_(false);
  var who = who_(body);
  var requestId = String(body.requestId || '');
  if (!/^[a-f0-9-]{32,36}$/.test(requestId)) fail_('bad', '화면을 새로 고친 뒤 다시 신청해 주세요');

  var sh = sheet_(SHEET.orders);
  var rows = sh.getDataRange().getValues();
  for (var i = 1; i < rows.length; i++) {
    if (rows[i][13] === requestId) return { order: view_(rows[i], raw), account: raw.account };
  }

  if (status_(raw) !== 'open') fail_('closed', '지금은 신청 기간이 아니에요');
  if (body.season !== raw.season) fail_('changed', '월호가 바뀌었어요. 책을 다시 확인해 주세요');
  if (body.agree !== true) fail_('input', '개인정보 안내에 동의해 주세요');
  var kind = body.kind === '가정' ? '가정' : '개인';
  var group = '';
  if (raw.groups.length) {
    group = String(body.group || '');
    if (raw.groups.indexOf(group) < 0) fail_('input', raw.groupLabel + ' 칸을 골라 주세요');
  }

  var picked = {}, items = [], count = 0, total = 0;
  (Array.isArray(body.items) ? body.items : []).forEach(function (w) {
    var name = String(w && w.name), qty = Number(w && w.qty);
    var book = raw.books.filter(function (b) { return b.name === name; })[0];
    if (!book || picked['b:' + name]) fail_('changed', '책 목록이 바뀌었어요. 책을 다시 확인해 주세요');
    var max = kind === '개인' ? 1 : MAX_QTY;
    if (!(qty >= 1 && qty <= max && Math.floor(qty) === qty)) fail_('input', '권수를 다시 확인해 주세요');
    picked['b:' + name] = true;
    items.push({ name: name, qty: qty, price: book.price });
    count += qty;
    total += qty * book.price;
  });
  if (!items.length) fail_('input', '볼 책을 골라 주세요');
  if (Number(body.total) !== total) fail_('changed', '책값이 바뀌었어요. 합계를 다시 확인해 주세요');

  var now = new Date();
  var itemSh = sheet_(SHEET.items);
  var id = nextId_(now, rows, itemSh.getDataRange().getValues());

  // 상세를 먼저 쓴다. 중간에 멈춰도 주문 목록에 없는 상세는 '취소'로 계산돼 집계에 들어가지 않는다
  var at = itemSh.getLastRow() + 1;
  itemSh.getRange(at, 1, items.length, 3).setNumberFormat('@');
  itemSh.getRange(at, 4, items.length, 3).setNumberFormat('#,##0');
  itemSh.getRange(at, 1, items.length, 7).setValues(items.map(function (it, n) {
    return [id, raw.season, it.name, it.qty, it.price, it.qty * it.price,
      "=IFERROR(INDEX('주문 목록'!M:M,MATCH(A" + (at + n) + ",'주문 목록'!A:A,0)),\"취소\")"];
  }));

  var summary = items.map(function (it) { return it.name + ' ' + it.qty + '권'; }).join(', ');
  var row = [id, now, raw.season, kind, who.name, group, who.phone, summary, count, total, false, false, '신청', requestId];
  var line = sh.getLastRow() + 1;
  sh.getRange(line, 1, 1, row.length).setNumberFormats([['@', 'yyyy-mm-dd hh:mm', '@', '@', '@', '@', '@', '@', '#,##0', '#,##0', 'General', 'General', '@', '@']]);
  sh.getRange(line, 11, 1, 2).insertCheckboxes();
  sh.getRange(line, 1, 1, row.length).setValues([row]);
  return { order: view_(row, raw), account: raw.account };
}

function lookup_(body) {
  var who = who_(body), raw = readRaw_(true);
  var orders = sheet_(SHEET.orders).getDataRange().getValues().slice(1)
    .filter(function (r) { return mine_(r, who); })
    .reverse().slice(0, 12)
    .map(function (r) { return view_(r, raw); });
  var out = { orders: orders };
  if (orders.length) out.account = raw.account;
  return out;
}

function cancel_(body) {
  var who = who_(body), raw = readRaw_(false);
  var sh = sheet_(SHEET.orders);
  var rows = sh.getDataRange().getValues();
  for (var i = 1; i < rows.length; i++) {
    if (String(rows[i][0]) !== String(body.id) || !mine_(rows[i], who)) continue;
    if (rows[i][12] === '신청') {
      if (!view_(rows[i], raw).canCancel) fail_('locked', '입금했거나 마감한 신청은 담당자에게 말씀해 주세요');
      sh.getRange(i + 1, 13).setValue('취소');
      rows[i][12] = '취소';
    }
    return { order: view_(rows[i], raw) };
  }
  fail_('missing', '찾는 신청이 없어요');
}

/* ---------- 도움 함수 ---------- */

function who_(body) {
  // 맨 앞의 = + - @ ' 는 시트가 수식으로 읽을 수 있어 지운다
  var name = String(body.name || '').replace(/[\u0000-\u001f]/g, ' ').replace(/^[\s=+\-@']+/, '').replace(/\s+/g, ' ').trim();
  var digits = String(body.phone || '').replace(/\D/g, '');
  if (!name || name.length > 20) fail_('input', '이름을 20자 안으로 적어 주세요');
  if (!/^01\d{8,9}$/.test(digits)) fail_('input', '휴대폰 번호를 다시 확인해 주세요');
  return { name: name, phone: digits.replace(/^(\d{3})(\d{3,4})(\d{4})$/, '$1-$2-$3') };
}

function mine_(row, who) {
  var flat = function (s) { return String(s).replace(/\s/g, ''); };
  return flat(row[4]) === flat(who.name) && String(row[6]).replace(/\D/g, '') === who.phone.replace(/\D/g, '');
}

function view_(r, raw) {
  var paid = r[10] === true, delivered = r[11] === true, canceled = r[12] !== '신청';
  return {
    id: String(r[0]), at: new Date(r[1]).getTime(), season: String(r[2]), kind: String(r[3]), name: String(r[4]), group: String(r[5]),
    summary: String(r[7]), count: Number(r[8]), total: Number(r[9]), paid: paid, delivered: delivered, canceled: canceled,
    canCancel: !paid && !delivered && !canceled && String(r[2]) === raw.season && status_(raw) === 'open'
  };
}

function nextId_(now, orders, items) {
  var day = Utilities.formatDate(now, TZ, 'yyMMdd') + '-', max = 0;
  orders.concat(items).forEach(function (r) {
    var id = String(r[0]);
    if (id.indexOf(day) === 0) max = Math.max(max, Number(id.slice(day.length)) || 0);
  });
  var n = String(max + 1);
  return day + (n.length < 3 ? ('00' + n).slice(-3) : n);
}

function sheet_(name) {
  var sh = SpreadsheetApp.getActive().getSheetByName(name);
  if (!sh) fail_('setup', '아직 신청을 준비하고 있어요');
  return sh;
}

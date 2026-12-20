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
var SHOP_HOST = 'https://www.qtm.or.kr/';
var SHOP_URL = SHOP_HOST + 'shop/list.php?ca_id=30';   // 큐티엠 쇼핑몰 정기간행물 목록
var AUTO_ROWS = [
  ['자동 넘기기', '켬', '켬이면 매달 시작일에 다음 달 월호로 저절로 넘어가요. 멈추려면 끔'],
  ['매달 시작일', '10', '다음 달 책 신청을 받기 시작하는 날'],
  ['매달 마감일', '25', '이날 밤 12시까지 받아요'],
  ['다른 마감일', '2월 23일', '그 달만 마감이 다를 때. 여러 달은 2월 23일, 9월 20일처럼 적어요']
];
var SAMPLE_BOOKS = [
  ['예시 장년 QT', '장년', 5000, '', true],
  ['예시 청소년 QT', '중고등부', 4500, '', true],
  ['예시 어린이 QT', '초등부', 4000, '', true]
];

/* ---------- 시트 메뉴와 처음 설정 ---------- */

function onOpen() {
  SpreadsheetApp.getUi().createMenu('QT 신청')
    .addItem('이번 달 책 불러오기', 'importBooks').addSeparator().addItem('처음 설정하기', 'setup').addToUi();
}

/** 설정이나 책 목록을 고치면 신청 화면에 바로 반영되게 저장해 둔 값을 지운다 */
function onEdit() {
  CacheService.getScriptCache().remove('raw');
}

/** 없는 시트만 만든다. 이미 있는 시트는 건드리지 않으므로 다시 눌러도 된다 */
function setup() {
  askScopes_();
  var ss = SpreadsheetApp.getActive();
  ss.setSpreadsheetTimeZone(TZ);

  makeSheet_(ss, SHEET.config, ['항목', '값', '설명'], function (sh) {
    var now = new Date();
    var ym = Utilities.formatDate(now, TZ, 'yyyy-MM').split('-').map(Number);
    var next = ym[1] === 12 ? [ym[0] + 1, 1] : [ym[0], ym[1] + 1];
    var close = new Date(Date.UTC(next[0], next[1] - 1, 1) - 3 * 86400000);
    var rows = [
      ['월호', next[0] + '년 ' + next[1] + '월호', '달마다 바꿔 주세요. 예: 2027년 1월호. 바꾸면 그 달 책 표지를 저절로 불러와요'],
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
    sh.getRange(2, 1, SAMPLE_BOOKS.length, 5).setValues(SAMPLE_BOOKS);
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

  var note = addAutoRows_() ? applyPeriod_() : '';
  addTriggers_(ss);
  CacheService.getScriptCache().remove('raw');
  ss.toast('시트를 준비했어요. ' + note + ' 설정을 확인하고 이번 달 책 불러오기를 눌러 주세요.', 'QT 신청', 8);
}

function makeSheet_(ss, name, head, fill) {
  if (ss.getSheetByName(name)) return;
  var sh = ss.insertSheet(name, ss.getNumSheets());
  sh.getRange(1, 1, 1, head.length).setValues([head]).setFontWeight('bold').setBackground('#f4f4f5');
  sh.setFrozenRows(1);
  fill(sh);
}

/* ---------- 큐티엠 쇼핑몰에서 이번 달 책 불러오기 ---------- */

/** 메뉴에서 누를 때 */
function importBooks() {
  askScopes_();
  SpreadsheetApp.getUi().alert('이번 달 책 불러오기', importSafely_(), SpreadsheetApp.getUi().ButtonSet.OK);
}

/** 권한 창에서 빼놓고 허용한 것이 있으면 여기서 멈추고 다시 묻는다. 허용한 뒤 한 번 더 실행한다 */
function askScopes_() {
  ScriptApp.requireAllScopes(ScriptApp.AuthMode.FULL);
}

/** 월호를 바꾸면 신청 날짜와 책을, 매달 날짜를 바꾸면 신청 날짜를 맞춘다. '처음 설정하기'가 트리거로 걸어 둔다 */
function onSeasonEdit(e) {
  var sh = e.range.getSheet();
  if (sh.getName() !== SHEET.config || e.range.getColumn() > 2) return;
  var touched = sh.getRange(e.range.getRow(), 1, e.range.getNumRows(), 1).getValues();
  touched = touched.map(function (r) { return String(r[0]).trim(); });
  var season = touched.indexOf('월호') >= 0;
  if (!season && !touched.some(function (k) { return ['매달 시작일', '매달 마감일', '다른 마감일'].indexOf(k) >= 0; })) return;
  var msg = applyPeriod_();
  if (season) msg += '\n' + importSafely_();
  SpreadsheetApp.getActive().toast(msg, 'QT 신청', 15);
}

function addTriggers_(ss) {
  var has = ScriptApp.getProjectTriggers().map(function (t) { return t.getHandlerFunction(); });
  if (has.indexOf('onSeasonEdit') < 0) ScriptApp.newTrigger('onSeasonEdit').forSpreadsheet(ss).onEdit().create();
  if (has.indexOf('dailyCheck') < 0) ScriptApp.newTrigger('dailyCheck').timeBased().everyDays(1).atHour(0).inTimezone(TZ).create();
}

function importSafely_() {
  try {
    return importBooks_();
  } catch (err) {
    if (!err.code) console.error(err);
    if (err.code !== 'season' && err.code !== 'setup') clearOldCovers_();
    if (!err.code && /auth\/|권한|permission|authorization/i.test(String(err.message))) {
      return '구글 권한이 빠져 있어요. Apps Script에서 setup을 실행하고 권한을 모두 허용해 주세요.';
    }
    return err.code ? err.message : '큐티엠 쇼핑몰에서 책을 읽지 못했어요. 잠시 뒤 이번 달 책 불러오기를 눌러 주세요.';
  }
}

/** 새 월호 책을 아직 못 불러왔으면 지난달 표지가 이번 달 책처럼 보이지 않게 비운다. 직접 붙인 표지는 둔다 */
function clearOldCovers_() {
  if (PropertiesService.getScriptProperties().getProperty('imported') === config_().text['월호']) return;
  var sh = sheet_(SHEET.books);
  sh.getDataRange().getValues().forEach(function (r, i) {
    if (i && String(r[3]).indexOf(SHOP_HOST) === 0) sh.getRange(i + 1, 4).setValue('');
  });
  CacheService.getScriptCache().remove('raw');
}

/**
 * 표지는 이번 달 것으로 바꾸고, 처음 보는 책은 판매를 끈 채로 더한다.
 * 이미 있는 책의 가격과 판매 여부는 담당자가 정한 것이라 바꾸지 않고, 가격이 다르면 알려만 준다.
 */
function importBooks_() {
  CacheService.getScriptCache().remove('raw');
  var season = config_().text['월호'] || '';
  var ym = season_(season);
  if (!ym) fail_('season', '설정 시트의 월호를 2027년 1월호처럼 적어 주세요.');

  var res = UrlFetchApp.fetch(SHOP_URL, { muteHttpExceptions: true });
  if (res.getResponseCode() !== 200) throw new Error('쇼핑몰 응답 ' + res.getResponseCode());
  var all = parseShop_(res.getContentText('UTF-8'));
  if (!all.length) throw new Error('쇼핑몰 화면 구조가 바뀜');
  var found = all.filter(function (b) { return b.year === ym.year && b.month === ym.month; });
  if (!found.length) fail_('notyet', season + '가 아직 쇼핑몰에 없어요. 자동 넘기기가 켜져 있으면 날마다 다시 찾아봐요.');

  var sh = sheet_(SHEET.books);
  // 처음 설정이 넣어 둔 예시 책은 지운다
  var rows = sh.getDataRange().getValues();
  for (var i = rows.length - 1; i > 0; i--) {
    if (SAMPLE_BOOKS.some(function (s) { return s[0] === rows[i][0]; })) sh.deleteRow(i + 1);
  }
  rows = sh.getDataRange().getValues();

  var last = 1, updated = 0, priceDiff = [], gone = [], known = {};
  for (var r = 1; r < rows.length; r++) {
    var name = String(rows[r][0]).trim();
    if (!name) continue;
    last = r + 1;
    known['b:' + name] = true;
    var hit = found.filter(function (b) { return b.name === name; })[0];
    if (hit) {
      sh.getRange(r + 1, 4).setValue(hit.cover);
      updated++;
      if (rows[r][2] === '') sh.getRange(r + 1, 3).setValue(hit.price);
      else if (Number(rows[r][2]) !== hit.price && Number(rows[r][2]) !== hit.listPrice) priceDiff.push(name);
    } else if (String(rows[r][3]).indexOf(SHOP_HOST) === 0) {
      // 지난달 표지가 이번 달 책처럼 보이지 않게 비운다. 직접 붙인 다른 주소는 그대로 둔다
      sh.getRange(r + 1, 4).setValue('');
      if (rows[r][4] === true) gone.push(name);
    }
  }
  var fresh = found.filter(function (b) { return !known['b:' + b.name]; });
  if (fresh.length) {
    sh.getRange(last + 1, 5, fresh.length, 1).insertCheckboxes();
    sh.getRange(last + 1, 3, fresh.length, 1).setNumberFormat('#,##0');
    sh.getRange(last + 1, 1, fresh.length, 5).setValues(fresh.map(function (b) { return [b.name, b.target, b.price, b.cover, false]; }));
  }
  CacheService.getScriptCache().remove('raw');
  PropertiesService.getScriptProperties().setProperty('imported', season);

  var msg = [season + ' 표지를 ' + (updated + fresh.length) + '권 넣었어요.'];
  if (fresh.length) msg.push('새로 더한 책 ' + fresh.length + '권은 판매가 꺼져 있어요. 신청받을 책의 판매 칸을 켜 주세요.');
  if (priceDiff.length) msg.push('쇼핑몰과 가격이 다른 책: ' + priceDiff.join(', '));
  if (gone.length) msg.push('이번 달에 찾지 못한 책: ' + gone.join(', '));
  return msg.join('\n');
}

/** 상품 목록 HTML에서 이름, 월호, 가격, 표지를 꺼낸다 */
function parseShop_(page) {
  var seen = {};
  return page.split('<li class="sct_li').slice(1).map(function (li) {
    var img = li.match(/<img src="([^"]+)"[^>]*alt="([^"]*)"/);
    var title = img && plain_(img[2]).match(/^(.*?)\s*(\d{4})년\s*(\d{1,2})월호/);
    var prices = ((li.match(/class="sct_cost">([\s\S]*?)<\/div>/) || ['', ''])[1].match(/[\d,]+(?=원)/g) || [])
      .map(function (p) { return Number(p.replace(/,/g, '')); });
    if (!title || !prices.length || plain_(img[1]).indexOf(SHOP_HOST) !== 0) return null;
    return {
      name: title[1].replace(/\s*\(QTIN\)/g, '').replace(/^[\s=+\-@']+/, '').trim(),
      year: Number(title[2]), month: Number(title[3]),
      target: plain_((li.match(/class="sct_basic">([\s\S]*?)<\/div>/) || ['', ''])[1]).split(',')[0].replace(/^[\s=+\-@']+/, ''),
      price: prices[0], listPrice: prices[prices.length - 1], cover: plain_(img[1])
    };
  }).filter(function (b) {
    if (!b || !b.name || seen[b.name + b.year + b.month]) return false;
    return (seen[b.name + b.year + b.month] = true);
  });
}

function plain_(s) {
  return s.replace(/<[^>]*>/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'")
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
}

/* ---------- 매달 저절로 넘기기 ---------- */

/** 날마다 0시에서 1시 사이에 돈다. 시작일이 되면 다음 달 월호로 넘기고, 책을 아직 못 불러왔으면 다시 해 본다 */
function dailyCheck() {
  var conf = config_().text;
  if (conf['자동 넘기기'] !== '켬') return;
  var today = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd').split('-').map(Number);
  var next = today[1] === 12 ? { year: today[0] + 1, month: 1 } : { year: today[0], month: today[1] + 1 };
  var now = season_(conf['월호']);
  var period = period_(next, conf);
  var day = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
  var ahead = !now || next.year * 12 + next.month > now.year * 12 + now.month;
  if (ahead && period && day >= period.open && day <= period.close) {
    withLock_(function () {
      setConfig_('월호', next.year + '년 ' + next.month + '월호');
      setConfig_('신청 시작', period.open);
      setConfig_('신청 마감', period.close);
    });
  }
  if (PropertiesService.getScriptProperties().getProperty('imported') !== config_().text['월호']) console.log(importSafely_());
}

function season_(text) {
  var m = String(text || '').match(/(\d{4})\D+(\d{1,2})/);
  return m && Number(m[2]) >= 1 && Number(m[2]) <= 12 ? { year: Number(m[1]), month: Number(m[2]) } : null;
}

/** 그 월호를 신청받는 날짜. 1월호는 12월에 받는다. 날짜를 정할 수 없으면 null */
function period_(season, conf) {
  var year = season.month === 1 ? season.year - 1 : season.year;
  var month = season.month === 1 ? 12 : season.month - 1;
  var first = parseInt(conf['매달 시작일'], 10), last = parseInt(conf['매달 마감일'], 10);
  var rule = /(\d{1,2})\s*월\s*(\d{1,2})\s*일/g, m;
  while ((m = rule.exec(conf['다른 마감일'] || ''))) if (Number(m[1]) === month) last = Number(m[2]);
  var end = new Date(Date.UTC(year, month, 0)).getUTCDate();   // 그달의 마지막 날
  last = Math.min(last, end);
  if (!(first >= 1 && first <= last)) return null;
  var text = function (d) { return year + '-' + ('0' + month).slice(-2) + '-' + ('0' + d).slice(-2); };
  return { open: text(first), close: text(last) };
}

/** 지금 월호에 맞춰 신청 시작과 마감을 다시 적는다 */
function applyPeriod_() {
  var conf = config_().text, now = season_(conf['월호']);
  var period = now && period_(now, conf);
  if (!period) return '신청 날짜를 정하지 못했어요. 월호와 매달 시작일, 마감일을 확인해 주세요.';
  setConfig_('신청 시작', period.open);
  setConfig_('신청 마감', period.close);
  return '신청 기간을 ' + period.open + '부터 ' + period.close + '까지로 맞췄어요.';
}

/** 설정 시트를 { text: 보이는 글자, value: 원래 값, row: 줄 번호 }로 읽는다 */
function config_() {
  var range = sheet_(SHEET.config).getDataRange();
  var values = range.getValues(), shown = range.getDisplayValues();
  var out = { text: {}, value: {}, row: {} };
  for (var i = 1; i < values.length; i++) {
    var key = String(shown[i][0]).trim();
    out.text[key] = String(shown[i][1]).trim();
    out.value[key] = values[i][1];
    out.row[key] = i + 1;
  }
  return out;
}

function setConfig_(key, value) {
  var row = config_().row[key];
  if (!row) fail_('setup', '설정 시트에 ' + key + ' 줄이 없어요.');
  sheet_(SHEET.config).getRange(row, 2).setNumberFormat('@').setValue(value);
  CacheService.getScriptCache().remove('raw');
}

/** 예전 코드로 만든 설정 시트에 새로 생긴 줄을 더한다 */
function addAutoRows_() {
  var sh = sheet_(SHEET.config), has = config_().row, added = false;
  AUTO_ROWS.forEach(function (r) {
    if (has[r[0]]) return;
    var line = sh.getLastRow() + 1;
    sh.getRange(line, 1, 1, 3).setNumberFormat('@').setValues([r]);
    added = true;
  });
  return added;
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

  var read = config_(), conf = read.text, dates = read.value;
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
    if (!(qty >= 1 && qty <= MAX_QTY && Math.floor(qty) === qty)) fail_('input', '권수를 다시 확인해 주세요');
    picked['b:' + name] = true;
    items.push({ name: name, qty: qty, price: book.price });
    count += qty;
    total += qty * book.price;
  });
  if (!items.length) fail_('input', '볼 책을 골라 주세요');
  if (kind === '개인' && count !== 1) fail_('input', '개인은 1권만 신청할 수 있어요. 여러 권은 가정으로 신청해 주세요');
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

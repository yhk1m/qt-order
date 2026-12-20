// © 2026 김용현
(() => {
  const CACHE = 'qt-catalog-1', DRAFT = 'qt-draft-1';
  const app = document.getElementById('app');
  const firstSkeleton = app.innerHTML;

  /* ---------- 도움 함수 ---------- */
  // 시트에서 온 글자는 모두 글자로만 넣는다 (HTML로 해석하지 않는다)
  function h(tag, props, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v == null || v === false) continue;
      if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k in el && typeof v === 'boolean') el[k] = v;
      else el.setAttribute(k, v);
    }
    el.append(...kids.flat().filter(k => k != null && k !== false && k !== ''));
    return el;
  }
  const PATHS = {
    book: 'M12 7c-2-1.5-5-2-8-2v13c3 0 6 .5 8 2 2-1.5 5-2 8-2V5c-3 0-6 .5-8 2v13',
    minus: 'M6 12h12',
    plus: 'M12 6v12M6 12h12',
    clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M12 7v5l3 2',
    offline: 'M4 4l16 16M2 9a15 15 0 0 1 5-3M11 5a15 15 0 0 1 11 4M5 13a10 10 0 0 1 5-3M15.5 11a10 10 0 0 1 3.5 2M9 16.5a5 5 0 0 1 6 0M12 20h.01',
  };
  function icon(name, size = 24) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg'), path = document.createElementNS(ns, 'path');
    const attrs = { viewBox: '0 0 24 24', width: size, height: size, fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' };
    for (const [k, v] of Object.entries(attrs)) svg.setAttribute(k, v);
    path.setAttribute('d', PATHS[name]);
    svg.append(path);
    return svg;
  }
  const won = n => `${n.toLocaleString('ko-KR')}원`;
  const day = t => new Date(t).toLocaleDateString('ko-KR', { timeZone: 'Asia/Seoul', month: 'long', day: 'numeric', weekday: 'long' });
  // 한국 날짜로 마감까지 남은 날. 5~3일은 노랑, 2일부터 당일까지는 빨강
  function dday(close) {
    const date = t => Math.floor((t + 9 * 36e5) / 864e5);
    const left = date(close) - date(Date.now());
    return h('span', { class: `dday${left <= 2 ? ' red' : left <= 5 ? ' yellow' : ''}` }, left <= 0 ? 'D-DAY' : `D-${left}`);
  }
  function phoneView(v) {
    const d = v.replace(/\D/g, '').slice(0, 11);
    if (d.length < 4) return d;
    if (d.length < 8) return `${d.slice(0, 3)}-${d.slice(3)}`;
    return `${d.slice(0, 3)}-${d.slice(3, d.length - 4)}-${d.slice(-4)}`;
  }
  // 저장이 막힌 브라우저에서도 신청은 되도록 실패는 넘어간다
  const store = {
    get(box, key) { try { return JSON.parse(window[box].getItem(key)); } catch { return null; } },
    set(box, key, v) { try { window[box].setItem(key, JSON.stringify(v)); } catch { /* 넘어감 */ } },
  };
  let toastTimer;
  function toast(text) {
    const t = document.getElementById('toast');
    t.textContent = text;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 3000);
  }
  const newId = () => crypto.randomUUID ? crypto.randomUUID()
    : Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');

  /* ---------- 상태 ---------- */
  const blank = () => ({ kind: '개인', qty: { 개인: {}, 가정: {} }, name: '', phone: '', group: '', agree: false, requestId: '', sent: '' });
  let draft = { ...blank(), ...(api.demo ? null : store.get('sessionStorage', DRAFT)) };
  // 예전 화면에서 여러 권을 골라 둔 채로 다시 왔으면 첫 책만 남긴다
  draft.qty.개인 = Object.fromEntries(Object.entries(draft.qty.개인).slice(0, 1));
  let catalog = null, stale = false, loadError = null, done = null, busy = false;
  const save = () => { if (!api.demo) store.set('sessionStorage', DRAFT, draft); };

  function picks() {
    const qty = draft.qty[draft.kind];
    return catalog.books.filter(b => qty[b.name] > 0).map(b => ({ name: b.name, qty: qty[b.name], price: b.price, cover: b.cover }));
  }
  const sum = list => list.reduce((s, i) => ({ count: s.count + i.qty, total: s.total + i.qty * i.price }), { count: 0, total: 0 });
  // 저장해 둔 목록을 먼저 보여 줄 때도 마감이 지났으면 닫힌 것으로 본다
  const statusNow = c => c.status === 'preparing' ? 'preparing' : Date.now() < c.open ? 'before' : Date.now() > c.close ? 'closed' : 'open';
  const signature = c => JSON.stringify([c.season, c.open, c.close, c.status, c.notice, c.privacy, c.groupLabel, c.groups, c.books]);

  async function load() {
    loadError = null;
    if (!api.demo && !catalog) {
      const saved = store.get('localStorage', CACHE);
      if (saved && Array.isArray(saved.books)) {
        catalog = { ...saved, status: statusNow(saved) };
        renderCatalogPages();
      }
    }
    const before = catalog && signature(catalog);
    try {
      const fresh = await api.catalog();
      catalog = fresh;
      if (!api.demo) store.set('localStorage', CACHE, fresh);
      const changed = stale || before !== signature(fresh);
      stale = false;
      for (const qty of Object.values(draft.qty)) {
        for (const name of Object.keys(qty)) if (!fresh.books.some(b => b.name === name)) delete qty[name];
      }
      // 처음 받았으면 그린다. 다시 받은 것이면 내용이 바뀌었을 때만, 양식을 적는 중이 아닐 때 그린다
      if (!before || (changed && !(route() === 'info' && canInfo()))) renderCatalogPages();
    } catch (err) {
      if (catalog && err.code !== 'setup') {
        if (!stale) { stale = true; if (route() === '') render(); }
      } else {
        catalog = null;
        loadError = err;
        renderCatalogPages();
      }
    }
  }
  // 내 신청과 신청 끝 화면은 책 목록과 상관없으니 그대로 둔다
  function renderCatalogPages() {
    if (route() !== 'my' && !(route() === 'done' && done)) render();
  }

  /* ---------- 화면 나누기 ---------- */
  const route = () => location.hash.replace(/^#\/?/, '');
  const canInfo = () => catalog && catalog.status === 'open' && picks().length > 0;
  const go = to => { if (route() === to) render(); else location.hash = `#/${to}`; };
  const replaceRoute = to => history.replaceState(null, '', `${location.pathname}${location.search}#/${to}`);
  const focusTop = () => { scrollTo(0, 0); app.tabIndex = -1; app.focus({ preventScroll: true }); };

  function paint(hasBar, ...nodes) {
    app.removeAttribute('aria-busy');
    app.classList.toggle('has-bar', hasBar);
    app.replaceChildren(...nodes.filter(Boolean));
  }

  function render() {
    const r = route();
    document.getElementById('toMy').hidden = r === 'my';
    if (r === 'my') return viewMy();
    if (r === 'done' && done) return viewDone();
    if (loadError) return viewError();
    if (!catalog) {
      app.setAttribute('aria-busy', 'true');
      app.classList.remove('has-bar');
      app.innerHTML = firstSkeleton;
      return;
    }
    if (r === 'info' && canInfo()) return viewInfo();
    if (r) replaceRoute('');
    if (catalog.status !== 'open' || !catalog.books.length) return viewClosed();
    viewBooks();
  }

  const empty = (ic, title, text, button) => h('div', { class: 'empty' }, h('div', { class: 'ic' }, icon(ic, 32)), h('h1', null, title), text && h('p', null, text), button);

  function viewError() {
    if (loadError.code === 'setup') return paint(false, empty('clock', '신청을 준비하고 있어요', '준비가 끝나면 여기에서 신청할 수 있어요'));
    const retry = () => { loadError = null; render(); load(); };
    paint(false, empty('offline', '책 목록을 불러오지 못했어요', '인터넷 연결을 확인하고 다시 시도해 주세요',
      h('button', { class: 'dt-btn dt-btn--l dt-btn--brand-weak', onclick: retry }, '다시 불러오기')));
  }

  function viewClosed() {
    const c = catalog;
    if (c.status === 'before') return paint(false, empty('clock', `${day(c.open)}부터 신청해요`, `${c.season} 신청은 ${day(c.close)}까지 받아요`));
    if (c.status === 'closed') {
      return paint(false, empty('clock', `${c.season} 신청이 끝났어요`, '추가로 필요하면 담당자에게 말씀해 주세요',
        h('a', { class: 'dt-btn dt-btn--l dt-btn--brand-weak', href: '#/my' }, '내 신청 보기')));
    }
    paint(false, empty('book', '신청할 책을 준비하고 있어요', '준비가 끝나면 여기에서 신청할 수 있어요'));
  }

  /* ---------- 1. 책 고르기 ---------- */
  function cover(b) {
    const none = () => h('div', { class: 'cover cover-none' }, icon('book', 28));
    if (!b.cover) return none();
    const img = h('img', { class: 'cover', alt: '', referrerpolicy: 'no-referrer' });
    img.addEventListener('error', () => img.replaceWith(none()));
    img.src = b.cover;
    return img;
  }
  const bookText = b => h('div', { class: 'book-tx' },
    h('span', { class: 'book-name' }, b.name), b.target && h('span', { class: 'book-target' }, b.target), h('span', { class: 'book-price' }, won(b.price)));

  function viewBooks() {
    const c = catalog;
    const count = h('span'), total = h('b'), tip = h('p', { class: 'mode-tip' }), list = h('div', { class: 'books' });
    const next = h('button', { class: 'dt-btn dt-btn--l dt-btn--primary dt-btn--block', onclick: () => go('info') }, '신청자 적으러 가기');

    function refresh() {
      const s = sum(picks());
      count.textContent = s.count ? `${s.count}권` : '볼 책을 골라 주세요';
      total.textContent = s.count ? won(s.total) : '';
      next.disabled = !s.count;
      save();
    }
    // 개인은 전체에서 1권만 고른다
    function pickCard(b, qty) {
      const box = h('input', { type: 'radio', name: 'book', checked: qty[b.name] > 0 });
      const card = h('label', { class: 'book' }, cover(b), bookText(b), box);
      card.classList.toggle('on', box.checked);
      box.addEventListener('change', () => {
        draft.qty.개인 = { [b.name]: 1 };
        for (const el of list.children) el.classList.toggle('on', el === card);
        refresh();
      });
      return card;
    }
    function stepCard(b, qty) {
      const out = h('output', { 'aria-live': 'polite' });
      const less = h('button', { type: 'button', 'aria-label': `${b.name} 1권 빼기`, onclick: () => change(-1) }, icon('minus'));
      const more = h('button', { type: 'button', 'aria-label': `${b.name} 1권 더하기`, onclick: () => change(1) }, icon('plus'));
      const card = h('div', { class: 'book qty' }, cover(b), bookText(b), h('div', { class: 'step' }, less, out, more));
      const mark = () => {
        const n = qty[b.name] || 0;
        out.textContent = n;
        less.disabled = n === 0;
        more.disabled = n >= 50;
        card.classList.toggle('on', n > 0);
      };
      const change = d => {
        const n = (qty[b.name] || 0) + d;
        if (n > 0) qty[b.name] = n; else delete qty[b.name];
        mark(); refresh();
      };
      mark();
      return card;
    }
    function drawList() {
      const one = draft.kind === '개인', qty = draft.qty[draft.kind];
      tip.textContent = one ? '내가 볼 책을 1권 골라요' : '대표 한 사람이 가족 책을 모아서 신청해요';
      list.replaceChildren(...c.books.map(b => (one ? pickCard : stepCard)(b, qty)));
      refresh();
    }
    const kinds = h('div', { class: 'dt-seg mode', role: 'radiogroup', 'aria-label': '신청 단위' }, ['개인', '가정'].map(k =>
      h('label', null, h('input', { type: 'radio', name: 'kind', value: k, checked: draft.kind === k, onchange: () => { draft.kind = k; drawList(); } }), h('span', null, k))));
    const staleNote = stale && h('div', { class: 'notice stale' }, h('span', null, '연결이 끊겨서 저번에 본 목록을 보여 드려요'),
      h('button', { class: 'dt-btn', onclick: async e => { e.currentTarget.disabled = true; stale = false; await load(); if (route() === '') render(); } }, '새로 고치기'));

    paint(true,
      h('h1', null, `${c.season} 책을 골라 주세요`),
      h('p', { class: 'sub until' }, h('span', null, `${day(c.close)}까지 신청할 수 있어요`), dday(c.close)),
      api.demo && h('p', { class: 'notice' }, '연습 화면이에요. 실제로 신청되지 않아요'),
      c.notice && h('p', { class: 'notice' }, c.notice),
      staleNote, kinds, tip, list,
      h('div', { class: 'bar' }, h('div', { class: 'bar-in' }, h('div', { class: 'bar-sum', 'aria-live': 'polite' }, count, total), next)));
    drawList();
  }

  /* ---------- 양식 부품 ---------- */
  function field(id, label, input, hint) {
    const err = h('p', { class: 'err', id: `${id}-err`, hidden: true });
    input.id = id;
    input.setAttribute('aria-describedby', `${id}-err`);
    return {
      input,
      el: h('div', { class: 'field' }, h('label', { for: id }, label), input, hint && h('p', { class: 'hint' }, hint), err),
      /** 문구가 있으면 오류를 보여 주고 false, 없으면 지우고 true */
      show(msg) {
        err.textContent = msg || '';
        err.hidden = !msg;
        input.setAttribute('aria-invalid', msg ? 'true' : 'false');
        return !msg;
      },
    };
  }
  function whoFields(nameLabel, nameHint) {
    const name = field('name', nameLabel, h('input', { type: 'text', autocomplete: 'name', maxlength: 20, value: draft.name }), nameHint);
    const phone = field('phone', '휴대폰 번호', h('input', { type: 'tel', inputmode: 'numeric', autocomplete: 'tel', maxlength: 20, value: draft.phone }));
    const okName = () => name.show(draft.name.trim() ? '' : '이름을 적어 주세요');
    const okPhone = () => phone.show(/^01\d-\d{3,4}-\d{4}$/.test(draft.phone) ? '' : '010으로 시작하는 번호를 끝까지 적어 주세요');
    name.input.addEventListener('input', () => { draft.name = name.input.value; save(); if (draft.name.trim()) name.show(''); });
    name.input.addEventListener('blur', () => { if (draft.name) okName(); });
    phone.input.addEventListener('input', () => {
      const atEnd = phone.input.selectionStart === phone.input.value.length;
      draft.phone = phoneView(phone.input.value.replace(/^\+82[\s-]*0?/, '0'));
      if (atEnd) phone.input.value = draft.phone;
      save();
      if (/^01\d-\d{4}-\d{4}$/.test(draft.phone)) phone.show('');
    });
    phone.input.addEventListener('blur', () => { phone.input.value = draft.phone; if (draft.phone) okPhone(); });
    return {
      els: [name.el, phone.el],
      check() {
        const a = okName(), b = okPhone();
        if (!a) name.input.focus(); else if (!b) phone.input.focus();
        return a && b;
      },
    };
  }
  function wait(button, on) {
    busy = on;
    if (on) {
      button.dataset.label = button.textContent;
      button.setAttribute('aria-busy', 'true');
      button.setAttribute('aria-label', '보내고 있어요');
      button.replaceChildren(h('span', { class: 'dots' }, h('i'), h('i'), h('i')));
    } else {
      button.removeAttribute('aria-busy');
      button.removeAttribute('aria-label');
      button.textContent = button.dataset.label;
    }
  }

  /* ---------- 2. 신청자 적기 ---------- */
  // 고른 책 요약. 5종이 넘으면 3종만 보이고 나머지는 펼쳐 본다
  function pickedBox(items, count) {
    const row = i => h('li', null, cover(i), h('span', { class: 'picked-name' }, i.name), h('b', null, `${i.qty}권`));
    const list = h('ul', null, (items.length > 4 ? items.slice(0, 3) : items).map(row));
    const more = items.length > 4 && h('button', { type: 'button', class: 'picked-btn', onclick: () => { list.append(...items.slice(3).map(row)); more.remove(); } }, `${items.length - 3}종 더 보기`);
    return h('section', { class: 'picked', 'aria-label': '고른 책' },
      h('div', { class: 'picked-head' }, h('h2', null, `고른 책 ${count}권`), h('a', { class: 'picked-btn', href: '#/' }, '책 바꾸기')), list, more);
  }
  function viewInfo() {
    const c = catalog, items = picks(), s = sum(items), home = draft.kind === '가정';
    const who = whoFields(home ? '대표자 이름' : '이름', '입금할 때도 이 이름으로 보내 주세요');
    let group = null;
    if (c.groups.length) {
      if (!c.groups.includes(draft.group)) draft.group = '';
      group = field('group', c.groupLabel, h('select', { onchange: e => { draft.group = e.target.value; save(); group.show(''); } },
        h('option', { value: '' }, '골라 주세요'), c.groups.map(g => h('option', { value: g, selected: g === draft.group }, g))));
    }
    const agreeErr = h('p', { class: 'err', hidden: true }, '동의해야 신청할 수 있어요');
    const agree = h('input', { type: 'checkbox', checked: draft.agree, onchange: e => { draft.agree = e.target.checked; agreeErr.hidden = true; save(); } });
    const formErr = h('p', { class: 'form-err', role: 'alert', hidden: true });
    const send = h('button', { type: 'submit', class: 'dt-btn dt-btn--l dt-btn--primary dt-btn--block' }, `${won(s.total)} 신청하기`);

    async function submit(e) {
      e.preventDefault();
      if (busy) return;
      formErr.hidden = true;
      agreeErr.hidden = draft.agree;
      const groupOk = !group || group.show(draft.group ? '' : `${c.groupLabel} 칸을 골라 주세요`);
      if (!who.check()) return;
      if (!groupOk) return group.input.focus();
      if (!draft.agree) return agree.focus();

      const body = {
        action: 'order', season: c.season, kind: draft.kind, name: draft.name.trim(), phone: draft.phone, group: draft.group, agree: true,
        items: items.map(({ name, qty }) => ({ name, qty })), total: s.total,
      };
      // 같은 내용을 다시 보내면 같은 번호를 써서 서버가 한 건으로 알아본다
      const key = JSON.stringify(body);
      if (draft.sent !== key || !draft.requestId) { draft.sent = key; draft.requestId = newId(); save(); }
      wait(send, true);
      try {
        done = await api.send({ ...body, requestId: draft.requestId });
        busy = false;
        draft = { ...blank(), name: draft.name, phone: draft.phone, group: draft.group };
        save();
        // 뒤로 가기를 눌러도 다 적은 양식으로 돌아가지 않게 주소를 바꿔 넣는다
        replaceRoute('done');
        render();
        focusTop();
      } catch (err) {
        wait(send, false);
        formErr.textContent = err.code === 'network' ? '신청이 들어갔는지 확인하지 못했어요. 다시 눌러도 한 번만 신청돼요' : err.message;
        formErr.hidden = false;
        if (err.code === 'changed' || err.code === 'closed') {
          await load();
          if (route() === 'info') go('');
          toast(err.message);
        }
      }
    }

    paint(true,
      h('h1', null, home ? '대표자가 누구인가요?' : '누가 신청하나요?'),
      pickedBox(items, s.count),
      s.total > 0 && h('p', { class: 'hint after-picked' }, '신청하면 바로 입금 계좌를 알려 드려요'),
      h('form', { class: 'form', novalidate: true, onsubmit: submit },
        who.els, group && group.el,
        h('div', { class: 'agree-box' }, h('label', { class: 'agree' }, agree, '개인정보 안내에 동의해요'), c.privacy && h('p', { class: 'agree-tx' }, c.privacy), agreeErr),
        h('div', { class: 'bar' }, h('div', { class: 'bar-in' }, formErr, send))));
  }

  /* ---------- 3. 신청 끝 ---------- */
  const rows = list => h('dl', { class: 'rows' }, list.filter(Boolean).map(([k, v]) => h('div', null, h('dt', null, k), h('dd', null, v))));
  async function copy(text) {
    try { await navigator.clipboard.writeText(text); toast('계좌번호를 복사했어요'); }
    catch { toast('복사하지 못했어요. 번호를 길게 눌러 복사해 주세요'); }
  }
  const payBox = (amount, account, name, main) => h('section', { class: 'pay' },
    h('span', null, '보낼 금액'),
    h('span', { class: 'amount' }, won(amount)),
    h('span', { class: 'acct' }, `${account.bank} ${account.number}`),
    h('span', null, `받는 사람: ${account.holder}`),
    h('span', null, `보내는 사람: ${name}`),
    h('button', { class: `dt-btn dt-btn--l ${main ? 'dt-btn--primary' : ''}`, onclick: () => copy(account.number) }, '계좌번호 복사하기'));

  function viewDone() {
    const o = done.order;
    paint(false,
      h('h1', null, '신청했어요'),
      h('p', { class: 'sub' }, o.total > 0 ? '아래 계좌로 책값을 보내 주세요' : '책이 오면 전해 드릴게요'),
      o.total > 0 && payBox(o.total, done.account, o.name, true),
      rows([['월호', o.season], ['책', o.summary], [o.kind === '가정' ? '대표자' : '이름', o.name], o.group && ['소속', o.group], ['신청번호', o.id]]),
      h('div', { class: 'more' }, h('a', { class: 'dt-btn dt-btn--l', href: '#/' }, '책 더 신청하기')));
  }

  /* ---------- 내 신청 ---------- */
  function viewMy() {
    const result = h('div', { 'aria-live': 'polite' });
    const who = whoFields('이름');
    const find = h('button', { type: 'submit', class: 'dt-btn dt-btn--l dt-btn--primary dt-btn--block' }, '내 신청 찾기');
    const formErr = h('p', { class: 'form-err', role: 'alert', hidden: true });
    let me;

    function skeleton() {
      const line = w => h('div', { class: 'sk sk-line', style: `width:${w}` });
      const card = () => h('div', { class: 'order' }, line('45%'), h('div', { style: 'margin-top:1rem' }, line('100%'), line('80%'), line('60%')));
      result.replaceChildren(h('p', { class: 'sr' }, '신청을 찾고 있어요'), h('div', { class: 'orders', 'aria-hidden': 'true' }, card(), card()));
    }
    async function search(e) {
      e.preventDefault();
      if (busy || !who.check()) return;
      formErr.hidden = true;
      me = { name: draft.name.trim(), phone: draft.phone };
      busy = true;
      find.disabled = true;
      result.setAttribute('aria-busy', 'true');
      skeleton();
      try {
        show(await api.send({ action: 'lookup', ...me }));
      } catch (err) {
        result.replaceChildren();
        formErr.textContent = err.message;
        formErr.hidden = false;
      } finally {
        busy = false;
        find.disabled = false;
        result.removeAttribute('aria-busy');
      }
    }
    function show({ orders, account }) {
      if (!orders.length) {
        return result.replaceChildren(h('div', { class: 'empty' }, h('h2', null, '찾는 신청이 없어요'), h('p', null, '신청할 때 적은 이름과 번호인지 확인해 주세요')));
      }
      const owed = orders.filter(o => !o.canceled && !o.paid).reduce((s, o) => s + o.total, 0);
      result.replaceChildren(...[owed > 0 && payBox(owed, account, me.name, false), h('div', { class: 'orders' }, orders.map(card))].filter(Boolean));
    }
    function card(o) {
      const state = o.canceled ? '취소함' : o.delivered ? '책 받음' : o.paid ? '입금 확인' : '입금 전';
      return h('article', { class: `order${o.canceled ? ' off' : ''}` },
        h('div', { class: 'order-head' }, h('h2', null, o.season), h('span', { class: `state${state === '입금 전' ? ' wait' : ''}` }, state)),
        rows([['책', o.summary], ['합계', won(o.total)], ['신청한 날', day(o.at)], ['신청번호', o.id]]),
        o.canCancel && h('button', { class: 'dt-btn', onclick: () => askCancel(o) }, '신청 취소하기'));
    }
    function askCancel(o) {
      const err = h('p', { class: 'form-err', role: 'alert', hidden: true });
      const yes = h('button', { class: 'dt-btn dt-btn--l dt-btn--critical', onclick: async () => {
        if (busy) return;
        err.hidden = true;
        wait(yes, true);
        try {
          await api.send({ action: 'cancel', id: o.id, ...me });
          busy = false;
          box.close();
          toast('신청을 취소했어요');
          form.requestSubmit();
        } catch (e) {
          wait(yes, false);
          err.textContent = e.message;
          err.hidden = false;
        }
      } }, '신청 취소하기');
      const box = h('dialog', { 'aria-labelledby': 'ask' },
        h('h2', { id: 'ask' }, '이 신청을 취소할까요?'),
        h('p', { class: 'sub' }, o.summary), h('p', { class: 'sub' }, '마감 전에는 다시 신청할 수 있어요'), err,
        h('div', { class: 'two' }, h('button', { class: 'dt-btn dt-btn--l', onclick: () => box.close() }, '닫기'), yes));
      box.addEventListener('cancel', e => { if (busy) e.preventDefault(); });
      box.addEventListener('click', e => { if (e.target === box && !busy) box.close(); });
      box.addEventListener('close', () => box.remove());
      document.body.append(box);
      box.showModal();
    }

    const form = h('form', { class: 'form', novalidate: true, onsubmit: search }, who.els, formErr, find);
    paint(false, h('h1', null, '내 신청을 찾아볼까요?'), h('p', { class: 'sub' }, '신청할 때 적은 이름과 휴대폰 번호를 적어 주세요'), form, result);
  }

  /* ---------- 시작 ---------- */
  addEventListener('hashchange', () => { document.querySelector('dialog[open]')?.close(); render(); focusTop(); });
  if (route() === 'my') render();
  load();
})();

// © 2026 김용현
// 앱스스크립트와 주고받는 곳. 주소 뒤에 ?demo=1 을 붙이면 서버 없이 연습 자료로 움직인다.
(() => {
  const demo = new URLSearchParams(location.search).get('demo') === '1';

  class ApiError extends Error {
    constructor(code, message) { super(message); this.code = code; }
  }

  async function call(body, wait) {
    if (!window.QT_API) throw new ApiError('setup', '아직 신청을 준비하고 있어요');
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), wait);
    let data;
    try {
      // 헤더를 따로 붙이지 않아야(text/plain) 브라우저가 앱스스크립트에 사전 요청을 보내지 않는다
      const res = await fetch(window.QT_API, body
        ? { method: 'POST', body: JSON.stringify(body), signal: ctrl.signal }
        : { signal: ctrl.signal });
      data = await res.json();
    } catch {
      throw new ApiError('network', '연결이 잠깐 끊겼어요. 다시 시도해 주세요');
    } finally {
      clearTimeout(timer);
    }
    if (!data.ok) throw new ApiError(data.code, data.message);
    return data;
  }

  /* ----- 연습 자료: 저장하지 않고 이 탭의 메모리에만 둔다 ----- */
  function makeFake() {
    const orders = [];
    const now = new Date(), next = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    const account = { bank: '예시은행', number: '000-0000-0000', holder: '예시 교회' };
    const cat = {
      season: `${next.getFullYear()}년 ${next.getMonth() + 1}월호`, open: +now - 864e5, close: +now + 5 * 864e5, status: 'open',
      notice: '', groupLabel: '소속', groups: ['1교구', '2교구', '3교구', '청년부'],
      privacy: '이름, 소속, 휴대폰 번호를 QT 책 주문과 전달에만 쓰고, 책을 전달하고 3개월 안에 지워요. 동의하지 않으면 온라인으로 신청할 수 없어요.',
      books: [
        { name: '예시 장년 QT', target: '장년', price: 5000, cover: '' },
        { name: '예시 청소년 QT', target: '중고등부', price: 4500, cover: '' },
        { name: '예시 어린이 QT', target: '초등부', price: 4000, cover: '' },
      ],
    };
    const reply = v => new Promise(r => setTimeout(r, 900, structuredClone(v)));
    return {
      catalog: () => reply(cat),
      send(b) {
        if (b.action === 'order') {
          const o = {
            id: `연습-${orders.length + 1}`, at: Date.now(), season: cat.season, kind: b.kind, name: b.name, group: b.group, phone: b.phone,
            summary: b.items.map(i => `${i.name} ${i.qty}권`).join(', '), count: b.items.reduce((s, i) => s + i.qty, 0), total: b.total,
            paid: false, delivered: false, canceled: false, canCancel: true,
          };
          orders.unshift(o);
          return reply({ order: o, account });
        }
        const mine = orders.filter(o => o.name === b.name && o.phone === b.phone);
        if (b.action === 'lookup') return reply({ orders: mine, account });
        const o = mine.find(x => x.id === b.id);
        o.canceled = true;
        o.canCancel = false;
        return reply({ order: o });
      },
    };
  }
  const fake = demo && makeFake();

  window.api = {
    demo,
    catalog: () => demo ? fake.catalog() : call(null, 25000),
    send: body => demo ? fake.send(body) : call(body, 45000),
  };
})();

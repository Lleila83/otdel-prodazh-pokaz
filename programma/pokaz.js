'use strict';
// Вместо сервера: ответы из dannye.js. Нажатия живут только до обновления страницы, наружу ничего не уходит.
(() => {
  const D = window.POKAZ, NO = 'Это показ. В настоящей программе здесь начинается работа с интернетом и моделью';
  const gone = ['неактуально', 'отказ', 'не связываться'], now = () => new Date().toISOString().slice(0, 19);
  const full = id => D.client[id], draft = id => D.drafts.find(d => d.id === Number(id));
  const sent = new Set();
  const place = d => {
    const c = full(d.client_id);
    if (gone.includes(c.client.stage)) return '';
    if (['черновик', 'утверждён'].includes(d.status) && c.messages.some(m => m.side === 'я')) return 'отправлено';
    if (d.status === 'черновик' && D.drafts.some(a => a.client_id === d.client_id && a.status === 'утверждён')) return 'второй вариант';
    return d.status;
  };
  const counts = () => {
    const out = {}, seen = new Set();
    D.drafts.forEach(d => { const k = place(d), key = k + d.client_id; if (k && !seen.has(key)) { seen.add(key); out[k] = (out[k] || 0) + 1; } });
    return out;
  };
  const list = q => {
    const word = (q.get('q') || '').toLowerCase().replace(/ё/g, 'е');
    const items = D.clients.items.map(c => ({ ...c, ...['stage', 'next_step', 'next_date'].reduce((o, k) => ({ ...o, [k]: full(c.id).client[k] }), {}) })).filter(c =>
      (q.get('stage') ? c.stage === q.get('stage') : !gone.includes(c.stage)) && (!q.get('category') || c.category === q.get('category')) && (!q.get('industry') || c.industry === q.get('industry')) &&
      (!q.get('source') || c.source.startsWith(q.get('source'))) && (!word || `${c.name} ${c.city} ${c.region} ${c.industry}`.toLowerCase().replace(/ё/g, 'е').includes(word)));
    if (q.get('sort') === 'name') items.sort((a, b) => a.name.localeCompare(b.name));
    return { ...D.clients, items, total: items.length, page: 1 };
  };
  const GET = {
    state: () => ({ setup: false, in: true, form: 'pokaz', version: '' }),
    home: () => ({ ...D.home, ready: counts()['черновик'] || 0, tosend: counts()['утверждён'] || 0, hot: D.home.hot.map(c => ({ ...c, stage: full(c.id).client.stage })) }),
    clients: list, client: q => ({ ...full(q.get('id')), drafts: D.drafts.filter(d => d.client_id === Number(q.get('id'))) }),
    drafts: q => ({ items: D.drafts.filter(d => place(d) === (q.get('status') || 'черновик')), counts: counts() }),
    send: q => { const d = draft(q.get('id')); return { draft: d, client: full(d.client_id).client, sent: sent.has(d.id) }; },
    ways: q => D.ways[q.get('id')], jobs: () => D.jobs, kb: () => D.kb, settings: () => D.settings, report: q => D.report[q.get('days')] || D.report[1],
    talks: () => D.talks, 'report/text': () => 'Это показ программы, отчёт выдуманный.'
  };
  const POST = {
    draft: b => {
      const d = draft(b.id);
      if (b.body) d.body = b.body;
      if (b.status) d.status = b.status;
      return { ...d, issues: [] };
    },
    'client/message': b => {
      const c = full(b.id), at = now().replace('T', ' ');
      c.messages.push({ id: Date.now(), side: b.side, body: b.body, basis: b.basis || '', at });
      c.client.stage = b.side === 'я' ? 'разрешённое обращение' : 'ответ';
      if ((b.token || '').startsWith('otpravka-')) sent.add(Number(b.token.slice(9)));
      D.talks = [{ id: c.client.id, name: c.client.name, stage: c.client.stage, basis: '', body: b.body, side: b.side, at }, ...D.talks.filter(t => t.id !== c.client.id)];
      return {};
    },
    'client/save': b => { Object.assign(full(b.id).client, Object.fromEntries(['stage', 'notes', 'next_step', 'next_date'].filter(k => k in b).map(k => [k, b[k]]))); return {}; }
  };
  const real = window.fetch;
  window.fetch = async (url, opt = {}) => {
    if (typeof url !== 'string' || !url.startsWith('/api/')) return real(url, opt);
    const [path, query] = url.slice(5).split('?');
    const f = opt.method === 'POST' ? POST[path] : GET[path];
    const body = f ? f(opt.method === 'POST' ? JSON.parse(opt.body || '{}') : new URLSearchParams(query || '')) : { error: NO };
    const text = typeof body === 'string' ? body : JSON.stringify(body);
    return new Response(text, { status: f ? 200 : 400, headers: { 'Content-Type': 'application/json' } });
  };
  // Адреса выдуманы, поэтому вместо перехода рассказываем, что откроется в настоящей программе
  document.addEventListener('click', e => {
    const a = e.target.closest && e.target.closest('#app a[target=_blank], #app a[href^="/api/"]');
    if (!a) return;
    e.preventDefault();
    say(a.href.includes('mail.google') ? 'Здесь откроется почта, письмо уже с адресом и текстом. Теперь нажми «Отправила»' : a.closest('.ways') ? 'Здесь откроется мессенджер или сайт компании. Теперь нажми «Отправила»' : 'В показе адреса выдуманы, поэтому ничего не открывается');
  }, true);
})();

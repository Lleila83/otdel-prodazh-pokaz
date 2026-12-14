'use strict';
// Все данные вставляются как текст, а не как разметка: чужой сайт не сможет выполнить здесь свой код.
let form = '', timer = 0, opened = '';
const app = document.getElementById('app');

function h(tag, props, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'class') e.className = v;
    else if (k === 'value' || k === 'checked' || k === 'disabled' || k === 'open') e[k] = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat(9)) if (kid !== null && kid !== undefined && kid !== false) e.append(kid);
  return e;
}
const p = (...t) => h('p', null, ...t);
const tag = (t, c = '') => h('span', { class: 'tag ' + c }, t);
const btn = (t, f, c = '') => h('button', { type: 'button', class: c, onclick: guard(f) }, t);
const link = (url, t) => /^https?:\/\//.test(url || '') ? h('a', { href: url, target: '_blank', rel: 'noopener noreferrer' }, t || url) : (t || '');
const when = s => s ? s.slice(8, 10) + '.' + s.slice(5, 7) + '.' + s.slice(0, 4) + (s.length > 11 ? ' ' + s.slice(11, 16) : '') : '';
const num = n => Number(n || 0).toLocaleString('ru-RU');
const go = path => { location.hash = path; };

function say(text, bad) {
  const d = h('div', { class: bad ? 'bad' : '' }, text);
  document.getElementById('note').append(d);
  setTimeout(() => d.remove(), bad ? 8000 : 3500);
}
function guard(f) {
  return async ev => {
    const b = ev && ev.currentTarget;
    if (b && b.tagName === 'BUTTON') b.disabled = true;
    try { await f(ev); } catch (e) { say(e.message, true); } finally { if (b && b.tagName === 'BUTTON') b.disabled = false; }
  };
}
async function api(path, body) {
  let r;
  try {
    r = await fetch('/api/' + path, body === undefined ? {} : {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Form': form }, body: JSON.stringify(body)
    });
  } catch (e) { throw new Error('Программа не отвечает. Запусти её заново с рабочего стола'); }
  const d = await r.json().catch(() => ({}));
  if (r.status === 401) { start(); throw new Error('Нужно войти'); }
  if (!r.ok) throw new Error(d.error || 'Не получилось');
  return d;
}
async function copy(text) {
  await navigator.clipboard.writeText(text);
  say('Скопировано');
}
// Адрес, который открывает нужное место уже с текстом. Где сайт так не умеет, текст вставляется из памяти компьютера
function ready(w, body, name) {
  const t = encodeURIComponent(body);
  if (w.kind === 'Почта') return `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(w.value)}&su=${encodeURIComponent('Идея для «' + name + '»')}&body=${t}`;
  if (w.kind === 'Телеграм' || w.kind === 'ВатсАп') return `${w.url}?text=${t}`;
  return w.url;
}
function field(name, title, value, type = 'text', extra = {}) {
  const el = type === 'area' ? h('textarea', { name, rows: extra.rows || 4, value: value || '', ...extra })
    : type === 'select' ? h('select', { name, ...extra.on }, extra.items.map(([v, t]) => h('option', { value: v, ...(String(v) === String(value) ? { selected: true } : {}) }, t)))
      : h('input', { name, type, value: value === null || value === undefined ? '' : value, ...extra });
  return h('label', null, title, el);
}
function read(box) {
  const out = {};
  box.querySelectorAll('[name]').forEach(e => { out[e.name] = e.type === 'checkbox' ? e.checked : e.value; });
  return out;
}
const checks = (name, items, on) => h('div', { class: 'chips', 'data-set': name }, items.map(i => h('label', null, h('input', { type: 'checkbox', value: i, checked: on.includes(i) }), i)));
const picked = (box, name) => [...box.querySelectorAll(`[data-set="${name}"] input:checked`)].map(e => e.value);
const SHOW = { 'новый': 'новая', 'проверка': 'под вопросом', 'анализ': 'изучаю', 'перспективный': 'подходит', 'предложение': 'сообщение готово', 'согласование': 'ждёт решения', 'разрешённое обращение': 'написала',
  'ответ': 'ответили', 'заинтересованность': 'интересно', 'консультация': 'обсуждаем', 'коммерческое предложение': 'жду решения по цене', 'выполнение проекта': 'в работе', 'завершение': 'сделано', 'отложено': 'на потом', 'не связываться': 'больше не писать' };
const stageTag = s => tag(SHOW[s] || s, ['отказ', 'не связываться'].includes(s) ? 'bad' : ['проверка', 'согласование', 'отложено', 'неактуально'].includes(s) ? 'calm' : '');
const CAT = { A: 'Сам ищет исполнителя', B: 'Видна задача', C: 'Новый или растущий', D: 'Партнёр', E: 'Уже общались' };
const BASE = { 'запрос': 'Ответ на опубликованный заказ', 'согласие': 'Есть согласие получать предложения', 'написал сам': 'Клиент написал первым', 'без согласия': 'Согласия нет, решила сама' };
const REASONS = ['Не моя манера', 'Слабая зацепка', 'Идея не подходит', 'Неправда или неточность', 'Компания не подходит'];

// ---------- рамка и вход ----------
function portion(list, size, draw) {
  const box = h('div', null), more = h('p', null);
  let shown = 0;
  const add = () => {
    list.slice(shown, shown + size).forEach(x => box.append(draw(x)));
    shown += size;
    more.replaceChildren(...(shown < list.length ? [btn(`Показать ещё, осталось ${list.length - shown}`, add)] : []));
  };
  add();
  return [box, more];
}
const MENU = [['', 'Сегодня'], ['teksty', 'Сообщения'], ['klienty', 'Клиенты'], ['poisk', 'Найти клиентов'], ['zakazy', 'Свежие заказы']];
const MORE = [['perepiska', 'Переписка'], ['otchet', 'Отчёт'], ['raspisanie', 'Расписание'], ['znaniya', 'Правила текстов']];

async function start() {
  clearTimeout(timer);
  const s = await fetch('/api/state').then(r => r.json()).catch(() => null);
  if (!s) { app.replaceChildren(h('p', { class: 'wait' }, 'Программа не отвечает. Запусти её заново с рабочего стола.')); return; }
  if (!s.in) return login(s.setup);
  form = s.form;
  const item = m => h('a', { href: '#' + m[0], 'data-page': m[0], onclick: () => side.classList.remove('open') }, m[1]);
  app.replaceChildren(h('div', { id: 'stopbar' }), h('div', { class: 'frame' },
    h('nav', { class: 'side', id: 'side', 'aria-label': 'Разделы' }, h('div', { class: 'brand' }, 'Отдел продаж'),
      MENU.map(item), h('details', { class: 'more', id: 'more' }, h('summary', null, 'Ещё'), MORE.map(item))),
    h('div', null, h('div', { class: 'top', id: 'top' }, h('button', { type: 'button', class: 'menu', onclick: () => side.classList.add('open') }, 'Меню'),
      h('span', { class: 'state', id: 'state' }), btn('Остановить', emergency, 'danger')),
    h('main', { id: 'main', tabindex: '-1' }))));
  const side = document.getElementById('side');
  watch();
  show();
}
function login(first) {
  const box = h('form', { class: 'login', onsubmit: guard(async e => {
    e.preventDefault();
    const v = read(box);
    if (first && v.password !== v.again) throw new Error('Пароли не совпали');
    await fetch('/api/' + (first ? 'setup' : 'login'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: v.password }) })
      .then(async r => { if (!r.ok) throw new Error((await r.json()).error); });
    start();
  }) }, h('h1', null, 'Отдел продаж'),
  p(first ? 'Придумай пароль от 8 знаков. Он останется только на этом компьютере. Восстановить его нельзя, поэтому запиши.' : 'Введи пароль, который ты придумала при первом запуске.'),
  field('password', 'Пароль', '', 'password', { autocomplete: first ? 'new-password' : 'current-password', required: true }),
  first && field('again', 'Пароль ещё раз', '', 'password', { autocomplete: 'new-password', required: true }),
  h('p', null), h('button', { class: 'main' }, first ? 'Сохранить и войти' : 'Войти'));
  app.replaceChildren(box);
  box.querySelector('input').focus();
}
async function emergency() {
  await api('stop', { on: true });
  say('Всё остановлено. Прогресс сохранён');
  await watch(); show();
}
async function watch() {
  clearTimeout(timer);
  const s = document.getElementById('state');
  if (!s) return;
  let wait = 5000;
  try {
    const d = await api('home');
    const bar = document.getElementById('stopbar');
    bar.replaceChildren(...(d.stop ? [h('div', { class: 'stopbar' }, 'Включена аварийная остановка. Новые работы не запускаются.',
      btn('Снять остановку', async () => { await api('stop', { on: false }); await watch(); show(); }))] : []));
    document.getElementById('top').classList.toggle('idle', !d.job);      // кнопка остановки нужна, только когда есть что останавливать
    s.textContent = d.job ? (d.job.step || 'В очереди: ' + d.job.title) : '';
    const key = JSON.stringify([d.job && [d.job.id, d.job.status, d.job.done], d.last && [d.last.id, d.last.status], d.stop]);
    if (opened && key !== opened && ['', 'poisk', 'zakazy'].includes(page()[0]) && !document.querySelector('main textarea:focus, main input:focus')) show(true);
    opened = key;
    if (d.job) wait = 2500;
  } catch (e) { return; }
  timer = setTimeout(watch, wait);
}
const page = () => location.hash.slice(1).split('/');
async function show(quiet) {
  const main = document.getElementById('main');
  if (!main) return;
  const [name, arg] = page();
  document.querySelectorAll('[data-page]').forEach(a => a.dataset.page === name ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  if (!quiet) document.getElementById('more').open = MORE.some(m => m[0] === name);
  try {
    const kids = await (PAGES[name] || PAGES[''])(arg);
    if (page()[0] !== name) return;
    const y = scrollY;
    main.replaceChildren(...kids.flat(9).filter(Boolean));
    if (quiet) scrollTo(0, y); else { scrollTo(0, 0); }
  } catch (e) { main.replaceChildren(h('h1', null, 'Не получилось открыть'), p(e.message), btn('Попробовать ещё раз', () => show())); }
}
addEventListener('hashchange', () => show());

// ---------- общие куски ----------
function clientLine(c) {
  return h('div', { class: 'item' }, h('div', null, h('a', { class: 'name', href: '#klient/' + c.id }, c.name), h('div', { class: 'small' }, [c.industry, c.city || c.region].filter(Boolean).join(', ')),
    c.next_step ? p(h('b', null, 'Дальше. '), c.next_step.replace(/\.$/, '') + '.', c.next_date ? ' До ' + when(c.next_date) : '') : c.request ? p(c.request) : ''),
    h('div', null, stageTag(c.stage)));
}
const clientList = (rows, empty) => rows.length ? h('div', { class: 'list' }, rows.map(clientLine)) : h('div', { class: 'empty' }, empty);
function jobBox(j, repeat) {
  const live = ['в очереди', 'выполняется'].includes(j.status);
  const act = (w, t, c) => btn(t, async () => { await api('job/command', { id: j.id, what: w }); await watch(); show(true); }, c);
  const fill = h('i');
  fill.style.width = (j.total ? Math.round(100 * j.done / j.total) : 4) + '%';
  return h('div', { class: 'sheet ' + (live ? 'go' : j.error ? 'ask' : '') },
    h('div', { class: 'row' }, h('h3', null, j.title), tag(j.status === 'ждёт лимита' ? 'пауза' : j.status, live ? '' : j.status === 'ошибка' ? 'bad' : j.status === 'готова' ? 'calm' : 'warn'), h('small', null, when(j.created))),
    live && [p(j.step || 'Ждёт своей очереди'), h('div', { class: 'bar' }, fill)],
    j.error && p(j.error), j.result && j.result['итог'] && p(h('b', null, j.result['итог'])),
    repeat && j.result && Object.keys(j.result).length > 0 && h('details', null, h('summary', null, 'Как шёл отбор'), h('dl', { class: 'points' }, Object.entries(j.result).filter(([k]) => k !== 'итог').map(([k, v]) => [h('dt', null, String(v)), h('dd', null, k)]))),
    h('div', { class: 'row tight' }, live && act('pause', 'Пауза'), ['на паузе', 'остановлена', 'ошибка'].includes(j.status) && act('resume', 'Продолжить', 'main'),
      (live || ['на паузе', 'ждёт лимита', 'остановлена', 'ошибка'].includes(j.status)) && act('cancel', 'Отменить', 'danger')));
}
function draftBox(d, again, next) {
  const area = h('textarea', { rows: 12, value: d.body, 'aria-label': 'Текст сообщения' });
  const text = h('div', { class: 'message' }, d.body);
  const edit = h('div', { class: 'hide' }, area, h('p', null), h('div', { class: 'row' }, btn('Сохранить', async () => { const r = await api('draft', { id: d.id, body: area.value }); say(r.issues.length ? 'Сохранено. ' + r.issues[0] : 'Сохранено'); again(); }, 'main')), h('p', null));
  const no = h('div', { class: 'hide' }, p('Что не так? Помощник это запомнит.'), h('div', { class: 'row tight' }, REASONS.map(r => btn(r, async () => { await api('draft', { id: d.id, status: 'отклонён', reason: r }); say('Убрала, причину запомнила'); again(); }))));
  return h('div', { class: 'draft' }, d.status === 'утверждён' && p(tag('нравится')), d.status === 'отклонён' && p(tag('не подошло', 'calm')),
    d.status === 'спорный' && p(tag('перечитай внимательно', 'warn'), ' ', (d.issues || [])[0] || ''), text, edit,
    h('div', { class: 'row tight' }, btn(d.status === 'утверждён' ? 'Отправить' : 'Нравится, отправить', async () => {
      await navigator.clipboard.writeText(d.body).catch(() => {});
      if (d.status !== 'утверждён') await api('draft', { id: d.id, status: 'утверждён' });
      go('otpravka/' + d.id);
    }, 'main'),
      btn('Исправить', () => { edit.classList.toggle('hide'); text.classList.toggle('hide'); }), d.status !== 'отклонён' && btn('Не подходит', () => no.classList.toggle('hide')), next), no);
}
// Показывает по одному варианту, остальные открываются кнопкой
function drafts(list, again) {
  const box = h('div', null);
  let n = 0;
  const draw = () => box.replaceChildren(draftBox(list[n], again, list.length > 1 && btn(`Другой вариант (${n + 1} из ${list.length})`, () => { n = (n + 1) % list.length; draw(); }, 'plain')));
  draw();
  return box;
}
const plural = (n, a, b, c) => n % 10 === 1 && n % 100 !== 11 ? a : n % 10 > 1 && n % 10 < 5 && (n % 100 < 10 || n % 100 > 20) ? b : c;

// ---------- страницы ----------
const PAGES = {
  async ''() {
    const d = await api('home');
    const step = (n, title, text, to) => n > 0 && h('a', { class: 'task', href: '#' + to }, h('b', null, title), h('span', null, text));
    const tasks = [step(d.orders, `${plural(d.orders, 'Есть', 'Есть', 'Есть')} ${d.orders} ${plural(d.orders, 'свежий заказ', 'свежих заказа', 'свежих заказов')}`, 'Люди сами ищут исполнителя. С них лучше начать', 'zakazy'),
      step(d.ready, `Прочитай сообщения для ${d.ready} ${plural(d.ready, 'компании', 'компаний', 'компаний')}`, 'Понравилось, сразу отправь', 'teksty'),
      step(d.tosend, `Отправь сообщения, которые понравились. Осталось ${d.tosend}`, 'Программа покажет, куда написать', 'teksty/утверждён'),
      step(d.mailing, `Отметь, кому ты уже написала. Осталось ${d.mailing}`, 'Это компании из твоих прежних рассылок', 'rassylki')].filter(Boolean);
    const stuck = !d.job && d.last && ['ждёт лимита', 'остановлена', 'ошибка', 'на паузе'].includes(d.last.status);
    return [h('h1', null, 'Сегодня'), d.job && jobBox(d.job), stuck && (d.last.status === 'ждёт лимита' ? p(tag('пауза', 'warn'), ' ', d.last.error + '.') : jobBox(d.last)),
      d.todos.length > 0 && h('div', { class: 'sheet ask' }, d.todos.map(todoLine)),
      tasks.length ? h('div', { class: 'tasks' }, tasks) : p('Всё прочитано. Можно поискать новых клиентов.'),
      d.hot.length > 0 && [h('h2', null, 'С кем идёт разговор'), clientList(d.hot, '')],
      h('p', null), btn('Найти новых клиентов', () => go('poisk'), tasks.length ? '' : 'main')];
  },
  async rassylki() {
    const d = await api('clients?' + new URLSearchParams({ source: 'Список', unmarked: 1, sort: 'name' }));
    const row = c => {
      const line = h('div', { class: 'item' }), name = h('div', null, h('a', { class: 'name', href: '#klient/' + c.id }, c.name), h('div', { class: 'small' }, c.site ? link(c.site, 'сайт') : c.city || c.region));
      const mark = (text, send) => {
        // Пять секунд на случай промаха мимо кнопки
        const wait = setTimeout(guard(async () => { await send(); line.remove(); }), 5000);
        line.replaceChildren(name, h('div', { class: 'row tight' }, tag(text), btn('Вернуть', () => { clearTimeout(wait); draw(); }, 'plain')));
      };
      const draw = () => line.replaceChildren(name, h('div', { class: 'row tight' },
        btn('Написала', () => mark('написала', () => api('client/message', { id: c.id, side: 'я', basis: 'без согласия', body: 'Отправлено сообщение из рассылки, текст не записан', token: 'otmetka-' + c.id }))),
        btn('Не буду писать', () => mark('не буду писать', () => api('client/save', { id: c.id, stage: 'неактуально' })))));
      draw();
      return line;
    };
    return [h('h1', null, 'Кому ты уже написала?'), p('Нажми «Написала», если сообщение отправлено. Тогда программа будет помнить об этой компании. Если ещё не решила, ничего не нажимай.'),
      d.items.length ? h('div', { class: 'list' }, d.items.map(row)) : h('div', { class: 'empty' }, 'Всё отмечено.'), d.total > d.items.length && p(btn(`Показать остальных, их ${d.total - d.items.length}`, () => show()), ' Сначала отметь этих.')];
  },
  async poisk() {
    const d = await api('jobs'), mine = d.profile.industries, places = d.profile.regions;
    const box = h('div', { class: 'sheet' }, h('h3', null, 'Кого искать'), checks('industries', mine, mine), mine.length < d.industries.length && h('details', null, h('summary', null, 'Другие отрасли'), checks('industries', d.industries.filter(i => !mine.includes(i)), [])),
      h('h3', { class: 'next' }, 'Где'), checks('regions', places, places), places.length < d.regions.length && h('details', null, h('summary', null, 'Другие места'), checks('regions', d.regions.filter(i => !places.includes(i)), [])),
      h('div', { class: 'narrow' }, field('count', 'Сколько клиентов найти', Math.min(5, d.left || 1), 'number', { min: 1, max: 30 })), h('p', null, h('small', null, `Пять компаний ищутся около 10 минут. Сегодня можно найти ещё ${d.left}. Если отмечено много отраслей, программа проходит их по очереди, по шесть за поиск.`)),
      btn('Начать поиск', async () => {
        const v = read(box);
        await api('job', { kind: 'search', params: { industries: picked(box, 'industries'), regions: picked(box, 'regions'), count: Number(v.count), texts: true } });
        say('Ищу. Страницу можно закрыть, программа продолжит'); await watch(); show();
      }, 'main'));
    const jobs = d.items.filter(j => j.kind !== 'import'), now = jobs.filter(j => !['готова', 'отменена'].includes(j.status)), past = jobs.filter(j => ['готова', 'отменена'].includes(j.status));
    return [h('h1', null, 'Найти клиентов'), p('Программа посмотрит сайты компаний, выберет тех, кому есть что предложить, и подготовит сообщения.'), now.map(j => jobBox(j)), box,
      past.length > 0 && h('details', null, h('summary', null, 'Прежние поиски'), past.map(j => jobBox(j, true))), p(h('small', null, 'Данные карты © участники OpenStreetMap, лицензия ODbL.'))];
  },
  async zakazy() {
    const [d, jobs] = [await api('clients?category=A&sort=new'), await api('jobs')];
    const j = jobs.items.find(x => x.kind === 'orders');
    return [h('h1', null, 'Свежие заказы'), p('Здесь люди, которые сами ищут исполнителя. Ответить им можно бесплатно.'),
      h('div', { class: 'row' }, btn('Искать сейчас', async () => { await api('job', { kind: 'orders' }); say('Ищу. Обычно это 3–8 минут'); await watch(); show(); }, 'main')), h('p', null),
      j && j.status !== 'готова' && jobBox(j), clientList(d.items, 'Пока ничего подходящего. Платные и закрытые заказы сюда не попадают.')];
  },
  async klienty(arg) {
    const q = { sort: 'score', page: 1, ...(arg ? { stage: decodeURIComponent(arg) } : {}) };
    const out = h('div');
    const load = guard(async () => {
      const d = await api('clients?' + new URLSearchParams(Object.entries(q).filter(([, v]) => v)));
      const pages = Math.ceil(d.total / 40);
      out.replaceChildren(clientList(d.items, 'По этим условиям никого нет.'),
        pages > 1 ? h('div', { class: 'row' }, h('span', null, `Страница ${d.page} из ${pages}`), d.page > 1 && btn('Назад', () => { q.page--; load(); scrollTo(0, 0); }), d.page < pages && btn('Дальше', () => { q.page++; load(); scrollTo(0, 0); })) : '');
    });
    const f = (await api('clients')).filters;
    const sel = (k, t, items) => h('select', { 'aria-label': t, onchange: e => { q[k] = e.target.value; q.page = 1; load(); } }, h('option', { value: '' }, t), items.map(([v, n]) => h('option', { value: v, ...(q[k] === v ? { selected: true } : {}) }, n)));
    let t;
    const add = h('div', { class: 'sheet hide' }, h('h3', null, 'Новая карточка'), h('div', { class: 'cols' }, field('name', 'Название'), field('site', 'Сайт'), field('city', 'Город'), field('industry', 'Отрасль'), field('source_url', 'Ссылка, где нашла')),
      field('request', 'Если человек сам ищет исполнителя, что ему нужно', '', 'area', { rows: 3 }), field('notes', 'Заметка', '', 'area', { rows: 2 }), h('p', null),
      btn('Сохранить', async () => { const r = await api('client/new', read(add)); say(r.new ? 'Карточка создана' : 'Такая компания уже есть, открываю её'); go('klient/' + r.id); }, 'main'));
    const file = h('input', { type: 'file', accept: '.csv', class: 'hide', onchange: guard(async e => { const r = await api('import', { text: await e.target.files[0].text() }); say(`Строк ${r.total}, новых карточек ${r.new}`); load(); }) });
    load();
    return [h('h1', null, 'Клиенты'), h('input', { type: 'search', placeholder: 'Найти по названию или городу', 'aria-label': 'Поиск по базе', oninput: e => { clearTimeout(t); t = setTimeout(() => { q.q = e.target.value; q.page = 1; load(); }, 300); } }),
      h('details', { open: !!arg }, h('summary', null, 'Отобрать или добавить'), h('div', { class: 'filters' }, sel('stage', 'Любое состояние', f.stages.map(s => [s, SHOW[s] || s])), sel('industry', 'Любая отрасль', f.industries.map(s => [s, s])),
        sel('sort', 'Порядок', [['score', 'Сначала лучшие'], ['new', 'Сначала новые'], ['next', 'По дате действия'], ['name', 'По названию']])),
      h('div', { class: 'row' }, btn('Добавить компанию', () => add.classList.toggle('hide')), btn('Загрузить таблицу', () => file.click()), h('a', { class: 'button', href: '/api/export' }, 'Скачать таблицу'), file), h('p', null), add), out];
  },
  async klient(id) {
    const d = await api('client?id=' + Number(id)), c = d.client, again = () => show(true);
    const refused = ['не связываться', 'отказ'].includes(c.stage);
    const NAMES = { need: 'Потребность', fit: 'Подходит моим услугам', proof: 'Подтверждённость', fresh: 'Актуальность', solution: 'Есть что предложить', channel: 'Можно ли писать', trust: 'Достоверность' };
    const edit = h('div', null, h('div', { class: 'cols' },
      field('stage', 'Как дела с клиентом', c.stage, 'select', { items: ['новый', 'проверка', 'анализ', 'перспективный', 'предложение', 'согласование', 'разрешённое обращение', 'ответ', 'заинтересованность', 'консультация', 'коммерческое предложение', 'договор', 'выполнение проекта', 'завершение', 'неактуально', 'отказ', 'отложено', 'не связываться'].map(s => [s, SHOW[s] || s]) }),
      field('next_step', 'Следующее действие', c.next_step), field('next_date', 'Когда', c.next_date, 'date')), field('notes', 'Мои заметки', c.notes, 'area'), h('p', null),
      h('div', { class: 'row' }, btn('Сохранить', async () => { await api('client/save', { id: c.id, ...read(edit) }); say('Сохранено'); again(); }, 'main'),
        !refused && btn('Больше не писать', async () => { await api('client/save', { id: c.id, stage: 'не связываться' }); say('Отмечено. Предложений этой компании больше не будет'); again(); }, 'danger')));
    const token = crypto.randomUUID();
    const mine = h('div', null, p('Отметь, чтобы программа помнила, что ты уже писала.'),
      field('body', 'Что отправила', (d.drafts.find(x => x.status === 'утверждён') || {}).body || '', 'area', { rows: 5 }), field('basis', 'Кто начал разговор', c.basis, 'select', { items: [['', 'Выбери'], ...Object.entries(BASE)] }), h('p', null),
      btn('Записать', async () => { await api('client/message', { id: c.id, side: 'я', token, ...read(mine) }); say('Записано'); again(); }));
    const answer = h('div');
    const theirs = h('div', null, field('body', 'Вставь его сообщение, и я подготовлю ответ', '', 'area', { rows: 5 }), h('p', null), h('div', { class: 'row' },
      btn('Подготовить ответ', async () => {
        const body = read(theirs).body; if (!body.trim()) throw new Error('Вставь сообщение клиента');
        answer.replaceChildren(p('Готовлю два варианта ответа, это до минуты…'));
        try {
          const r = await api('client/reply', { id: c.id, text: body });
          await api('client/message', { id: c.id, side: 'клиент', body, token: token + 'k' });
          answer.replaceChildren(p(h('b', null, 'Что хочет клиент. '), r.intent), r.refusal && h('div', { class: 'row' }, tag('Похоже на отказ', 'bad'), btn('Больше не писать', async () => { await api('client/save', { id: c.id, stage: 'не связываться' }); say('Отмечено'); again(); }, 'danger')), r.warnings.map(w => p(tag(w, 'warn'))), [r.answer, r.second].map(t => [h('div', { class: 'message' }, t), btn('Скопировать', () => copy(t), 'main'), h('p', null)]),
            r.unknowns.length ? [h('b', null, 'Ещё не выяснено'), h('ul', null, r.unknowns.map(u => h('li', null, u)))] : '', r.expert ? p(h('b', null, 'Проверить до ответа. '), r.expert) : '', btn('Обновить карточку', again));
        } catch (e) { answer.replaceChildren(p(e.message)); }
      }, 'main'), btn('Только записать', async () => { await api('client/message', { id: c.id, side: 'клиент', token: token + 'k', ...read(theirs) }); say('Записано'); again(); })), answer);
    const todo = h('div', { class: 'row' }, h('input', { name: 'body', placeholder: 'Новое дело', 'aria-label': 'Новое дело' }), h('input', { name: 'due', type: 'date', 'aria-label': 'Срок' }), btn('Добавить', async () => { await api('todo', { client_id: c.id, ...read(todo) }); again(); }));
    const more = h('details', { class: 'deep' }, h('summary', null, 'Всё, что известно о компании'),
      p(`Найдена ${when(c.found_at)}. Оценка ${c.score} из 100, это только порядок в списке.`), !d.can && p('Сама компания предложений не просила, согласия на рекламу от неё нет.'),
      h('div', { class: 'row' }, c.source_url && link(c.source_url, 'Источник: ' + c.source), c.links.filter(l => l.url !== c.site && l.url !== c.contact_page).map(l => link(l.url, 'Страница: ' + l.title))),
      c.facts.length > 0 && [h('h3', { class: 'next' }, 'Факты с сайта'), h('ul', { class: 'facts' }, c.facts.map(f => h('li', null, f.meaning, f.quote && h('q', null, f.quote), f.url && h('small', null, link(f.url, 'где написано')))))],
      c.observations.length > 0 && [h('h3', { class: 'next' }, 'Что есть и чего не видно на сайте'), h('ul', { class: 'facts' }, c.observations.map(o => h('li', { class: 'seen' }, o.text)))],
      c.hypotheses.length > 0 && [h('h3', { class: 'next' }, 'Предположения, не факты'), h('ul', { class: 'facts' }, c.hypotheses.map(x => h('li', { class: 'guess' }, x)))],
      c.unknowns.filter(Boolean).length > 0 && [h('h3', { class: 'next' }, 'Чего мы не знаем'), h('ul', null, c.unknowns.filter(Boolean).map(x => h('li', null, x)))],
      h('h3', { class: 'next' }, 'Из чего сложилась оценка'), h('dl', { class: 'points' }, Object.entries(c.score_parts).map(([k, v]) => [h('dt', null, `${v.points} из ${v.max}`), h('dd', null, NAMES[k] + '. ' + v.why)])),
      h('h3', { class: 'next' }, 'История'), h('ul', null, d.history.map(x => h('li', null, when(x.at) + '. ' + ({ stage: 'Состояние', basis: 'Основание', notes: 'Заметки', next_step: 'Следующее действие', next_date: 'Дата', category: 'Категория', site: 'Сайт', name: 'Название' }[x.what] || x.what) + (x.old || x.new ? ', ' + (x.old || 'пусто') + ' → ' + (x.new || 'пусто') : '')))),
      btn('Удалить карточку', async () => { if (!confirm(`Удалить «${c.name}» вместе с перепиской и черновиками? Вернуть можно будет только из резервной копии.`)) return; await api('client/delete', { id: c.id }); say('Удалено'); go('klienty'); }, 'danger'));
    const live = d.drafts.filter(x => !['отклонён', 'спорный'].includes(x.status));
    const idea = c.solutions.find(x => x.level === 'оптимальное') || c.solutions[0];
    return [h('div', { class: 'row' }, h('h1', null, c.name), stageTag(c.stage)), p(h('span', { class: 'small' }, [c.industry, c.city || c.region].filter(Boolean).join(', '))),
      h('div', { class: 'row' }, c.site && link(c.site, 'Открыть сайт'), c.contact_page && link(c.contact_page, 'Контакты'), c.category === 'A' && c.source_url && link(c.source_url, 'Открыть заказ')), h('p', null),
      c.request && [h('h2', null, 'Что нужно клиенту'), p(c.request)], idea && [h('h2', null, 'Что предложить'), p(idea.what)],
      d.messages.length > 0 && [h('h2', null, 'Переписка'), d.messages.map(m => h('div', { class: 'talk ' + (m.side === 'я' ? 'me' : '') }, h('small', null, (m.side === 'я' ? 'Я' : 'Клиент') + ', ' + when(m.at) + '\n'), m.body))],
      h('h2', null, 'Сообщение'), refused ? p('Этой компании больше не пишем.') : [live.length ? drafts(live, again) : p('Сообщения пока нет.'),
        c.facts.length > 0 && c.solutions.length > 0 && p(btn('Написать заново', async () => { await api('client/texts', { id: c.id }); say('Пишу. Новый вариант появится здесь через 2–4 минуты'); watch(); }, 'plain')),
        h('details', { class: 'sheet' }, h('summary', null, 'Я написала им по-другому'), mine)],
      h('details', { class: 'sheet', open: d.messages.length > 0 }, h('summary', null, 'Клиент ответил'), theirs),
      h('details', { class: 'sheet', open: !!(c.notes || c.next_step || d.todos.length) }, h('summary', null, 'Заметки и что дальше'), edit, d.todos.map(todoLine), todo), more];
  },
  async teksty(arg) {
    const status = arg ? decodeURIComponent(arg) : 'черновик';
    const d = await api('drafts?status=' + encodeURIComponent(status));
    const groups = new Map();
    d.items.forEach(x => groups.set(x.client_id, [...(groups.get(x.client_id) || []), x]));
    const tab = (k, t) => btn(`${t} ${d.counts[k] || 0}`, () => go('teksty/' + k), k === status ? 'main' : '');
    const rare = [['рассылки', 'Из прежних рассылок'], ['отклонён', 'Не подошли']];
    return [h('h1', null, 'Сообщения'), p('Прочитай. Понравилось, нажми «Нравится, отправить», и программа покажет, куда написать.'),
      h('div', { class: 'row tight' }, tab('черновик', 'Новые'), tab('утверждён', 'Ждут отправки')), h('details', { open: rare.some(r => r[0] === status) }, h('summary', null, 'Остальные'), h('div', { class: 'row tight' }, rare.map(r => tab(...r)))),
      groups.size ? portion([...groups.values()], 5, g => h('div', { class: 'sheet' }, h('h3', null, h('a', { href: '#klient/' + g[0].client_id }, g[0].name)), p(h('small', null, [g[0].industry, g[0].city || g[0].region].filter(Boolean).join(', '))), drafts(g, () => show(true)))) : h('div', { class: 'empty' }, 'Здесь пусто.')];
  },
  async otpravka(id) {
    const d = await api('send?id=' + Number(id)), c = d.client, text = d.draft.body;
    const place = h('div', null, p('Смотрю на сайте, куда им можно написать. Это несколько секунд…'));
    const open = (url, t, main) => h('a', { class: 'button' + (main ? ' main' : ''), href: url, target: '_blank', rel: 'noopener noreferrer', onclick: () => navigator.clipboard.writeText(text).catch(() => {}) }, t);
    const hint = { 'Почта': 'письмо откроется уже с текстом', 'Телеграм': 'если откроется канал или группа, там не пиши, выбери другой способ', 'ВатсАп': 'сообщение откроется уже с текстом', 'ВКонтакте': 'нажми «Сообщение» и вставь текст', 'Макс': 'вставь текст', 'Форма на сайте': 'найди форму и вставь текст' };
    api('ways?id=' + c.id).then(w => {
      const site = [/^https?:/.test(w.contact_page) && open(w.contact_page, 'Страница контактов'), /^https?:/.test(w.site) && open(w.site, 'Сайт компании')].filter(Boolean);
      if (w.order) place.replaceChildren(h('div', { class: 'ways' }, h('div', null, open(w.order, 'Открыть заказ', true), h('small', null, 'ответь там и вставь текст'))));
      else if (w.items.length) place.replaceChildren(h('div', { class: 'ways' }, w.items.map((x, n) => h('div', null, open(ready(x, text, c.name), x.kind + (['Почта', 'Телеграм', 'ВКонтакте'].includes(x.kind) ? ' ' + x.value : ''), !n), h('small', null, x.sure ? 'сообщение откроется уже с текстом' : hint[x.kind])))),
        site.length && h('details', null, h('summary', null, 'Ничего не подошло'), h('div', { class: 'row tight' }, site)));
      else place.replaceChildren(p(w.opened ? 'Почты и мессенджеров на сайте не увидела. Посмотри сама, вдруг там есть чат.' : 'Сайт сейчас не открылся программе. Попробуй открыть сама.'), h('div', { class: 'row tight' }, site));
    }).catch(e => place.replaceChildren(p(e.message)));
    const sent = btn('Отправила', async () => {
      await api('client/message', { id: c.id, side: 'я', basis: c.basis || 'без согласия', body: text, token: 'otpravka-' + d.draft.id });
      say('Записала, что ты им написала'); go('teksty');
    }, 'main');
    return [h('h1', null, c.name), p(h('span', { class: 'small' }, [c.industry, c.city || c.region].filter(Boolean).join(', '))),
      d.sent && p(tag('это сообщение уже отправлено', 'calm')),
      h('h2', null, '1. Открой, куда написать'), p('Текст уже скопирован. Если поле пустое, нажми в нём Ctrl и V.'), place,
      h('h2', null, '2. Отправь и вернись сюда'), h('div', { class: 'row tight' }, !d.sent && sent, btn('Отправлю позже', () => go('teksty'))),
      h('h2', null, 'Текст сообщения'), h('div', { class: 'message' }, text), h('div', { class: 'row tight' }, btn('Скопировать ещё раз', () => copy(text)), h('a', { class: 'button', href: '#klient/' + c.id }, 'Карточка компании'))];
  },
  async perepiska() {
    const d = await api('talks');
    return [h('h1', null, 'Переписка'), p('Записывается вручную в карточке клиента. Почта и мессенджеры к программе не подключены.'),
      d.length ? h('div', { class: 'list' }, d.map(t => h('div', { class: 'item' }, h('div', { class: 'small' }, when(t.at).slice(0, 5)), h('div', null, h('a', { class: 'name', href: '#klient/' + t.id }, t.name), p((t.side === 'я' ? 'Я: ' : 'Клиент: ') + t.body.slice(0, 180))), h('div', null, t.side === 'клиент' ? tag('ждёт ответа', 'warn') : stageTag(t.stage)))))
        : h('div', { class: 'empty' }, 'Пока нет записей. Открой карточку клиента и вставь его ответ, помощник предложит, что написать дальше.')];
  },
  async dela() {
    const d = await api('todos');
    const box = h('div', { class: 'sheet' }, field('body', 'Новое дело', ''), field('due', 'Срок', '', 'date'), h('p', null), btn('Добавить', async () => { await api('todo', read(box)); show(true); }, 'main'));
    const open = d.filter(t => !t.done), done = d.filter(t => t.done);
    return [h('h1', null, 'Дела'), open.length ? h('div', { class: 'sheet' }, open.map(todoLine)) : p('Открытых дел нет.'), box, done.length > 0 && h('details', null, h('summary', null, 'Сделано: ' + done.length), done.map(todoLine))];
  },
  async uslugi() {
    const d = await api('services');
    const formOf = s => {
      const box = h('div', null, h('div', { class: 'cols' }, field('name', 'Название', s.name), field('grp', 'Раздел', s.grp), field('price', 'Цена, которую можно называть', s.price, 'text', { placeholder: 'например, от 20 000 ₽' }), field('term', 'Срок', s.term)),
        field('about', 'Что входит', s.about, 'area', { rows: 2 }), field('limits', 'Ограничения', s.limits, 'area', { rows: 2 }), field('examples', 'Примеры работ', s.examples, 'area', { rows: 2 }),
        h('label', { class: 'row tight' }, h('input', { type: 'checkbox', name: 'approved', checked: !!s.approved }), 'Цена и срок утверждены, их можно называть клиентам'), h('label', { class: 'row tight' }, h('input', { type: 'checkbox', name: 'active', checked: s.active !== 0 }), 'Предлагать эту услугу'), h('p', null),
        btn('Сохранить', async () => { await api('service', { id: s.id, ...read(box) }); say('Сохранено'); show(true); }, 'main'));
      return box;
    };
    return [h('h1', null, 'Мои услуги и цены'), p('Помощник предлагает только услуги отсюда. Цену и срок он назовёт клиенту, только если стоит отметка «утверждены».'),
      d.map(s => h('details', { class: 'sheet' }, h('summary', null, s.name, ' ', s.active ? (s.approved ? tag(s.price || 'утверждена') : tag('цена не утверждена', 'warn')) : tag('не предлагаю', 'calm')), formOf(s))),
      h('details', { class: 'sheet' }, h('summary', null, 'Добавить услугу'), formOf({ active: 1 }))];
  },
  async znaniya() {
    const d = await api('kb');
    const formOf = k => {
      const box = h('div', null, h('div', { class: 'cols' }, field('title', 'Название', k.title), field('topic', 'Раздел', k.topic || 'Стиль', 'select', { items: ['Стиль', 'Продажи', 'Закон', 'Разное'].map(x => [x, x]) })), field('body', 'Текст', k.body, 'area', { rows: 8 }),
        h('label', { class: 'row tight' }, h('input', { type: 'checkbox', name: 'approved', checked: !!k.approved }), 'Помощник этим пользуется'), h('p', null), btn('Сохранить', async () => { await api('kb', { id: k.id, ...read(box) }); say('Сохранено'); show(true); }, 'main'));
      return box;
    };
    return [h('h1', null, 'Правила текстов'), p('Раздел «Стиль» задаёт твою манеру в сообщениях, «Продажи» помогает с ответами клиентам.'), d.map(k => h('details', { class: 'sheet' }, h('summary', null, k.topic + '. ' + k.title, ' ', !k.approved && tag('не используется', 'calm')), formOf(k))), h('details', { class: 'sheet' }, h('summary', null, 'Добавить запись'), formOf({ approved: 1 }))];
  },
  async istochniki() {
    const d = await api('sources');
    return [h('h1', null, 'Источники'), p('Что проверено, что подключено и почему остальное пока нет.'), d.map(s => h('div', { class: 'sheet' }, h('div', { class: 'row' }, h('h3', null, s.name), tag(s.status, s.enabled ? '' : s.status === 'вручную' ? 'warn' : 'calm')),
      [['Доступ', s.access], ['Условия', s.terms], ['Стоимость', s.cost], ['Пределы', s.limits], ['Проверено', when(s.checked)]].filter(x => x[1]).map(([k, v]) => p(h('b', null, k + '. '), v))))];
  },
  async otchet(arg) {
    const days = Number(arg) || 1, d = await api('report?days=' + days);
    const line = (n, t) => [h('dt', null, num(n)), h('dd', null, t)];
    return [h('h1', null, 'Отчёт'), h('div', { class: 'row' }, [[1, 'Сегодня'], [7, 'Неделя'], [30, 'Месяц']].map(([n, t]) => btn(t, () => go('otchet/' + n), n === days ? 'main' : '')), btn('Скопировать текстом', async () => copy(await fetch('/api/report/text?days=' + days).then(r => r.text())))), h('p', null),
      h('div', { class: 'sheet' }, h('dl', { class: 'points' }, line(d.new, 'новых компаний'), line(d.checked, 'проверено'), line(d.direct, 'сами ищут исполнителя'), line(d.good, 'прошли отбор'), line(d.drafts, 'с черновиками'), line(d.sent, 'отправлено по твоим отметкам'), line(d.answers, 'ответили'), line(d.talks, 'консультаций'), line(d.deals, 'договоров'), line(d.usage.calls, 'запросов к модели'), h('dt', null, num(d.usage.money) + ' ₽'), h('dd', null, 'потрачено денег'))),
      h('h2', null, 'На что обратить внимание'), h('ul', null, d.tips.map(t => h('li', null, t))),
      d.found.length > 0 && [h('h2', null, 'Откуда пришли'), table(['Источник', 'Компаний', 'Средняя оценка'], d.found.map(f => [f.source, f.n, f.score]))],
      h('h2', null, 'Где сейчас клиенты'), table(['Состояние', 'Компаний'], d.funnel.map(f => [f.stage, f.n])),
      h('h2', null, 'Отрасли'), table(['Отрасль', 'Компаний', 'Средняя оценка', 'Откликнулись'], d.industries.map(f => [f.industry || 'не указана', f.n, f.score, f.warm])),
      d.reasons.length > 0 && [h('h2', null, 'Почему отклоняешь тексты'), table(['Причина', 'Раз'], d.reasons.map(f => [f.reason, f.n]))], d.edited > 0 && p(`Текстов, которые ты правила: ${d.edited}. Последние правки помощник показывает себе как образец.`),
      d.errors.length > 0 && [h('h2', null, 'Сбои и ограничения'), h('ul', null, d.errors.map(e => h('li', null, when(e.at) + '. ' + e.action + '. ' + e.detail)))]];
  },
  async finansy() {
    const d = await api('finance'), L = d.limits;
    const box = h('div', { class: 'sheet' }, h('h3', null, 'Мои лимиты'), h('div', { class: 'cols' }, field('units_day', 'Доля подписки на поиск в день, в единицах', L.units_day ?? 15, 'number'), field('calls_day', 'Запросов к модели в день', L.calls_day, 'number'), field('tokens_day', 'Объём текста в день', L.tokens_day, 'number'), field('leads_day', 'Новых клиентов в день, не больше 30', L.leads_day, 'number'), field('job_minutes', 'Минут на один поиск', L.job_minutes, 'number')), h('p', null), btn('Сохранить', async () => { await api('settings', { limits: read(box) }); say('Сохранено'); show(true); }, 'main'));
    const part = (t, x) => [t, num(x.calls), num(x.input + x.output), num(x.units), num(x.money) + ' ₽'];
    return [h('h1', null, 'Расходы'), h('div', { class: 'sheet go' }, h('h3', null, `Потрачено денег в этом месяце: ${num(d.month.money)} ₽`), p(`Денежный лимит ${num(L.money_month)} ₽. Платных сервисов не подключено, поэтому программа не может потратить деньги сама.`),
      p(`Сегодня использовано ${d.calls} запросов из ${L.calls_day} и ${num(d.tokens)} единиц текста из ${num(L.tokens_day)}. При исчерпании работа останавливается с сохранением.`)),
      p('Модель работает внутри твоей подписки ChatGPT. Её лимит общий с обычной работой в Codex. Поиск и черновики за день берут не больше своей доли, остальное остаётся тебе. Единица это примерно один процент пятичасового лимита.'),
      h('h2', null, 'Измерено'), table(['Период', 'Запросов', 'Объём текста', 'Единиц подписки', 'Деньги'], [part('Сегодня', d.day), part('Неделя', d.week), part('Месяц', d.month)]),
      d.by.length > 0 && [h('h2', null, 'На что уходит, за 30 дней'), table(['Работа', 'Модель', 'Запросов', 'Объём текста', 'Единиц', 'Секунд на запрос'], d.by.map(b => [b.func, b.model, num(b.calls), num(b.tokens), num(b.units), num(b.seconds)]))],
      h('h2', null, 'Расчётно'), d.one.analysis !== null && d.one.text !== null ? [p(`Разбор одной компании стоит около ${num(d.one.analysis)} единицы подписки, два сообщения с проверкой около ${num(d.one.text)}. Посчитано по ${d.companies} компаниям и ${d.texts} подготовленным клиентам.`),
        table(['Клиентов в рабочий день', 'Единиц в месяц', 'Объём текста в месяц', 'Если перейти на платный доступ'], d.forecast.map(f => [f.per_day, num(f.units), num(f.tokens), 'около ' + num(f.usd) + ' $'])), p(h('small', null, 'Прогноз на 22 рабочих дня. Последний столбец только для сравнения, подключать платный доступ не предлагаю. Цены OpenAI на 14.12.2026.'))] : p('Для расчёта нужно хотя бы 3 разобранные компании и 3 подготовленных клиента.'), box];
  },
  async raspisanie() {
    const d = await api('settings');
    return [h('h1', null, 'Расписание'), p('Поиск запускается сам, пока включён компьютер и работает эта программа. Если компьютер был выключен, пропущенный запуск сработает в течение трёх часов после назначенного времени.'),
      d.schedule.map(s => {
        const box = h('div', { class: 'sheet' }, h('h3', null, s.title), p(tag(s.enabled ? 'включено' : 'выключено', s.enabled ? '' : 'calm')), checks('industries', d.industries, s.params.industries), h('p', null), checks('regions', d.regions, s.params.regions),
          h('div', { class: 'cols' }, field('time', 'Время', String(s.hour).padStart(2, '0') + ':' + String(s.minute).padStart(2, '0'), 'time'), field('count', 'Сколько клиентов', s.params.count, 'number', { min: 1, max: 30 }), field('days', 'Дни', s.days, 'select', { items: [['12345', 'По будням'], ['1234567', 'Каждый день'], ['135', 'Понедельник, среда, пятница']] })),
          h('label', { class: 'row tight' }, h('input', { type: 'checkbox', name: 'enabled', checked: !!s.enabled }), 'Запускать по расписанию'), h('p', null),
          btn('Сохранить', async () => { const v = read(box); await api('schedule', { id: s.id, time: v.time, days: v.days, enabled: v.enabled, params: { industries: picked(box, 'industries'), regions: picked(box, 'regions'), count: Number(v.count) } }); say('Сохранено'); show(true); }, 'main'));
        return box;
      }), p('Ночной помощник «Поиск клиентов Елены» работает отдельно, в 03:00 и 17:00. Его новые находки можно забрать кнопкой.'), btn('Забрать находки ночного помощника', async () => { await api('job', { kind: 'import' }); say('Забираю'); watch(); })];
  },
  async zhurnal() {
    const d = await api('journal');
    return [h('h1', null, 'Журнал действий'), table(['Когда', 'Кто', 'Что', 'Подробности'], d.map(x => [when(x.at), x.who, x.action, x.detail]))];
  },
  async nastroyki() {
    const d = await api('settings');
    const prof = h('div', { class: 'sheet' }, h('h3', null, 'Обо мне и моём деле'), field('about', 'Чем занимаюсь', d.profile.about, 'area', { rows: 2 }), field('audience', 'Кого ищу', d.profile.audience, 'area', { rows: 3 }), field('principles', 'Мои принципы', d.profile.principles, 'area', { rows: 2 }), h('p', null), h('b', null, 'Отрасли по умолчанию'), checks('industries', d.industries, d.profile.industries), h('p', null), h('b', null, 'Где искать по умолчанию'), checks('regions', d.regions, d.profile.regions), h('p', null),
      btn('Сохранить', async () => { await api('settings', { profile: { ...read(prof), industries: picked(prof, 'industries'), regions: picked(prof, 'regions') } }); say('Сохранено'); }, 'main'));
    const mode = h('div', { class: 'sheet' }, h('h3', null, 'Самостоятельность помощника'), field('mode', 'Режим', d.mode, 'select', { items: [[1, 'Только ищет и разбирает'], [2, 'Ищет, разбирает и готовит сообщения']] }), p(h('small', null, 'Отправки в программе нет совсем. Режимы с отправкой появятся только после отдельного решения и проверки закона.')), btn('Сохранить', async () => { await api('settings', read(mode)); say('Сохранено'); }, 'main'));
    const W = { need: 'Прямая потребность', fit: 'Подходит моим услугам', proof: 'Подтверждённость', fresh: 'Актуальность', solution: 'Есть что предложить', channel: 'Можно ли писать', trust: 'Достоверность' };
    const weights = h('div', { class: 'sheet' }, h('h3', null, 'За что начислять баллы. В сумме 100'), h('div', { class: 'cols' }, Object.entries(W).map(([k, t]) => field(k, t, d.weights[k], 'number', { min: 0, max: 100 }))), h('p', null), btn('Сохранить', async () => { await api('settings', { weights: read(weights) }); say('Сохранено. Новые баллы получат новые и изменённые карточки'); }, 'main'));
    const quality = h('div', { class: 'sheet' }, h('h3', null, 'Проверка сообщений'), field('threshold', 'Порог качества из 100', d.quality.threshold, 'number', { min: 50, max: 100 }), field('rewrites', 'Сколько раз дорабатывать самому, не больше 2', d.quality.rewrites, 'number', { min: 0, max: 2 }), h('p', null), btn('Сохранить', async () => { await api('settings', { quality: read(quality) }); say('Сохранено'); }, 'main'));
    const pass = h('div', { class: 'sheet' }, h('h3', null, 'Сменить пароль'), field('old', 'Старый', '', 'password'), field('new', 'Новый, от 8 знаков', '', 'password'), h('p', null), btn('Сменить', async () => { await api('password', read(pass)); say('Пароль изменён, войди заново'); start(); }));
    return [h('h1', null, 'Настройки'), p(btn('Остановить всё', emergency, 'danger')), prof, mode, quality, weights, h('div', { class: 'sheet' }, h('h3', null, 'Безопасность и копии'), p('Страница открывается только на этом компьютере. Данные лежат в отдельной папке, вне OneDrive и GitHub:'), h('div', { class: 'message' }, d.data),
      p('Копия базы делается каждый день сама, хранятся 14 последних.'), btn('Сделать копию сейчас', async () => { const r = await api('backup', {}); say('Готово: ' + r.name); show(true); }), h('details', null, h('summary', null, 'Последние копии'), h('ul', null, d.backups.map(b => h('li', null, b))))), pass];
  }
};
function todoLine(t) {
  return h('label', { class: 'row tight' }, h('input', { type: 'checkbox', checked: !!t.done, onchange: guard(async e => { await api('todo', { id: t.id, done: e.target.checked }); say(e.target.checked ? 'Сделано' : 'Вернула в список'); }) }), h('span', null, t.body, t.client && !t.body.startsWith(t.client) ? ` (${t.client})` : ''), t.due && tag('до ' + when(t.due), t.done ? 'calm' : 'warn'), t.client_id && h('a', { href: '#klient/' + t.client_id }, 'открыть'));
}
function table(head, rows) {
  return rows.length ? h('div', { class: 'wide' }, h('table', null, h('thead', null, h('tr', null, head.map(x => h('th', null, x)))), h('tbody', null, rows.map(r => h('tr', null, r.map(x => h('td', { class: typeof x === 'number' ? 'n' : '' }, x === null || x === undefined ? '' : String(x)))))))) : p('Пока нет данных.');
}
start();

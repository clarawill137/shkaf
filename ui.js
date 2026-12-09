// ✦ Шкаф — интерфейс: коллекция на весь экран, как «Образы» Гардероба. Сверху — люди и «＋ Хэды»; ниже — только что
// принесённое (разбирается в фоне), подборки карточками в две колонки, все хэды по разделам, споры с каноном, холодильник.

import * as C from './core.js';
import * as S from './store.js';
import * as AI from './ai.js';
import { str, txt, arr, num, esc, norm, short, plural } from './kit.js';

const ctx = () => SillyTavern.getContext();
let A = null;
export function setApi(a) { A = a; }
export const api = () => A;

const MODULE = 'shkaf';
export function cfg() {
    const ext = ctx().extensionSettings;
    if (!ext[MODULE] || typeof ext[MODULE] !== 'object') ext[MODULE] = {};
    return C.cfgFix(ext[MODULE]);
}
export const saveCfg = () => { try { ctx().saveSettingsDebounced(); } catch { /* */ } };

const ui = { view: 'sets', who: '', sec: '', all: false, expand: new Set(), prep: null, busy: new Set(), eras: { list: [], cur: '' } };

// ───────────── люди ─────────────

export const canon = (n) => { try { return A?.canonName?.(n) || str(n); } catch { return str(n); } };
export const same = (a, b) => { try { return A?.sameName ? A.sameName(a, b) : norm(a) === norm(b); } catch { return norm(a) === norm(b); } };
export const userName = () => canon(ctx().name1 || '');
export function cast() {
    const out = [];
    const add = (n) => { n = canon(n); if (n && !out.some(x => same(x, n))) out.push(n); };
    add(ctx().name1);
    try { (A?.groupMembers?.() || []).forEach(add); } catch { /* */ }
    try { const c = ctx(); if (!c.groupId && c.characters?.[c.characterId]?.name) add(c.characters[c.characterId].name); } catch { /* */ }
    return out;
}
function avatar(n, cls = '') {
    let src = '';
    try { src = A?.avatarUrl?.(n, true) || ''; } catch { /* */ }
    return src ? `<img class="sk-ava ${cls}" src="${esc(src)}" alt="">` : `<span class="sk-ava sk-ava-t ${cls}">${esc(short(n).slice(0, 1) || '✦')}</span>`;
}
export function toast(kind, html, title = '👔 Шкаф', o = {}) {
    try { if (document.getElementById('sk-dialog')?.open) { inner(kind, html); return; } } catch { /* */ }
    try { if (A?.toast) return A.toast(kind, html, title, o); } catch { /* */ }
    try { window.toastr?.[kind]?.(html, title, { escapeHtml: false, ...o }); } catch { /* */ }
}
function inner(kind, html) {
    const app = document.getElementById('sk-app');
    if (!app) return;
    let box = app.querySelector('.sk-toasts');
    if (!box) { box = document.createElement('div'); box.className = 'sk-toasts'; app.append(box); }
    const t = document.createElement('div');
    t.className = `sk-toast ${kind}`;
    t.innerHTML = html;
    box.append(t);
    while (box.children.length > 3) box.firstElementChild.remove();
    setTimeout(() => t.classList.add('out'), 3600);
    setTimeout(() => t.remove(), 4100);
}

// ───────────── панель ─────────────

function host() {
    let dlg = document.getElementById('sk-dialog');
    if (dlg) return dlg;
    dlg = document.createElement('dialog');
    dlg.id = 'sk-dialog';
    dlg.innerHTML = '<div id="sk-app"><div class="sk-head"></div><div class="sk-body"></div><div class="sk-sheet-host"></div></div>';
    document.body.append(dlg);
    dlg.addEventListener('cancel', (e) => { e.preventDefault(); if (!closeSheet()) close(); });
    return dlg;
}
export const isOpen = () => !!document.getElementById('sk-dialog')?.open;

export async function open(view = '', who = '') {
    if (!A) { toast('warning', 'Шкаф живёт рядом с Life, а Life не найден (нужен мост LifeBridge)'); return; }
    if (!A.hasChat?.()) { toast('info', 'Сначала открой чат'); return; }
    await S.load(cfg().file);
    ui.eras = await AI.eras();
    if (view) ui.view = view;
    if (who !== undefined && who !== '') ui.who = canon(who);
    const dlg = host();
    render();
    if (!dlg.open) { if (typeof dlg.showModal === 'function') dlg.showModal(); else dlg.setAttribute('open', ''); }
    const app = dlg.querySelector('#sk-app');
    app.classList.remove('on');
    requestAnimationFrame(() => requestAnimationFrame(() => app.classList.add('on')));
}
export function close() {
    const dlg = document.getElementById('sk-dialog');
    if (!dlg) return;
    closeSheet();
    prepStop();
    dlg.querySelector('#sk-app')?.classList.remove('on');
    setTimeout(() => { if (dlg.open) dlg.close(); }, 180);
}
let rt = 0;
export function renderSoon() { clearTimeout(rt); rt = setTimeout(() => { if (isOpen()) { render(); repaintSheet(); } }, 90); }

const eraLabel = (id) => ui.eras.list.find(e => e.id === id)?.label || id;

function lifeHc() {
    try { return arr(A?.chatMeta?.()?.pair?.hc).filter(h => h && str(h.t)); } catch { return []; }
}

function shownItems() {
    const d = S.get();
    const era = ui.all ? '' : ui.eras.cur;
    return C.visible(d, { era, who: ui.who, all: ui.all });
}

export function render() {
    const app = document.querySelector('#sk-app');
    if (!app) return;
    const d = S.get();
    const people = cast();
    const items = shownItems();
    const hidden = ui.all || !ui.eras.cur ? 0 : C.visible(d, { who: ui.who, all: true }).length - items.length;
    const conflicts = items.filter(i => i.conflict).length;
    const fridge = lifeHc().filter(h => !d.items.some(i => i.life === h.id)).length;
    const counts = Object.fromEntries(C.SECS.map(([id]) => [id, items.filter(i => i.sec === id).length]));
    app.querySelector('.sk-head').innerHTML = `
        <div class="sk-top"><button class="sk-x" data-sk="close" aria-label="Назад">←</button><b>Шкаф хэдов</b><span class="sk-sp"></span><button class="sk-x" data-sk="cfg" aria-label="Настройки">⚙</button><button class="sk-x" data-sk="close" aria-label="Закрыть">✕</button></div>
        <div class="sk-people"><button class="sk-person${!ui.who ? ' on' : ''}" data-sk="who" data-v=""><span class="sk-ava sk-ava-t">✦</span><span>все</span></button>${people.map(n => `<button class="sk-person${same(n, ui.who) ? ' on' : ''}" data-sk="who" data-v="${esc(n)}">${avatar(n)}<span>${esc(short(n))}</span></button>`).join('')}</div>
        <div class="sk-bar"><button class="sk-btn primary" data-sk="import">＋ Хэды</button>
            ${[['sets', 'Подборки'], ['all', `Все · ${items.length}`], ['conf', `⚠ ${conflicts}`], ['fridge', `🧲 ${fridge}`]].filter(([id]) => id !== 'conf' || conflicts).filter(([id]) => id !== 'fridge' || fridge || ui.view === 'fridge').map(([id, l]) => `<button class="sk-chip${ui.view === id ? ' on' : ''}" data-sk="view" data-v="${id}">${l}</button>`).join('')}</div>
        ${ui.eras.cur || ui.all ? `<div class="sk-era">🕰 ${ui.all ? 'все эпохи' : esc(eraLabel(ui.eras.cur))}${hidden > 0 ? ` · ещё ${hidden} — в других эпохах` : ''} <button data-sk="all-eras">${ui.all ? 'только эта' : 'все эпохи'}</button></div>` : ''}
        ${ui.view === 'all' ? `<div class="sk-secs"><button class="sk-chip sm${!ui.sec ? ' on' : ''}" data-sk="sec" data-v="">все</button>${C.SECS.filter(([id, , , core]) => core || counts[id]).map(([id, , ic]) => `<button class="sk-chip sm${ui.sec === id ? ' on' : ''}" data-sk="sec" data-v="${id}">${ic} ${esc(C.secName(id, userName()))} <i>${counts[id]}</i></button>`).join('')}</div>` : ''}`;
    const body = app.querySelector('.sk-body');
    const y = body.scrollTop;
    try {
        body.innerHTML = ui.view === 'all' ? viewAll(items) : ui.view === 'conf' ? viewAll(items.filter(i => i.conflict), true) : ui.view === 'fridge' ? viewFridge() : viewSets();
    } catch (e) { console.warn('[Шкаф] вид', e); body.innerHTML = `<div class="sk-empty">Сломалось: ${esc(e?.message || e)}</div>`; }
    body.scrollTop = y;
}

// 0.1.1: в сетке — превью 360 (s.thumb), без размытого слоя под ним: полноразмерные скрины с blur() роняли вкладку
// на айфоне. Целиком скрин — только в листе подборки, один.
function setCover(s, big = false) {
    const img = s.img || s.src.img;
    if (!img) return `<div class="sk-cover sk-cover-t"><span>${esc(str(s.src.text || s.name, 140))}</span></div>`;
    return `<div class="sk-cover${big ? ' big' : ''}"><img src="${esc(big ? img : (s.thumb || img))}" alt="" loading="lazy" decoding="async"></div>`;
}

function viewSets() {
    const d = S.get();
    const pend = d.sets.filter(s => s.pending || s.err);
    const era = ui.all ? '' : ui.eras.cur;
    const sets = d.sets.filter(s => !s.pending && !s.err).filter(s => !ui.who || s.who.some(w => same(w, ui.who)) || s.items.some(id => C.hasWho(d.items.find(i => i.id === id) || { who: [] }, ui.who)))
        .filter(s => !era || !s.items.length || s.items.some(id => { const it = d.items.find(i => i.id === id); return it && C.eraOk(it, era); }))
        .sort((a, b) => b.at - a.at);
    const card = (s) => {
        const w = C.setWorn(d, s);
        return `<div class="sk-card${w.on ? ' worn' : ''}">
            <button class="sk-card-img" data-sk="set-open" data-id="${s.id}">${setCover(s)}${w.on ? `<span class="sk-badge">надето ${w.on}/${w.all}</span>` : ''}</button>
            <div class="sk-card-b"><b>${esc(s.name)}</b><small>${s.who.map(w => esc(short(w))).join(', ') || 'общая'} · ${w.all} ${plural(w.all, 'хэд', 'хэда', 'хэдов')} · ${esc(C.secName(s.sec, userName()))}</small>
            <div class="sk-row">${w.on < w.all ? `<button class="sk-btn sm primary" data-sk="set-wear" data-id="${s.id}">Надеть</button>` : ''}${w.on ? `<button class="sk-btn sm" data-sk="set-off" data-id="${s.id}">Снять</button>` : ''}</div></div>
        </div>`;
    };
    const pcard = (s) => `<div class="sk-card pend${s.err ? ' err' : ''}">
        <div class="sk-card-img">${setCover(s)}<span class="sk-badge">${s.err ? '⚠ не разобралось' : '⏳ разбираю…'}</span></div>
        <div class="sk-card-b"><b>${s.err ? esc(s.err) : 'Читаю, режу, переписываю'}</b><small>${s.src.type === 'img' ? 'скрин' : 'текст'}${s.src.who ? ` · про ${esc(short(s.src.who))}` : ''}</small>
        <div class="sk-row">${s.err ? `<button class="sk-btn sm primary" data-sk="retry" data-id="${s.id}">Повторить</button>` : ''}<button class="sk-btn sm" data-sk="set-drop" data-id="${s.id}">Убрать</button></div></div>
    </div>`;
    return `${pend.length ? `<div class="sk-label">✦ Только что принесено</div><div class="sk-grid">${pend.map(pcard).join('')}</div>` : ''}
        ${sets.length ? `<div class="sk-label">Подборки</div><div class="sk-grid">${sets.map(card).join('')}</div>` : (!pend.length ? `<div class="sk-empty">Шкаф пуст. «＋ Хэды» — кинь скрины (сколько угодно) или текст: модель прочитает, разрежет на хэды, перепишет «ты» в {{user}} и разложит по разделам.<br><br>Надетое — жёсткие правила персонажа: уходят модели целиком.</div>` : '')}`;
}

function itemRow(it, showSet = true) {
    const d = S.get();
    const set = showSet && it.setId ? d.sets.find(s => s.id === it.setId) : null;
    const long = it.t.length > 320 && !ui.expand.has(it.id);
    return `<div class="sk-item${it.worn ? ' worn' : ''}${it.conflict ? ' conf' : ''}">
        <button class="sk-wear" data-sk="wear" data-id="${it.id}" title="${it.worn ? 'снять' : 'надеть'}">${it.worn ? '✓' : '＋'}</button>
        <div class="sk-item-b" data-sk="item-open" data-id="${it.id}">
            ${it.img ? `<img class="sk-pol" src="${esc(it.img)}" alt="" loading="lazy">` : ''}
            <p class="${long ? 'clamp' : ''}">${esc(it.t.replace(/\{\{user\}\}/g, short(userName()) || '{{user}}'))}</p>
            ${long ? `<button class="sk-more" data-sk="expand" data-id="${it.id}">ещё</button>` : ''}
            <div class="sk-tags">${it.who.map(w => `<span>${esc(short(w))}</span>`).join('')}${it.conflict ? `<span class="c">⚠ ${esc(str(it.conflict.why, 60))}</span>` : ''}${it.nsfw ? '<span>🌶</span>' : ''}${it.core ? '<span>📜 в ядре</span>' : ''}${it.eras.length ? `<span>🕰 ${it.eras.map(eraLabel).map(esc).join(', ')}</span>` : ''}${it.used ? `<span>🎯 ${it.used}</span>` : it.worn ? '<span class="dim">ещё не всплывал</span>' : ''}${set ? `<span class="dim">${esc(set.name)}</span>` : ''}</div>
        </div>
    </div>`;
}

function viewAll(items, conf = false) {
    const list = ui.sec && !conf ? items.filter(i => i.sec === ui.sec) : items;
    if (!list.length) return `<div class="sk-empty">${conf ? 'Споров с каноном нет.' : 'Тут пусто.'}</div>`;
    const groups = C.SECS.map(([id, , ic]) => [id, ic, list.filter(i => i.sec === id)]).filter(([, , l]) => l.length);
    return `${conf ? '<div class="sk-hint">Эти хэды спорят с каноном — не надеты. Открой: «взять подогнанное» или «оставить как есть».</div>' : ''}
        ${groups.map(([id, ic, l]) => `<div class="sk-label">${ic} ${esc(C.secName(id, userName()))} <i>${l.filter(i => i.worn).length}/${l.length}</i></div>${l.sort((a, b) => Number(b.worn) - Number(a.worn) || b.at - a.at).map(i => itemRow(i)).join('')}`).join('')}`;
}

function viewFridge() {
    const d = S.get();
    const list = lifeHc();
    if (!list.length) return '<div class="sk-empty">На холодильнике Дома и в «Хедканонах» Life этого чата пусто.</div>';
    return `<div class="sk-hint">Хэды этого чата из Life и с холодильника Дома. Модели их шлёт Шкаф (как правила). «В шкаф» — копия на все чаты и эпохи.</div>
        <div class="sk-row"><button class="sk-btn primary" data-sk="fridge-all">Всё в шкаф</button></div>
        ${list.map(h => { const inS = d.items.find(i => i.life === h.id); return `<div class="sk-item${h.off ? '' : ' worn'}"><span class="sk-wear">${h.src === 'dom' ? '🧲' : '💞'}</span><div class="sk-item-b">${h.img ? `<img class="sk-pol" src="${esc(h.img)}" alt="">` : ''}<p>${esc(h.t)}</p><div class="sk-tags">${arr(h.who).map(w => `<span>${esc(short(w))}</span>`).join('')}${h.off ? '<span class="dim">придержан</span>' : ''}</div></div>${inS ? '<span class="sk-hint">в шкафу</span>' : `<button class="sk-btn sm" data-sk="fridge-take" data-id="${esc(h.id)}">В шкаф</button>`}</div>`; }).join('')}`;
}

// ───────────── листы ─────────────

function sheetHost() { return document.querySelector('#sk-app .sk-sheet-host'); }
export function openSheet(title, html) {
    const h = sheetHost();
    if (!h) return null;
    h.innerHTML = `<div class="sk-sheet-back" data-sk="sheet-close"></div><div class="sk-sheet"><div class="sk-sheet-h"><b>${title}</b><button class="sk-x" data-sk="sheet-close">✕</button></div><div class="sk-sheet-b">${html}</div></div>`;
    h.classList.add('on');
    requestAnimationFrame(() => h.classList.add('in'));
    return h.querySelector('.sk-sheet-b');
}
export function closeSheet() {
    const h = sheetHost();
    if (!h?.classList.contains('on')) return false;
    if (ui.sheet?.kind === 'import') prepStop();
    h.classList.remove('in');
    setTimeout(() => { h.classList.remove('on'); h.innerHTML = ''; }, 200);
    ui.sheet = null;
    return true;
}
function repaintSheet() {
    const s = ui.sheet;
    if (!s) return;
    if (s.kind === 'item') itemSheet(s.id, true);
    else if (s.kind === 'set') setSheet(s.id, true);
}
function sheetBody(html, title, again) {
    if (again) { const b = document.querySelector('#sk-app .sk-sheet-b'); if (b) { const y = b.scrollTop; b.innerHTML = html; b.scrollTop = y; return; } }
    openSheet(title, html);
}

function importSheet() {
    prepStop();
    const people = cast();
    ui.sheet = { kind: 'import', who: ui.who || '' };
    openSheet('＋ Хэды', `
        <label class="sk-file"><input type="file" accept="image/*" multiple data-sk-file="1"><span>📷 Скрины — сколько угодно</span></label>
        <div class="sk-previews" data-sk-prev><div class="sk-prev-imgs"></div><span class="sk-prev-n"></span></div>
        <textarea class="sk-in" rows="6" data-sk-new="text" placeholder="…или вставь текст хэдов (можно и то и другое)"></textarea>
        <div class="sk-l">Про кого</div>
        <div class="sk-row wrap"><button class="sk-chip on" data-sk="imp-who" data-v="">✦ сама поймёт</button>${people.map(n => `<button class="sk-chip" data-sk="imp-who" data-v="${esc(n)}">${esc(short(n))}</button>`).join('')}</div>
        <label class="sk-check"><input type="checkbox" data-sk-new="draw" ${cfg().autoDraw ? 'checked' : ''}> 🖼 нарисовать полароиды к новым хэдам</label>
        <div class="sk-hint">Как в Гардеробе: подборка встанет сразу, модель за кадром прочитает, разрежет на отдельные хэды, перепишет «ты» в {{user}}, разложит по разделам и эпохам, сверит с каноном; такие же хэды, что уже есть, не задублирует. ${cfg().autoWear ? 'Разобранное без споров — сразу надето.' : ''}</div>
        <button class="sk-btn primary wide" data-sk="imp-go">Принести</button>`);
}

function itemSheet(id, again = false) {
    const d = S.get();
    const it = d.items.find(x => x.id === id);
    if (!it) return;
    ui.sheet = { kind: 'item', id };
    const people = cast();
    const set = it.setId ? d.sets.find(s => s.id === it.setId) : null;
    const html = `
        ${it.img ? `<img class="sk-pol big" src="${esc(it.img)}" alt="">` : ''}
        <textarea class="sk-in" rows="${Math.min(14, Math.max(4, Math.ceil(it.t.length / 42)))}" data-sk-it="t">${esc(it.t)}</textarea>
        <div class="sk-hint">{{user}} — это ${esc(userName() || 'она')} (в чате эпохи — её облик). Длина любая.</div>
        <label class="sk-check"><input type="checkbox" data-sk-it="worn" ${it.worn ? 'checked' : ''}> ✓ надето — жёсткое правило персонажа</label>
        ${it.conflict ? `<div class="sk-conf"><b>⚠ Спорит с каноном:</b> ${esc(it.conflict.why)}${it.conflict.fix ? `<div class="sk-fix">Подогнанное: ${esc(it.conflict.fix.replace(/\{\{user\}\}/g, short(userName()) || '{{user}}'))}</div>` : ''}
            <div class="sk-row">${it.conflict.fix ? '<button class="sk-btn sm primary" data-sk="conf-fix">Взять подогнанное</button>' : ''}<button class="sk-btn sm" data-sk="conf-keep">Оставить как есть</button></div></div>` : ''}
        <div class="sk-l">Про кого</div>
        <div class="sk-row wrap">${people.map(n => `<button class="sk-chip${C.hasWho(it, n) ? ' on' : ''}" data-sk="it-who" data-v="${esc(n)}">${esc(short(n))}</button>`).join('')}</div>
        <div class="sk-l">Раздел</div>
        <div class="sk-row wrap">${C.SECS.map(([sid, , ic]) => `<button class="sk-chip sm${it.sec === sid ? ' on' : ''}" data-sk="it-sec" data-v="${sid}">${ic} ${esc(C.secName(sid, userName()))}</button>`).join('')}</div>
        ${ui.eras.list.length ? `<div class="sk-l">Эпохи <small>ничего не выбрано — во всех</small></div><div class="sk-row wrap">${ui.eras.list.map(e => `<button class="sk-chip sm${it.eras.includes(e.id) ? ' on' : ''}" data-sk="it-era" data-v="${esc(e.id)}">${esc(e.label)}</button>`).join('')}</div>` : ''}
        ${it.orig ? `<details class="sk-more2"><summary>Оригинал</summary><p>${esc(it.orig)}</p></details>` : ''}
        <div class="sk-hint">${set ? `Из подборки «${esc(set.name)}». ` : ''}${it.used ? `Всплывал в постах ${it.used} раз${it.lastUsed != null ? `, последний — #${it.lastUsed}` : ''}.` : it.worn ? 'Пока ни разу не всплывал.' : ''}</div>
        <div class="sk-actions">
            <button class="sk-btn" data-sk="it-core" ${it.core ? 'disabled' : ''}>${it.core ? '📜 уже в ядре' : '📜 В ядро Life'}</button>
            <button class="sk-btn" data-sk="it-draw">${ui.busy.has(`d:${it.id}`) ? '⏳ рисую…' : it.img ? '🖼 Перерисовать' : '🖼 Полароид'}</button>
            ${globalThis.Buduar ? '<button class="sk-btn" data-sk="it-bd">🌹 В Будуар</button>' : ''}
            <button class="sk-btn danger" data-sk="it-del">Удалить</button>
        </div>`;
    sheetBody(html, '👔 Хэд', again);
}

function setSheet(id, again = false) {
    const d = S.get();
    const s = d.sets.find(x => x.id === id);
    if (!s) return;
    ui.sheet = { kind: 'set', id };
    const people = cast();
    const items = s.items.map(i => d.items.find(x => x.id === i)).filter(Boolean);
    const w = C.setWorn(d, s);
    const html = `
        <div class="sk-setcover">${setCover(s, true)}</div>
        <input class="sk-in big" data-sk-set="name" value="${esc(s.name)}">
        <div class="sk-row wrap">${people.map(n => `<button class="sk-chip sm${s.who.some(x => same(x, n)) ? ' on' : ''}" data-sk="set-who" data-v="${esc(n)}">${esc(short(n))}</button>`).join('')}</div>
        <div class="sk-row wrap">${C.SECS.map(([sid, , ic]) => `<button class="sk-chip sm${s.sec === sid ? ' on' : ''}" data-sk="set-sec" data-v="${sid}">${ic} ${esc(C.secName(sid, userName()))}</button>`).join('')}</div>
        <div class="sk-row"><button class="sk-btn primary" data-sk="set-wear" data-id="${s.id}" ${w.on === w.all ? 'disabled' : ''}>Надеть всё</button><button class="sk-btn" data-sk="set-off" data-id="${s.id}" ${!w.on ? 'disabled' : ''}>Снять всё</button><button class="sk-btn" data-sk="set-draw" data-id="${s.id}">${ui.busy.has(`s:${s.id}`) ? '⏳' : '🖼 Обложка'}</button></div>
        <div class="sk-l">Хэды — ${items.length} · надето ${w.on}</div>
        ${items.map(i => itemRow(i, false)).join('') || '<div class="sk-hint">Пусто.</div>'}
        ${s.src.text ? `<details class="sk-more2"><summary>Что было принесено</summary><p>${esc(s.src.text)}</p></details>` : ''}
        <div class="sk-actions"><button class="sk-btn danger" data-sk="set-del" data-id="${s.id}">Удалить подборку</button><button class="sk-btn danger ghost" data-sk="set-del-all" data-id="${s.id}">…вместе с хэдами</button></div>`;
    sheetBody(html, '🧥 Подборка', again);
}

function cfgSheet() {
    const s = cfg();
    const profs = AI.profiles();
    const opt = (v, cur, t) => `<option value="${esc(v)}"${cur === v ? ' selected' : ''}>${esc(t)}</option>`;
    const tog = (k, l, sub = '') => `<label class="sk-check"><input type="checkbox" data-sk-cfg="${k}" ${s[k] ? 'checked' : ''}> ${l}${sub ? ` <small>${sub}</small>` : ''}</label>`;
    ui.sheet = { kind: 'cfg' };
    openSheet('⚙ Шкаф', `
        <div class="sk-l">Глаза — кто читает скрины</div>
        <select class="sk-in" data-sk-cfg="eye">${opt('', s.eye, '— модель Летописца Life —')}${profs.map(p => opt(p.name, s.eye, p.name)).join('')}</select>
        <input class="sk-in" data-sk-cfg="eyeName" value="${esc(s.eyeName)}" placeholder="модель внутри профиля, необязательно">
        <div class="sk-hint">Нужна модель, которая видит картинки (Gemini, Claude, GPT-4o, Grok). Летописец на Gemini — подходит.</div>
        ${tog('autoWear', 'Надевать разобранное сразу', 'кроме споров с каноном и 18+')}
        ${tog('autoDraw', 'Полароид к каждому новому хэду')}
        ${tog('used', '🎯 Отмечать, какие хэды всплывают в постах')}
        ${tog('toOoc', 'OOC-радар Life знает надетое', '«⚠ не он», если пост спорит с хэдом')}
        <div class="sk-hint">Хэды лежат файлом на сервере <code>user/files/${esc(s.file)}</code>, копия — в этом браузере. Шкаф ${esc(C.VERSION)}.</div>`);
}

// ───────────── разбор в фоне (очередь) ─────────────

let running = false;
export async function runQueue() {
    if (running || !A || !S.isReady()) return;
    running = true;
    try {
        for (;;) {
            const d = S.get();
            const s = d.sets.find(x => x.pending && !x.err);
            if (!s) break;
            // попытка пишется до разбора: если вкладка упадёт на этом скрине, после перезагрузки он не уронит её снова
            s.tries = (s.tries || 0) + 1;
            if (s.tries > 3) {
                s.err = 'страница перезагружалась на этом разборе — «Повторить», когда будет меньше открыто';
                s.pending = false;
                S.save(true);
                renderSoon();
                continue;
            }
            S.save(true);
            try { await analyze(s); s.tries = 0; } catch (e) {
                console.warn('[Шкаф] разбор', e);
                s.err = str(e?.message || e, 160) || 'не вышло';
                s.pending = false;
                S.save();
            }
            renderSoon();
        }
    } finally { running = false; }
}

async function analyze(s) {
    const d = S.get();
    const people = cast();
    const who = s.src.who ? [s.src.who] : people.filter(n => !same(n, userName()));
    const canonTxt = await AI.canonFor(A, [...who, userName()].filter(Boolean));
    const existing = d.items.filter(i => !who.length || who.some(w => C.hasWho(i, w))).slice(-160).map(i => ({ id: i.id, t: i.t }));
    const text = C.importInput({ people, user: userName(), era: ui.eras.cur || AI.eraNow(), eras: ui.eras.list, canon: canonTxt, existing, text: s.src.text, hasImg: !!s.src.img, who: s.src.who });
    const content = [{ type: 'text', text }];
    if (s.src.img) {
        const url = await imgForModel(s.src.img);
        if (!url) throw new Error('скрин не загрузился');
        content.push({ type: 'image_url', image_url: { url } });
    }
    const j = await AI.askEyeJson(A, cfg(), [{ role: 'system', content: C.importSystem() }, { role: 'user', content: s.src.img ? content : text }], cfg().tokens, { what: 'разбор хэдов', check: (x) => Array.isArray(x?.items) && x.items.length });
    const parsed = C.parseImport(j);
    if (!parsed?.items.length) throw new Error('хэдов не нашлось');
    const res = C.linkItems(d, s, parsed, { autoWear: cfg().autoWear, people });
    // 18+ — в Будуар, если он есть
    let bd = 0;
    if (res.nsfw.length && globalThis.Buduar?.importShkaf) {
        const byWho = new Map();
        for (const it of res.nsfw) { const w = it.who.find(x => !same(x, userName())) || it.who[0] || ''; if (!byWho.has(w)) byWho.set(w, []); byWho.get(w).push({ t: it.t, kind: it.kind || 'kink', name: it.kname }); }
        for (const [w, list] of byWho) if (w) { try { bd += globalThis.Buduar.importShkaf(w, list); } catch (e) { console.warn('[Шкаф] → Будуар', e); } }
    }
    S.save();
    try { A.updatePrompt?.(); } catch { /* */ }
    toast('success', `«${esc(s.name)}»: ${res.added} ${plural(res.added, 'новый хэд', 'новых хэда', 'новых хэдов')}${res.linked ? `, ${res.linked} уже были` : ''}${res.conflicts ? `, ⚠ споров: ${res.conflicts}` : ''}${bd ? `, 🌹 в Будуар: ${bd}` : ''}`);
    if (s.draw) {
        delete s.draw;
        for (const id of s.items) { const it = d.items.find(x => x.id === id); if (it && !it.img && !it.conflict) { try { await draw(it); } catch (e) { console.warn('[Шкаф] полароид', e); break; } } }
    }
}

// ───────────── скрины без лишней памяти (айфон) ─────────────
// Safari на айфоне сам перезагружает вкладку, когда у неё кончается память на картинки, а таверна и так тяжёлая.
// 0.1.0 держал полноразмерные превью, base64 целых скринов и размытые обложки — вкладка падала, и всё пропадало.
// Теперь каждый скрин раскрывается один раз, сразу после выбора, и тут же отпускается (bitmap.close, холст в ноль);
// в шкаф и модели — JPEG не шире 1400 (длинные — до 4800 в высоту), на обложку — превью 360×480 (верх скрина);
// каждая подборка пишется на сервер сразу, как скрин лёг, — упадёт вкладка, принесённое останется и дочитается.

const FULL_W = 1400;
const FULL_H = 4800;
const THUMB_W = 360;
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

async function decodeFile(file) {
    if (typeof createImageBitmap === 'function') {
        try { return await createImageBitmap(file); } catch { /* не вышло — через <img> */ }
    }
    const url = URL.createObjectURL(file);
    const img = await new Promise((res, rej) => {
        const i = new Image();
        i.onload = () => res(i);
        i.onerror = () => { URL.revokeObjectURL(url); rej(new Error('это не картинка')); };
        i.src = url;
    });
    img.dataset.url = url;
    return img;
}
function releaseSrc(src) {
    try { src?.close?.(); } catch { /* */ }
    try { if (src?.dataset?.url) { URL.revokeObjectURL(src.dataset.url); src.src = ''; } } catch { /* */ }
}

/** Верхний кусок картинки sw×sh → JPEG-blob не больше maxW×maxH; холст обнуляется сразу. */
async function jpegOf(src, sw, sh, maxW, maxH, q) {
    const k = Math.min(1, maxW / sw, maxH / sh);
    const cv = document.createElement('canvas');
    cv.width = Math.max(1, Math.round(sw * k));
    cv.height = Math.max(1, Math.round(sh * k));
    try {
        const g = cv.getContext('2d');
        g.fillStyle = '#fff';   // прозрачный PNG → белый фон, а не чёрный
        g.fillRect(0, 0, cv.width, cv.height);
        g.drawImage(src, 0, 0, sw, sh, 0, 0, cv.width, cv.height);
        return await new Promise((res, rej) => cv.toBlob(b => (b ? res(b) : rej(new Error('скрин не сжался'))), 'image/jpeg', q));
    } finally { cv.width = 0; cv.height = 0; }
}

/** Один скрин → { full, thumb } (JPEG-blob'ы): для шкафа и модели и превью на обложку. */
export async function prepFile(file) {
    const src = await decodeFile(file);
    try {
        const w = src.naturalWidth || src.width || 0;
        const h = src.naturalHeight || src.height || 0;
        if (!w || !h) throw new Error('пустая картинка');
        const full = await jpegOf(src, w, h, FULL_W, FULL_H, 0.86);
        const thumb = await jpegOf(src, w, Math.min(h, Math.round(w * 4 / 3)), THUMB_W, Math.round(THUMB_W * 4 / 3), 0.72);
        return { full, thumb };
    } finally { releaseSrc(src); }
}

const blobData = (blob) => new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result));
    r.onerror = () => rej(new Error('скрин не прочитался'));
    r.readAsDataURL(blob);
});

/** Скрин для модели — как лежит (уже ужат при загрузке), без нового холста; не вышло — через Life. */
async function imgForModel(path) {
    try {
        const r = await fetch(path);
        if (r.ok) {
            const b = await r.blob();
            if (b.size && b.size < 8e6 && /^image\//.test(b.type)) return await blobData(b);
        }
    } catch { /* */ }
    return A.refData(path, 2000);
}

/** Выбрала скрины — готовлю по одному сразу; превью маленькие. */
function prepStart(files) {
    prepStop();
    const P = { files, out: files.map(() => null), urls: [], n: 0, cancel: false, done: null };
    ui.prep = P;
    paintPrev(P);
    P.done = (async () => {
        for (let k = 0; k < files.length; k++) {
            if (P.cancel) return;
            try { P.out[k] = await prepFile(files[k]); } catch (e) { P.out[k] = { err: String(e?.message || e) }; }
            P.n = k + 1;
            paintPrev(P, k);
            await sleep(0);
        }
    })();
}
function prepStop(P = ui.prep) {
    if (!P) return;
    if (ui.prep === P) ui.prep = null;
    P.cancel = true;
    for (const u of P.urls.splice(0)) { try { URL.revokeObjectURL(u); } catch { /* */ } }
}
function paintPrev(P, k = -1) {
    const box = document.querySelector('#sk-app [data-sk-prev]');
    if (!box || ui.prep !== P) return;
    const o = k >= 0 ? P.out[k] : null;
    if (o?.thumb) {
        const u = URL.createObjectURL(o.thumb);
        P.urls.push(u);
        box.querySelector('.sk-prev-imgs')?.insertAdjacentHTML('beforeend', `<img src="${u}" alt="">`);
    }
    const all = P.files.length;
    const bad = P.out.filter(x => x?.err).length;
    const n = box.querySelector('.sk-prev-n');
    if (n) n.textContent = !all ? '' : `${all} ${plural(all, 'скрин', 'скрина', 'скринов')}${P.n < all ? ` · готовлю ${P.n}/${all}` : ' · готово'}${bad ? ` · ⚠ не открылось: ${bad}` : ''}`;
}

let importing = false;
async function startImport() {
    if (importing) { toast('info', 'Уже несу — секунду'); return; }
    const box = document.querySelector('#sk-app .sk-sheet');
    const text = txt(box?.querySelector('[data-sk-new="text"]')?.value || '');
    const draw = !!box?.querySelector('[data-sk-new="draw"]')?.checked;
    const who = ui.sheet?.who || '';
    const P = ui.prep;
    const files = P?.files || [];
    if (!files.length && !text) { toast('info', 'Кинь скрин или вставь текст'); return; }
    importing = true;
    ui.prep = null;   // лист закроется, а подготовка доживёт — её несу дальше
    closeSheet();
    ui.view = 'sets';
    const d = S.get();
    let made = 0;
    let bad = 0;
    try {
        if (text) {
            const s = C.fixSet({ pending: true, src: { type: 'text', text, who }, at: Date.now() });
            s.draw = draw;
            d.sets.push(s);
            made++;
            S.save(true);
        }
        render();
        if (files.length > 1) toast('info', `Несу ${files.length} ${plural(files.length, 'скрин', 'скрина', 'скринов')} по одному — каждый сразу в шкаф`);
        for (let k = 0; k < files.length; k++) {
            while (P.n <= k && !P.cancel) await sleep(60);
            const o = P.out[k];
            P.out[k] = null;
            try {
                if (!o?.full) throw new Error(o?.err || 'скрин не открылся');
                const path = await A.uploadImage(await blobData(o.full), 'shkaf');
                let thumb = '';
                try { thumb = await A.uploadImage(await blobData(o.thumb), 'shkaf_mini'); } catch { /* обложка — из самого скрина */ }
                const s = C.fixSet({ pending: true, src: { type: 'img', img: path, who }, img: path, thumb, at: Date.now() });
                s.draw = draw;
                d.sets.push(s);
                made++;
                S.save(true);
                renderSoon();
            } catch (e) { bad++; console.warn('[Шкаф] скрин', e); }
        }
    } finally {
        importing = false;
        if (P) prepStop(P);
    }
    S.save(true);
    renderSoon();
    if (made) toast('info', `Принесла ${made}${bad ? ` · ⚠ не загрузились: ${bad}` : ''} — разбираю в фоне, можно играть дальше`);
    else toast('warning', `Скрины не загрузились (${bad}) — попробуй ещё раз`);
    runQueue();
}

async function draw(it) {
    const key = `d:${it.id}`;
    if (ui.busy.has(key)) return;
    ui.busy.add(key);
    repaintSheet();
    try {
        let year = 2024;
        try { const sd = String(A?.worldState?.()?.timestamp?.story_date || ''); const m = sd.match(/(1[89]\d\d|20\d\d)/); if (m) year = Number(m[1]); } catch { /* */ }
        const names = it.who.slice(0, 3);
        it.img = await AI.drawPolaroid(A, C.polaroidPrompt(it, names, { year, user: userName() }), names);
        S.save();
    } finally { ui.busy.delete(key); renderSoon(); }
}

// ───────────── тапы ─────────────

const val = (sel) => document.querySelector(`#sk-app ${sel}`)?.value?.trim() || '';
function itemNow() { const d = S.get(); return d.items.find(x => x.id === ui.sheet?.id) || null; }
function setNow() { const d = S.get(); return d.sets.find(x => x.id === ui.sheet?.id) || null; }
const changed = () => { S.save(); try { A?.updatePrompt?.(); } catch { /* */ } renderSoon(); };

export async function onClick(ev) {
    const el = ev.target.closest('[data-sk]');
    if (!el) return;
    ev.preventDefault();
    ev.stopPropagation();
    try { await handle(el.dataset.sk, el); } catch (e) { console.warn('[Шкаф]', e); toast('warning', esc(String(e?.message || e))); }
}

async function handle(act, el) {
    const d = S.get();
    const id = el.dataset.id;
    switch (act) {
        case 'close': close(); return;
        case 'sheet-close': closeSheet(); render(); return;
        case 'cfg': cfgSheet(); return;
        case 'who': ui.who = el.dataset.v; render(); return;
        case 'view': ui.view = el.dataset.v; render(); return;
        case 'sec': ui.sec = el.dataset.v; render(); return;
        case 'all-eras': ui.all = !ui.all; render(); return;
        case 'expand': ui.expand.add(id); render(); return;
        case 'import': importSheet(); return;
        case 'imp-who': { if (ui.sheet) ui.sheet.who = el.dataset.v; el.parentElement.querySelectorAll('.sk-chip').forEach(c => c.classList.toggle('on', c === el)); return; }
        case 'imp-go': await startImport(); return;
        case 'retry': { const s = d.sets.find(x => x.id === id); if (s) { s.err = ''; s.pending = true; s.tries = 0; S.save(); render(); runQueue(); } return; }
        case 'set-drop': d.sets = d.sets.filter(x => x.id !== id); changed(); return;
        case 'set-open': setSheet(id); return;
        case 'set-wear': { const n = C.wearSet(d, id, true); const s = d.sets.find(x => x.id === id); const c = s ? s.items.filter(i => d.items.find(x => x.id === i)?.conflict).length : 0; toast('success', `Надето: ${n}${c ? ` · ⚠ ${c} спорят с каноном — реши в каждом` : ''}`); changed(); return; }
        case 'set-off': C.wearSet(d, id, false); changed(); return;
        case 'set-who': { const s = setNow(); if (!s) return; const n = el.dataset.v; s.who = s.who.some(x => same(x, n)) ? s.who.filter(x => !same(x, n)) : [...s.who, n]; changed(); return; }
        case 'set-sec': { const s = setNow(); if (s) { s.sec = el.dataset.v; changed(); } return; }
        case 'set-draw': {
            const s = d.sets.find(x => x.id === id);
            if (!s) return;
            const key = `s:${s.id}`;
            ui.busy.add(key); repaintSheet();
            try {
                const first = d.items.find(x => x.id === s.items[0]);
                const img = await AI.drawPolaroid(A, C.polaroidPrompt({ t: `${s.name}: ${first?.t || ''}` }, s.who.slice(0, 3), { user: userName() }), s.who.slice(0, 3));
                s.imgs = [...new Set([s.img || s.src.img, ...s.imgs].filter(Boolean))];
                s.img = img;
                s.thumb = '';
                S.save();
            } finally { ui.busy.delete(key); renderSoon(); }
            return;
        }
        case 'set-del': case 'set-del-all': {
            const s = d.sets.find(x => x.id === id);
            if (!s || !confirm(act === 'set-del' ? `Удалить подборку «${s.name}»? Хэды останутся в шкафу.` : `Удалить «${s.name}» вместе с хэдами (${s.items.length})?`)) return;
            if (act === 'set-del-all') d.items = d.items.filter(i => !s.items.includes(i.id));
            else for (const i of d.items) if (i.setId === s.id) i.setId = '';
            d.sets = d.sets.filter(x => x !== s);
            closeSheet();
            changed();
            return;
        }
        case 'wear': { const it = d.items.find(x => x.id === id); if (!it) return; if (!it.worn && it.conflict && !confirm('Этот хэд спорит с каноном. Всё равно надеть?')) return; it.worn = !it.worn; if (it.worn && it.conflict) it.conflict = null; changed(); return; }
        case 'item-open': itemSheet(id); return;
        case 'it-who': { const it = itemNow(); if (!it) return; const n = el.dataset.v; it.who = C.hasWho(it, n) ? it.who.filter(x => !same(x, n)) : [...it.who, n]; changed(); return; }
        case 'it-sec': { const it = itemNow(); if (it) { it.sec = el.dataset.v; changed(); } return; }
        case 'it-era': { const it = itemNow(); if (!it) return; const v = el.dataset.v; it.eras = it.eras.includes(v) ? it.eras.filter(x => x !== v) : [...it.eras, v]; changed(); return; }
        case 'conf-fix': { const it = itemNow(); if (it) { C.resolveConflict(it, 'fix'); if (cfg().autoWear) it.worn = true; changed(); } return; }
        case 'conf-keep': { const it = itemNow(); if (it) { C.resolveConflict(it, 'keep'); if (cfg().autoWear) it.worn = true; changed(); } return; }
        case 'it-core': {
            const it = itemNow();
            if (!it || !A?.lore?.coreAdd) { toast('warning', 'Ядро — в Life (Персонаж → Психика), а его нет'); return; }
            const who = it.who.find(x => !same(x, userName())) || it.who[0];
            if (!who) return;
            const ok = A.lore.coreAdd(who, it.t.replace(/\{\{user\}\}/g, short(userName())));
            it.core = true;
            toast(ok ? 'success' : 'info', ok ? `В ядре ${esc(short(who))}: OOC-радар сверяет с этим` : 'Это в ядре уже есть');
            changed();
            return;
        }
        case 'it-draw': { const it = itemNow(); if (it) await draw(it); return; }
        case 'it-bd': {
            const it = itemNow();
            if (!it || !globalThis.Buduar?.importShkaf) return;
            const who = it.who.find(x => !same(x, userName())) || it.who[0];
            const n = globalThis.Buduar.importShkaf(who, [{ t: it.t, kind: it.kind || 'kink', name: it.kname }]);
            it.nsfw = true;
            toast(n ? 'success' : 'info', n ? `🌹 В Будуаре ${esc(short(who))}` : 'В Будуаре такое уже есть');
            changed();
            return;
        }
        case 'it-del': { const it = itemNow(); if (it && confirm('Удалить хэд?')) { d.items = d.items.filter(x => x !== it); for (const s of d.sets) s.items = s.items.filter(x => x !== it.id); closeSheet(); changed(); } return; }
        case 'fridge-take': { const h = lifeHc().find(x => String(x.id) === id); if (h) { C.fromLife(d, h); toast('success', 'В шкафу — на все чаты'); changed(); } return; }
        case 'fridge-all': { let n = 0; for (const h of lifeHc()) if (!d.items.some(i => i.life === h.id)) { C.fromLife(d, h); n++; } toast('success', `В шкаф: ${n}`); changed(); return; }
        default: return;
    }
}

export async function onChange(ev) {
    const el = ev.target;
    if (el.dataset.skFile) {
        const files = [...(el.files || [])];
        const box = document.querySelector('#sk-app [data-sk-prev] .sk-prev-imgs');
        if (box) box.innerHTML = '';
        if (files.length) prepStart(files); else prepStop();
        return;
    }
    if (el.dataset.skIt) {
        const it = itemNow();
        if (!it) return;
        if (el.dataset.skIt === 'worn') it.worn = !!el.checked;
        else if (el.dataset.skIt === 't') it.t = txt(el.value) || it.t;
        changed();
        return;
    }
    if (el.dataset.skSet) {
        const s = setNow();
        if (s) { s.name = str(el.value) || s.name; changed(); }
        return;
    }
    if (el.dataset.skCfg) {
        const s = cfg();
        const k = el.dataset.skCfg;
        s[k] = el.type === 'checkbox' ? !!el.checked : str(el.value);
        saveCfg();
        try { A?.updatePrompt?.(); } catch { /* */ }
    }
}

/** Для соседей (Дом и др.): сразу в шкаф. */
export function keep(h) {
    const d = S.get();
    const it = C.fromLife(d, h);
    if (it) { it.worn = true; changed(); }
    return it;
}

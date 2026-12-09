// ✦ Шкаф — вход. Живёт рядом с Life (мост LifeBridge): его модели и глаза, канон из карточек и лорбуков, эпохи ядра.
// Надетые хэды — жёсткие правила персонажа в заметке Life (целиком). Хэды Life и холодильник Дома подмешивает тоже он:
// Life свои при Шкафе не шлёт (один инжектор, без дублей). OOC-радар Life сверяет посты с надетым.

import * as C from './core.js';
import * as S from './store.js';
import * as U from './ui.js';
import * as AI from './ai.js';
import { arr, str, esc } from './kit.js';

const ID = 'shkaf';
let api = null;
const ctx = () => SillyTavern.getContext();
const cfg = () => U.cfg();

function present() {
    const all = U.cast();
    let p = [];
    try { p = arr(api?.worldState?.()?.scene?.characters_present).map(U.canon).filter(Boolean); } catch { /* */ }
    const user = U.userName();
    const list = p.length ? all.filter(n => p.some(x => U.same(x, n)) || U.same(n, user)) : all;
    for (const n of p) if (!list.some(x => U.same(x, n))) list.push(n);
    return list;
}
const skipNsfw = () => { try { return !!globalThis.Buduar?.owns?.('tastes'); } catch { return false; } };
function lifeHc() { try { return arr(api?.chatMeta?.()?.pair?.hc); } catch { return []; } }

function prompt(type) {
    if (!cfg().on || !S.isReady() || !api?.hasChat?.() || type === 'quiet' || type === 'impersonate') return '';
    try { return C.buildRules(S.get(), { people: present(), user: U.userName(), era: AI.eraNow(), skipNsfw: skipNsfw(), lifeHc: lifeHc() }); } catch (e) { console.warn('[Шкаф] правила', e); return ''; }
}

function chron(i) {
    if (!cfg().on || !cfg().used || !S.isReady()) return null;
    const m = ctx().chat?.[i];
    if (!m || m.is_user) return null;
    const input = C.usedInput(S.get(), present(), { era: AI.eraNow() });
    if (!input) return null;
    return { key: '"sk": {"used": []}', rule: C.USED_RULE, tokens: 90, input };
}

function afterPost(i, j) {
    if (!cfg().on || !S.isReady()) return;
    const n = C.applyUsed(S.get(), j, i);
    if (n) { S.save(); U.renderSoon(); }
}

function register() {
    const B = globalThis.LifeBridge;
    if (!B?.register) return false;
    if (B.modules?.().includes(ID)) return true;
    B.register({
        id: ID,
        init(a) { api = a; U.setApi(a); },
        prompt: (type) => prompt(type),
        chron: (i) => chron(i),
        afterPost: (i, j) => afterPost(i, j),
        tile: { ico: '👔', label: 'Шкаф', open: () => U.open() },
    });
    S.load(cfg().file).then(() => { try { api?.updatePrompt?.(); } catch { /* */ } setTimeout(() => U.runQueue(), 2500); });
    return true;
}

function addWand() {
    const menu = document.getElementById('extensionsMenu');
    if (!menu) return false;
    if (document.getElementById('sk-wand')) return true;
    const el = document.createElement('div');
    el.id = 'sk-wand';
    el.className = 'list-group-item flex-container flexGap5 interactable';
    el.tabIndex = 0;
    el.innerHTML = '<div class="fa-solid fa-shirt extensionsMenuExtensionButton"></div><span>Шкаф хэдов</span>';
    el.addEventListener('click', () => { try { $('#extensionsMenu').fadeOut(200); } catch { /* */ } U.open(); });
    menu.append(el);
    return true;
}

function settingsDrawer() {
    const host = document.getElementById('extensions_settings2') || document.getElementById('extensions_settings');
    if (!host || document.getElementById('sk-drawer')) return;
    const s = cfg();
    host.insertAdjacentHTML('beforeend', `
    <div id="sk-drawer" class="inline-drawer">
        <div class="inline-drawer-toggle inline-drawer-header"><b>👔 Шкаф хэдов</b><div class="inline-drawer-icon fa-solid fa-circle-chevron-down down"></div></div>
        <div class="inline-drawer-content">
            <label class="checkbox_label"><input type="checkbox" id="sk_on" ${s.on ? 'checked' : ''}> Включено</label>
            <small>Хэды со скринов и из текста → жёсткие правила персонажа. Пульт Life → «Близость и соседи» → 👔, палочка → «Шкаф хэдов», команда <code>/shkaf</code>. Нужен Life 1.2+.</small>
            <div class="menu_button" id="sk_open" style="margin-top:6px">Открыть</div>
        </div>
    </div>`);
    document.getElementById('sk_on')?.addEventListener('change', (e) => { cfg().on = !!e.target.checked; U.saveCfg(); try { api?.updatePrompt?.(); } catch { /* */ } });
    document.getElementById('sk_open')?.addEventListener('click', () => U.open());
}

function registerSlash() {
    try {
        const { SlashCommandParser, SlashCommand } = ctx();
        SlashCommandParser.addCommandObject(SlashCommand.fromProps({
            name: 'shkaf',
            helpString: 'Шкаф хэдов. /shkaf add — сразу «＋ Хэды»; /shkaf all — все хэды.',
            returns: 'ничего',
            unnamedArgumentList: [],
            callback: (_a, v) => {
                const w = String(v || '').trim().toLowerCase();
                if (['add', '+', 'добавить'].includes(w)) U.open().then(() => U.isOpen() && document.querySelector('#sk-app [data-sk="import"]')?.click());
                else U.open(['all', 'все'].includes(w) ? 'all' : '');
                return '';
            },
        }));
    } catch (e) { console.warn('[Шкаф] команда', e); }
}

globalThis.Shkaf = {
    version: C.VERSION,
    open: (view, who) => U.open(view, who),
    /** Life не шлёт свои хедканоны, когда их ведёт Шкаф. */
    owns: (what) => what === 'hc' && cfg().on && S.isReady(),
    /** Для OOC-радара Life: надетое человека. */
    rulesFor: (name) => { try { return cfg().on && cfg().toOoc && S.isReady() ? C.rulesText(S.get(), name, { era: AI.eraNow() }) : ''; } catch { return ''; } },
    /** Сразу в шкаф (для Дома и др.): { id, who[], t, img? }. */
    keep: (h) => U.keep(h),
};

jQuery(async () => {
    U.cfg();
    S.setFailHandler((e) => U.toast('warning', `Не записала шкаф на сервер: ${esc(e?.message || e)}. Копия есть в браузере.`));
    document.addEventListener('click', U.onClick, true);
    document.addEventListener('change', U.onChange);
    settingsDrawer();
    registerSlash();
    if (!addWand()) { let t = 0; const iv = setInterval(() => { if (addWand() || ++t > 40) clearInterval(iv); }, 500); }
    let tries = 0;
    const iv = setInterval(() => {
        if (register()) { clearInterval(iv); console.log('[Шкаф] подключился к Life'); return; }
        if (++tries > 120) { clearInterval(iv); window.toastr?.warning?.('Шкаф живёт рядом с Life, а Life не найден или старый (нужен мост LifeBridge).', '👔 Шкаф', { timeOut: 12000 }); }
    }, 500);
    try {
        const { eventSource, event_types: E } = ctx();
        eventSource.on(E.CHAT_CHANGED, () => { if (U.isOpen()) U.close(); });
        if (typeof window !== 'undefined') window.addEventListener('sacred-timeline:changed', () => { try { api?.updatePrompt?.(); } catch { /* */ } });
    } catch (e) { console.warn('[Шкаф] события', e); }
});

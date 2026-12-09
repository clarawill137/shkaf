// ✦ Шкаф — модели. Разбор скринов — профилем «с глазами» (или моделью Летописца Life), канон — из карточек и лорбуков
// через Life, полароиды — рисовалкой Life (Гардероб/SLAY). Ответ — JSON с одним переспросом.

import { extractJson, str } from './kit.js';

const ctx = () => SillyTavern.getContext();
export const profiles = () => ctx().extensionSettings?.connectionManager?.profiles || [];
const findProfile = (name) => (name ? profiles().find(x => x.name === name) || profiles().find(x => x.id === name) : null);

async function send(prof, messages, tokens, override, waitSec) {
    const c = ctx();
    if (!c.ConnectionManagerRequestService?.sendRequest) throw new Error('в таверне нет Connection Manager');
    const ac = typeof AbortController === 'function' ? new AbortController() : null;
    let timer = null;
    try {
        const r = await Promise.race([
            c.ConnectionManagerRequestService.sendRequest(prof.id, messages, tokens, ac ? { signal: ac.signal } : {}, override),
            new Promise((_, rej) => { timer = setTimeout(() => { try { ac?.abort(); } catch { /* */ } rej(new Error('модель не ответила вовремя')); }, waitSec * 1000); }),
        ]);
        return String(typeof r === 'string' ? r : (r?.content ?? ''));
    } finally { clearTimeout(timer); }
}

export async function askEye(A, cfg, messages, tokens) {
    const p = findProfile(cfg.eye);
    if (p) return send(p, messages, tokens, cfg.eyeName ? { model: String(cfg.eyeName).trim() } : {}, 300);
    if (A?.askModel) return A.askModel(messages, tokens, 'shkaf');
    throw new Error('Нужен профиль, который видит картинки (Шкаф → ⚙), или Life');
}

function withNote(messages, why) {
    const last = messages[messages.length - 1];
    const note = `\n\n[Прошлый ответ ${why}. Ответь заново: строго один JSON по схеме, без пояснений и без markdown.]`;
    const content = Array.isArray(last.content) ? [...last.content, { type: 'text', text: note }] : `${last.content}${note}`;
    return [...messages.slice(0, -1), { ...last, content }];
}

export async function askEyeJson(A, cfg, messages, tokens, { what = 'разбор', check = null } = {}) {
    const ok = (j) => !!j && (!check || !!check(j));
    let out = await askEye(A, cfg, messages, tokens);
    let j = extractJson(out);
    if (ok(j)) return j;
    const why = !out.trim() ? 'пустой' : j ? 'без хэдов' : 'не разобрался как JSON (может, оборвался)';
    console.warn(`[Шкаф] ${what}: ${why} — переспрашиваю`);
    out = await askEye(A, cfg, withNote(messages, why), Math.min(Math.round(tokens * 1.6), 16000));
    j = extractJson(out);
    if (ok(j)) return j;
    throw new Error(`${what}: ${out.trim() ? `ответ не JSON («${out.slice(0, 70).replace(/\s+/g, ' ')}…»)` : 'пустой ответ — модель не видит картинок или фильтр'}`);
}

/** Канон для сверки: карточка, ядро, лор — на каждого, о ком хэды (или на всех в чате). */
export async function canonFor(A, names, { each = 3200, total = 12000 } = {}) {
    const out = [];
    for (const n of names) {
        const bits = [];
        try { const t = A?.lore?.card?.(n, Math.round(each * 0.45)); if (t) bits.push(t); } catch { /* */ }
        try { const t = A?.lore?.core?.(n); if (t) bits.push(`Ядро: ${String(t).slice(0, 900)}`); } catch { /* */ }
        try { const t = await A?.lore?.about?.(n, { max: Math.round(each * 0.5) }); if (t) bits.push(t); } catch { /* */ }
        if (bits.length) out.push(`## ${n}\n${bits.join('\n').slice(0, each)}`);
        if (out.join('\n').length > total) break;
    }
    return out.join('\n\n').slice(0, total);
}

/** Эпохи «Священного таймлайна»: [{ id, label, from, to }] и текущая. */
export async function eras() {
    let list = [];
    let cur = '';
    try { const ch = await window.SacredTimeline?.chronograph?.(); list = (ch?.eras || []).map(e => ({ id: String(e.id), label: str(e.label) || String(e.id), from: e.from || '', to: e.to || '' })); } catch { /* */ }
    try { cur = String(window.SacredTimeline?.context?.()?.era?.id || ''); } catch { /* */ }
    return { list, cur };
}
export function eraNow() {
    try { return String(window.SacredTimeline?.context?.()?.era?.id || ''); } catch { return ''; }
}

/** Картинка хэда-полароида — через Life. */
export async function drawPolaroid(A, prompt, names) {
    if (!A?.drawPicture) throw new Error('Рисую через Life и Гардероб, а их нет');
    const refs = [];
    for (const n of names.slice(0, 3)) {
        try {
            const path = ctx().extensionSettings?.wardrobe?.faces?.[n] || A.avatarUrl?.(n, true);
            const d = path ? await A.refData(path, 512) : '';
            if (d) refs.push(d);
        } catch { /* */ }
    }
    return A.drawPicture(prompt, { aspect: '1:1', max: 900, refs, prefix: 'shkaf', who: names });
}

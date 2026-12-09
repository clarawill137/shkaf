// ✦ Шкаф — мелочи без таверны: строки, массивы, похожесть, JSON из ответа модели.

/** Строка в одну линию; n — обрезать до n знаков (0 — без обрезки). */
export const str = (v, n = 0) => {
    const s = String(v ?? '').replace(/\s+/g, ' ').trim();
    return n && s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s;
};
/** Текст с переносами строк (абзацы целы). */
export const txt = (v) => String(v ?? '').replace(/\r/g, '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
export const arr = (v) => (Array.isArray(v) ? v : []);
export const num = (v, d = 0) => { const n = Number(v); return Number.isFinite(n) ? n : d; };
export const clamp = (v, a, b) => { const n = Number(v); return Number.isFinite(n) ? Math.max(a, Math.min(b, n)) : a; };
export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const norm = (s) => String(s ?? '').toLowerCase().replace(/ё/g, 'е').replace(/[^a-zа-я0-9]+/gi, ' ').trim();

let seq = 0;
export const uid = (p = 'x') => `${p}${Date.now().toString(36)}${(++seq).toString(36)}${Math.random().toString(36).slice(2, 5)}`;

const stems = (s) => new Set(norm(s).split(' ').filter(w => w.length > 2).map(w => w.slice(0, 5)));
/** Похожесть двух фраз 0…1 (общие основы слов). */
export function similar(a, b) {
    const A = stems(a);
    const B = stems(b);
    if (!A.size || !B.size) return 0;
    let n = 0;
    for (const w of A) if (B.has(w)) n++;
    return n / (A.size + B.size - n);
}

/** JSON из ответа модели: снимает ```json, берёт от первой { до последней }, чинит висячие запятые. */
export function extractJson(t) {
    let s = String(t ?? '').replace(/```(?:json)?/gi, '').trim();
    const a = s.indexOf('{');
    const b = s.lastIndexOf('}');
    if (a < 0 || b <= a) return null;
    s = s.slice(a, b + 1);
    try { return JSON.parse(s); } catch { /* чиним ниже */ }
    try { return JSON.parse(s.replace(/,\s*([}\]])/g, '$1').replace(/[“”]/g, '"')); } catch { return null; }
}

export const plural = (n, one, few, many) => {
    const a = Math.abs(n) % 100;
    const b = a % 10;
    if (a > 10 && a < 20) return many;
    if (b > 1 && b < 5) return few;
    if (b === 1) return one;
    return many;
};

export const pick = (list, rng = Math.random) => list[Math.floor(rng() * list.length)];
export const short = (n) => String(n || '').split(/\s+/)[0] || '';

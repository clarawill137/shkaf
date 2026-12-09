// ✦ Шкаф — ядро (чистое: тестируется в node без таверны).
// Хэды — как вещи Гардероба, подборки — как его образы: кинула скрин или текст — подборка встаёт «в работе», модель
// за кадром читает, режет на отдельные хэды, переписывает (ты → {{user}}), раскладывает по разделам, ищет дубли и споры
// с каноном. Надетое — жёсткие правила персонажа: в промпте целиком, без обрезки.

import { str, txt, arr, num, clamp, uid, norm, similar, short } from './kit.js';

export const VERSION = '0.1.1';

export const SECS = [
    ['char', 'Характер', '🧠', true],
    ['love', 'Романтика', '💗', true],
    ['life', 'Быт', '☕', true],
    ['you', 'С {{user}}', '🫶'],
    ['past', 'Прошлое', '🕰'],
    ['habit', 'Привычки', '🔁'],
    ['family', 'Семья и дети', '🍼'],
    ['work', 'Работа и миссии', '🎯'],
    ['small', 'Мелочи', '✨'],
    ['spicy', '18+', '🌶'],
];
export const secOk = (s) => (SECS.some(x => x[0] === s) ? s : '');
export const secName = (s, user = '') => { const x = SECS.find(y => y[0] === s) || SECS[8]; return x[1].replace('{{user}}', short(user) || 'тобой'); };

export const DEF = {
    on: true,
    eye: '',            // профиль с глазами для разбора скринов ('' — модель Летописца Life)
    eyeName: '',        // модель внутри профиля (необязательно)
    tokens: 6000,
    autoWear: true,     // разобранное без споров — сразу надето
    autoDraw: false,    // полароид к каждому новому хэду
    used: true,         // «сработал»: Летописец отмечает, какие хэды проявились
    toOoc: true,        // OOC-радар Life знает надетое
    file: 'shkaf.json',
};
export function cfgFix(s) { for (const [k, v] of Object.entries(DEF)) if (s[k] === undefined) s[k] = v; return s; }

export const emptyData = () => ({ v: 1, items: [], sets: [], at: 0 });

export function fixItem(x0) {
    const x = x0 && typeof x0 === 'object' ? x0 : null;
    const t = txt(x?.t);
    if (!t) return null;
    const c = x.conflict && typeof x.conflict === 'object' && str(x.conflict.why) ? { why: str(x.conflict.why), fix: txt(x.conflict.fix) } : null;
    return {
        id: str(x.id) || uid('h'),
        who: arr(x.who).map(x => str(x)).filter(Boolean),
        t,
        orig: txt(x.orig),
        sec: secOk(x.sec) || 'small',
        eras: arr(x.eras).map(x => str(x)).filter(Boolean),
        worn: !!x.worn,
        setId: str(x.setId),
        src: { type: str(x.src?.type) || 'hand', note: str(x.src?.note) },
        conflict: c,
        nsfw: !!x.nsfw,
        kind: str(x.kind),
        kname: str(x.kname),
        core: !!x.core,
        used: Math.max(0, Math.round(num(x.used, 0))),
        lastUsed: Number.isFinite(x.lastUsed) ? x.lastUsed : null,
        img: str(x.img),
        star: !!x.star,
        life: str(x.life),   // id хэда Life (pair.hc), откуда скопирован
        at: num(x.at, Date.now()),
    };
}

export function fixSet(s0) {
    const s = s0 && typeof s0 === 'object' ? s0 : null;
    if (!s) return null;
    return {
        id: str(s.id) || uid('s'),
        name: str(s.name) || (s.pending ? 'Разбираю…' : 'Хэды'),
        who: arr(s.who).map(x => str(x)).filter(Boolean),
        sec: secOk(s.sec) || 'small',
        eras: arr(s.eras).map(x => str(x)).filter(Boolean),
        img: str(s.img),
        thumb: str(s.thumb),   // 0.1.1: превью 360 на обложку в сетке (айфону не тянуть полный скрин)
        imgs: arr(s.imgs).map(x => str(x)).filter(Boolean),
        src: { type: str(s.src?.type) || 'text', img: str(s.src?.img), text: txt(s.src?.text), who: str(s.src?.who) },
        items: arr(s.items).map(x => str(x)).filter(Boolean),
        pending: !!s.pending,
        tries: num(s.tries, 0),   // 0.1.1: попытки разбора — на случай, если вкладка падает на одном и том же
        err: str(s.err),
        at: num(s.at, Date.now()),
    };
}

export function fixData(d0) {
    const d = d0 && typeof d0 === 'object' ? d0 : emptyData();
    d.items = arr(d.items).map(fixItem).filter(Boolean);
    d.sets = arr(d.sets).map(fixSet).filter(Boolean);
    const ids = new Set(d.items.map(i => i.id));
    for (const s of d.sets) s.items = s.items.filter(id => ids.has(id));
    d.v = 1;
    return d;
}

// ───────────── кто, эпоха ─────────────

const sameName = (a, b) => { const x = norm(a); const y = norm(b); return !!x && !!y && (x === y || x.split(' ')[0] === y.split(' ')[0]); };
export const hasWho = (item, name) => arr(item.who).some(w => sameName(w, name));
export const eraOk = (item, era) => !item.eras.length || !era || item.eras.includes(era);

/** Что из Шкафа видно в этом чате: эпоха, по человеку (all — все эпохи). */
export function visible(d, { era = '', who = '', all = false } = {}) {
    return d.items.filter(i => (all || eraOk(i, era)) && (!who || hasWho(i, who)));
}

// ───────────── надеть и снять ─────────────

export function wearSet(d, setId, on = true, { force = false } = {}) {
    const s = d.sets.find(x => x.id === setId);
    if (!s) return 0;
    let n = 0;
    for (const id of s.items) {
        const it = d.items.find(x => x.id === id);
        if (!it) continue;
        if (on && it.conflict && !force) continue;
        if (it.worn !== on) { it.worn = on; n++; }
    }
    return n;
}
export const setWorn = (d, s) => { const its = s.items.map(id => d.items.find(x => x.id === id)).filter(Boolean); return { on: its.filter(i => i.worn).length, all: its.length }; };

/** Спор с каноном решён: взять «подогнанный» вариант (fix) или оставить как есть. */
export function resolveConflict(it, take = 'fix') {
    if (!it?.conflict) return false;
    if (take === 'fix' && it.conflict.fix) { it.orig = it.orig || it.t; it.t = it.conflict.fix; }
    it.conflict = null;
    return true;
}

// ───────────── разбор: промпт, ответ, раскладка ─────────────

export function importSystem() {
    return `Ты разбираешь хедканоны — фанатские «в моей голове он…» — для длинной литературной ролевой на русском. На входе скриншот(ы) поста (Tumblr, Pinterest, TikTok, Telegram, AO3…) и/или текст.
1) Прочитай весь текст на картинке. Выкинь ники, теги, хэштеги, реблоги, комментарии, кнопки интерфейса, водяные знаки, «part 2», эмодзи-разделители.
2) Разрежь на отдельные хэды: каждый пункт списка и каждая самостоятельная мысль — отдельно. Не теряй ни одного, не сливай разные мысли в одну, не выдумывай новых.
3) Перепиши каждый по-русски: от третьего лица, в настоящем времени, утверждением («Баки всегда…», а не «I think he would…», «он бы точно…»). Целиком, со всеми деталями — длина любая, сколько нужно. «Ты / you / your / Y/N / (Y/N) / reader / читательница» — это {{user}}: пиши именно «{{user}}» и строй фразу так, чтобы {{user}} не надо было склонять («рядом с {{user}}», «{{user}} смеётся»). Имена людей — как в списке людей.
4) who — про кого хэд: имена из списка людей; если про пару — оба (вместе с {{user}}, если это про них двоих).
5) sec — раздел: char (характер), love (романтика), life (быт), you (с {{user}}, отношения), past (прошлое), habit (привычки), family (семья и дети), work (работа и миссии), small (мелочи), spicy (18+, постель).
6) eras — в каких эпохах хэд может быть правдой: [] — во всех; иначе id эпох из списка. Металлическая рука — не раньше 1945; телефоны, соцсети, интернет — не 40-е; то, что случилось с ним в какое-то время, — с этого времени.
7) conflict — если хэд спорит с каноном этой истории (карточка, лор ниже) или с уже надетыми хэдами: {"why":"с чем спорит, коротко","fix":"тот же хэд, подогнанный под канон, или пусто, если подогнать нельзя"}; иначе null. Внешность и факты {{user}} — из её карточки: «ты ниже его на голову» при её росте — подгони.
8) dup — id уже записанного хэда, если это по сути то же самое; иначе "".
9) nsfw — true, если хэд про секс и постель; тогда kind: kink (что заводит) | limit (чего нельзя) | after (что после) | words (как говорит в постели) | other, и kname — коротко, 2–5 слов.
Ответ — строго один JSON: {"name":"название подборки по-русски, 2–4 слова","sec":"раздел подборки","who":["имя"],"items":[{"t":"хэд","orig":"оригинал дословно","who":["имя"],"sec":"раздел","eras":[],"conflict":null,"dup":"","nsfw":false,"kind":"","kname":""}]}`;
}

/** Текстовая часть запроса разбора. */
export function importInput({ people = [], user = '', era = null, eras = [], canon = '', existing = [], text = '', hasImg = false, who = '' }) {
    return [
        `Люди этой истории: ${people.join(', ') || '—'}. {{user}} — это ${user || 'она'}.`,
        who ? `Про кого эти хэды (её подсказка): ${who}` : '',
        eras.length ? `Эпохи (id — годы): ${eras.map(e => `${e.id} — ${e.label || e.id}${e.from ? ` (${e.from}${e.to ? `–${e.to}` : '…'})` : ''}`).join('; ')}${era ? `. Сейчас чат в эпохе ${era}.` : ''}` : '',
        canon ? `Канон этой истории (сверяй с ним):\n${canon}` : '',
        existing.length ? `Уже в шкафу (id — хэд):\n${existing.map(i => `${i.id} — ${str(i.t, 160)}`).join('\n')}` : '',
        text ? `Текст:\n${text}` : '',
        hasImg ? 'Хэды — на картинке: прочитай её целиком.' : '',
    ].filter(Boolean).join('\n\n');
}

/** Ответ модели → разобранное (без мусора). */
export function parseImport(j) {
    if (!j || typeof j !== 'object') return null;
    const items = arr(j.items).map(x => {
        const t = txt(x?.t);
        if (!t) return null;
        const c = x?.conflict && typeof x.conflict === 'object' && str(x.conflict.why) ? { why: str(x.conflict.why), fix: txt(x.conflict.fix) } : null;
        return { t, orig: txt(x?.orig), who: arr(x?.who).map(x => str(x)).filter(Boolean), sec: secOk(x?.sec), eras: arr(x?.eras).map(x => str(x)).filter(Boolean), conflict: c, dup: str(x?.dup), nsfw: !!x?.nsfw, kind: str(x?.kind), kname: str(x?.kname) };
    }).filter(Boolean);
    return { name: str(j.name, 60), sec: secOk(j.sec), who: arr(j.who).map(x => str(x)).filter(Boolean), items };
}

/** {{user}} там, где модель оставила «ты» или «Y/N». */
export function userize(t) {
    return String(t || '')
        .replace(/\(\s*y\s*\/\s*n\s*\)|\by\s*\/\s*n\b/gi, '{{user}}')
        .replace(/\{\{\s*user\s*\}\}/gi, '{{user}}');
}

/**
 * Раскладка разобранного в шкаф (как Гардероб: та же вещь — не дублирует, а берётся). → { added, linked, conflicts, nsfw }
 * people — имена чата (чтобы привести «Bucky» к «Bucky Barnes»).
 */
export function linkItems(d, set, parsed, { autoWear = true, people = [], simTh = 0.8, now = Date.now() } = {}) {
    const canonOf = (n) => people.find(p => sameName(p, n)) || n;
    set.name = parsed.name || set.name || 'Хэды';
    set.sec = parsed.sec || set.sec || 'small';
    const setWho = (parsed.who.length ? parsed.who : set.src.who ? [set.src.who] : []).map(canonOf);
    set.who = [...new Set(setWho)];
    const res = { added: 0, linked: 0, conflicts: 0, nsfw: [] };
    const ids = [];
    for (const x of parsed.items) {
        const who = [...new Set((x.who.length ? x.who : set.who).map(canonOf))];
        const t = userize(x.t);
        const dup = (x.dup && d.items.find(i => i.id === x.dup)) || d.items.find(i => similar(i.t, t) >= simTh && (!who.length || who.some(w => hasWho(i, w))));
        if (dup) {
            if (!ids.includes(dup.id)) ids.push(dup.id);
            if (!dup.setId) dup.setId = set.id;
            res.linked++;
            continue;
        }
        const it = fixItem({ t, orig: x.orig, who, sec: x.sec || set.sec, eras: x.eras.length ? x.eras : set.eras, conflict: x.conflict, nsfw: x.nsfw, kind: x.kind, kname: x.kname, setId: set.id, src: { type: set.src.type }, worn: autoWear && !x.conflict && !x.nsfw, at: now });
        if (!it) continue;
        d.items.push(it);
        ids.push(it.id);
        res.added++;
        if (it.conflict) res.conflicts++;
        if (it.nsfw) res.nsfw.push(it);
    }
    set.items = ids;
    set.pending = false;
    set.err = '';
    return res;
}

// ───────────── правила в промпт ─────────────

/** Надетое для человека: только его хэды (не парные), эпоха, без 18+, если их ведёт Будуар. */
export function rulesFor(d, name, { era = '', skipNsfw = false } = {}) {
    return d.items.filter(i => i.worn && !i.conflict && eraOk(i, era) && i.who.length === 1 && hasWho(i, name) && !(skipNsfw && i.nsfw));
}
export function pairRules(d, names, { era = '', skipNsfw = false } = {}) {
    return d.items.filter(i => i.worn && !i.conflict && eraOk(i, era) && i.who.length > 1 && i.who.every(w => names.some(n => sameName(n, w))) && !(skipNsfw && i.nsfw));
}

const sub = (t, user, who) => String(t || '').replace(/\{\{user\}\}/gi, short(user) || 'она').replace(/\{\{char\}\}/gi, short(who) || 'он');

/**
 * Жёсткие правила в промпт. people — кто в сцене (с её персоной), user — имя персоны, lifeHc — хэды Life этого чата
 * ({ id, who[], t, off }), которые ещё не скопированы в шкаф. → строка.
 */
export function buildRules(d, { people = [], user = '', era = '', skipNsfw = false, lifeHc = [] } = {}) {
    const out = [];
    const extra = arr(lifeHc).filter(h => !h.off && txt(h.t) && !d.items.some(i => i.life === h.id || similar(i.t, h.t) >= 0.8));
    for (const n of people) {
        const isUser = sameName(n, user);
        const own = rulesFor(d, n, { era, skipNsfw }).map(i => i.t);
        for (const h of extra) if (arr(h.who).length === 1 && sameName(h.who[0], n)) own.push(h.t);
        if (!own.length) continue;
        const sh = short(n);
        out.push(isUser
            ? `[ПРАВДА О ${sh.toUpperCase()} (Шкаф) — за неё не пиши, но все, кто рядом, это знают и учитывают:\n${own.map(t => `— ${sub(t, user, n)}`).join('\n')}]`
            : `[ЖЁСТКИЕ ПРАВИЛА ПЕРСОНАЖА — ${sh} (Шкаф). Это правда о нём в этой истории, наравне с каноном: не противоречь, не «забывай», не смягчай. Проявляй, когда ситуация касается, — действием, деталью, словом, не пересказом:\n${own.map(t => `— ${sub(t, user, n)}`).join('\n')}]`);
    }
    const pairs = pairRules(d, people, { era, skipNsfw }).map(i => ({ who: i.who, t: i.t }));
    for (const h of extra) if (arr(h.who).length > 1 && h.who.every(w => people.some(n => sameName(n, w)))) pairs.push({ who: h.who, t: h.t });
    const byPair = new Map();
    for (const p of pairs) { const k = p.who.map(w => short(w)).sort().join(' × '); if (!byPair.has(k)) byPair.set(k, []); byPair.get(k).push(p.t); }
    for (const [k, list] of byPair) out.push(`[ПРАВИЛА ПАРЫ ${k} (Шкаф) — так у них заведено:\n${list.map(t => `— ${sub(t, user, k)}`).join('\n')}]`);
    return out.join('\n');
}

/** Для OOC-радара Life: надетое человека одной строкой. */
export function rulesText(d, name, o = {}) {
    return rulesFor(d, name, o).map(i => `— ${i.t}`).join('\n');
}

// ───────────── «сработал» ─────────────

export const USED_RULE = `
sk — Шкаф: какие хэды из списка ниже в этом посте реально проявились (действием, словом, деталью): {"used":["id", …]}. Только явное; нет — [].`;

export function usedInput(d, names, { era = '' } = {}) {
    const list = d.items.filter(i => i.worn && !i.conflict && eraOk(i, era) && names.some(n => hasWho(i, n)));
    if (!list.length) return '';
    return `Шкаф — надетые хэды (для поля sk):\n${list.map(i => `${i.id} — ${str(i.t, 200)}`).join('\n')}`;
}
export function applyUsed(d, j, mes) {
    const ids = arr(j?.sk?.used).map(x => str(x));
    let n = 0;
    for (const id of ids) { const it = d.items.find(i => i.id === id); if (it) { it.used++; it.lastUsed = mes; n++; } }
    return n;
}

// ───────────── полароид ─────────────

export function polaroidPrompt(item, names, { year = 2024, user = '' } = {}) {
    const people = names.length ? `People in frame: ${names.map((n, i) => `${short(n)} — the person from reference image ${i + 1} (keep the face exactly)`).join('; ')}.` : '';
    return `Illustrate this little truth about them (Russian): «${sub(item.t, user, names[0] || '')}»
${people}
Setting: ${year < 1950 ? 'the 1940s, period-accurate clothes and interiors' : `present day, ${year}`}. A candid, intimate everyday moment; warm natural light.
Style: oil painting, semi-realism — living faces, visible brush strokes in hair, skin and fabric, soft edges without outlines, warm muted palette; shown as an instant polaroid photo with a white border, slightly tilted. Square framing. No text, no letters, no captions.`;
}

// ───────────── Life → Шкаф ─────────────

/** Хэд Life (pair.hc) — в шкаф копией (на все чаты). */
export function fromLife(d, h, { era = '' } = {}) {
    if (!txt(h?.t)) return null;
    const have = d.items.find(i => i.life === h.id || similar(i.t, h.t) >= 0.8);
    if (have) return have;
    const it = fixItem({ t: h.t, who: arr(h.who), sec: 'small', eras: [], worn: !h.off, src: { type: h.src === 'dom' ? 'dom' : 'life' }, life: h.id, img: h.img || '' });
    d.items.push(it);
    return it;
}

// ✦ Шкаф — хранение. Хэды и подборки — файлом на сервере (/user/files/shkaf.json), а не в settings.json: тот у неё и так
// тяжёлый (~5 МБ) и пишется целиком на каждый чих. Страховка — копия в localStorage этого браузера и .bak на сервере.

import { fixData, emptyData } from './core.js';

const ctx = () => SillyTavern.getContext();
const LS = 'shkaf_backup_v1';

let data = emptyData();
let loaded = false;
let loading = null;
let timer = 0;
let dirty = false;
let saves = 0;
let fileName = 'shkaf.json';
let onFail = null;

export const get = () => data;
export const isReady = () => loaded;
export function setFailHandler(fn) { onFail = fn; }

function fromLocal() {
    try { const v = localStorage.getItem(LS); return v ? JSON.parse(v) : null; } catch { return null; }
}

export function load(file = fileName) {
    fileName = file || fileName;
    if (loading) return loading;
    loading = (async () => {
        try {
            const r = await fetch(`/user/files/${fileName}?t=${Date.now()}`, { cache: 'no-store' });
            if (r.ok) data = fixData(await r.json());
            else data = fixData(fromLocal() || emptyData());
        } catch (e) {
            console.warn('[Шкаф] загрузка', e);
            data = fixData(fromLocal() || emptyData());
        }
        loaded = true;
        return data;
    })();
    return loading;
}

function b64(s) {
    const bytes = new TextEncoder().encode(s);
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(bin);
}

async function upload(name, json) {
    const r = await fetch('/api/files/upload', { method: 'POST', headers: ctx().getRequestHeaders(), body: JSON.stringify({ name, data: b64(json) }) });
    if (!r.ok) throw new Error(`сервер ответил ${r.status}`);
}

export async function flush() {
    if (!dirty || !loaded) return;
    dirty = false;
    data.at = Date.now();
    const json = JSON.stringify(data);
    try { localStorage.setItem(LS, json); } catch { /* места нет — не страшно */ }
    try {
        await upload(fileName, json);
        if (++saves % 15 === 1) upload(fileName.replace(/\.json$/, '.bak.json'), json).catch(() => { /* */ });
    } catch (e) {
        dirty = true;
        console.warn('[Шкаф] запись', e);
        onFail?.(e);
    }
}

/** Записать (с задержкой, пачкой). now — сразу. */
export function save(now = false) {
    dirty = true;
    clearTimeout(timer);
    timer = setTimeout(() => { flush(); }, now ? 0 : 800);
}

/** Для тестов и стенда. */
export function _set(d) { data = fixData(d); loaded = true; }

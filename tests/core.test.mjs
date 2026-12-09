// node --test tests/*.test.mjs — ядро Шкафа без таверны.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../core.js';

const people = ['Hedy Barlow', 'Bucky Barnes', 'Natasha Romanoff'];

test('разбор: мусор отброшен, ты → {{user}}, разделы и эпохи', () => {
    const j = { name: 'Баки зимой', sec: 'life', who: ['Bucky'], items: [
        { t: 'Баки всегда греет руки {{user}} своими, когда идёт снег.', orig: 'Bucky always warms your hands', who: ['Bucky'], sec: 'love', eras: [] },
        { t: '', who: [] },
        { t: 'Он щёлкает пальцами металлической руки, когда нервничает (Y/N) замечает.', who: ['Bucky Barnes'], sec: 'habit', eras: ['2014', '2024'] },
    ] };
    const p = C.parseImport(j);
    assert.equal(p.items.length, 2);
    assert.equal(p.items[1].sec, 'habit');
    assert.equal(C.userize(p.items[1].t).includes('{{user}}'), true);
});

test('раскладка как в Гардеробе: дубль берётся, спор и 18+ не надеваются', () => {
    const d = C.emptyData();
    const old = C.fixItem({ id: 'h1', t: 'Баки всегда греет руки {{user}} своими, когда идёт снег', who: ['Bucky Barnes'], worn: true });
    d.items.push(old);
    const set = C.fixSet({ pending: true, src: { type: 'img', img: '/user/images/x.jpg' } });
    d.sets.push(set);
    const parsed = C.parseImport({ name: 'Баки зимой', sec: 'life', who: ['Bucky'], items: [
        { t: 'Баки греет руки {{user}} своими, когда идёт снег', who: ['Bucky'] },
        { t: 'Баки не пьёт кофе', who: ['Bucky'], conflict: { why: 'в каноне он варит ей кофе по утрам', fix: 'Баки сам кофе не пьёт, но варит ей по утрам' } },
        { t: 'В постели Баки любит, когда она ведёт', who: ['Bucky'], nsfw: true, kind: 'kink', kname: 'ведёт она' },
        { t: 'Баки читает про полярников вслух', who: ['Bucky'] },
    ] });
    const r = C.linkItems(d, set, parsed, { people });
    assert.deepEqual([r.added, r.linked, r.conflicts, r.nsfw.length], [3, 1, 1, 1]);
    assert.equal(set.pending, false);
    assert.deepEqual(set.who, ['Bucky Barnes'], '«Bucky» → имя из чата');
    assert.equal(set.items[0], 'h1', 'та же вещь — не дублирует');
    const conflicted = d.items.find(i => i.conflict);
    assert.equal(conflicted.worn, false);
    assert.equal(d.items.find(i => i.nsfw).worn, false);
    assert.equal(d.items.find(i => /полярников/.test(i.t)).worn, true);
    assert.equal(C.wearSet(d, set.id, true), 1, 'спорное без force не надевается; 18+ — надевается руками');
    assert.equal(d.items.find(i => i.conflict).worn, false);
    assert.equal(C.wearSet(d, set.id, true, { force: true }) >= 1, true);
    C.resolveConflict(conflicted, 'fix');
    assert.equal(conflicted.t, 'Баки сам кофе не пьёт, но варит ей по утрам');
    assert.equal(conflicted.conflict, null);
});

test('правила: целиком, по людям и парам, эпохи, {{user}} подставлен', () => {
    const d = C.emptyData();
    const long = 'Баки '.concat('очень '.repeat(200), 'любит тишину по утрам.');
    d.items.push(C.fixItem({ t: long, who: ['Bucky Barnes'], worn: true }));
    d.items.push(C.fixItem({ t: 'Щёлкает пальцами металлической руки', who: ['Bucky Barnes'], worn: true, eras: ['2014', '2024'] }));
    d.items.push(C.fixItem({ t: 'Целует {{user}} в висок, когда она работает', who: ['Bucky Barnes', 'Hedy Barlow'], worn: true }));
    d.items.push(C.fixItem({ t: 'Хеди любит плюшевые игрушки', who: ['Hedy Barlow'], worn: true }));
    d.items.push(C.fixItem({ t: 'снято', who: ['Bucky Barnes'], worn: false }));
    const r24 = C.buildRules(d, { people: ['Hedy Barlow', 'Bucky Barnes'], user: 'Hedy Barlow', era: '2024' });
    assert.match(r24, /ЖЁСТКИЕ ПРАВИЛА ПЕРСОНАЖА — Bucky/);
    assert.ok(r24.includes(long), 'без обрезки');
    assert.match(r24, /металлической руки/);
    assert.match(r24, /ПРАВИЛА ПАРЫ Bucky × Hedy/);
    assert.match(r24, /в висок, когда она работает/);
    assert.match(r24, /Целует Hedy в висок/);
    assert.match(r24, /ПРАВДА О HEDY/);
    assert.doesNotMatch(r24, /снято/);
    const r43 = C.buildRules(d, { people: ['Hedy Barlow', 'Bucky Barnes'], user: 'Hedy Barlow', era: '1943' });
    assert.doesNotMatch(r43, /металлической руки/, 'в сороковых руки нет');
    const solo = C.buildRules(d, { people: ['Bucky Barnes', 'Natasha Romanoff'], user: 'Hedy Barlow', era: '2024' });
    assert.doesNotMatch(solo, /ПРАВИЛА ПАРЫ/, 'Хеди нет в сцене — парное не шлём');
});

test('хэды Life: подмешиваются, пока не в шкафу; копия не дублирует', () => {
    const d = C.emptyData();
    const lifeHc = [{ id: 'h7', who: ['Bucky Barnes'], t: 'Баки всегда садится лицом к двери' }, { id: 'h8', who: ['Bucky Barnes'], t: 'придержан', off: true }];
    let r = C.buildRules(d, { people: ['Bucky Barnes'], user: 'Hedy Barlow', lifeHc });
    assert.match(r, /лицом к двери/);
    assert.doesNotMatch(r, /придержан/);
    const it = C.fromLife(d, lifeHc[0]);
    assert.equal(C.fromLife(d, lifeHc[0]), it);
    r = C.buildRules(d, { people: ['Bucky Barnes'], user: 'Hedy Barlow', lifeHc });
    assert.equal((r.match(/лицом к двери/g) || []).length, 1, 'не дважды');
});

test('«сработал» и вход для Летописца', () => {
    const d = C.emptyData();
    const a = C.fixItem({ id: 'a', t: 'греет руки', who: ['Bucky Barnes'], worn: true });
    d.items.push(a);
    assert.match(C.usedInput(d, ['Bucky Barnes']), /a — греет руки/);
    assert.equal(C.usedInput(d, ['Natasha Romanoff']), '');
    assert.equal(C.applyUsed(d, { sk: { used: ['a', 'zzz'] } }, 12), 1);
    assert.equal(a.used, 1);
    assert.equal(a.lastUsed, 12);
});

test('18+ можно не слать, если их ведёт Будуар', () => {
    const d = C.emptyData();
    d.items.push(C.fixItem({ t: 'в постели любит, когда она ведёт', who: ['Bucky Barnes'], worn: true, nsfw: true }));
    assert.match(C.buildRules(d, { people: ['Bucky Barnes'], user: 'Hedy' }), /когда она ведёт/);
    assert.equal(C.buildRules(d, { people: ['Bucky Barnes'], user: 'Hedy', skipNsfw: true }), '');
});

test('данные чинятся: битые подборки и хэды отбрасываются, ссылки чистятся', () => {
    const d = C.fixData({ items: [{ id: 'x', t: 'ok', who: ['A'] }, { t: '' }, null], sets: [{ id: 's', items: ['x', 'nope'] }, null] });
    assert.equal(d.items.length, 1);
    assert.deepEqual(d.sets[0].items, ['x']);
});

test('вход разбора: люди, эпохи, канон, уже в шкафу', () => {
    const t = C.importInput({ people, user: 'Hedy Barlow', era: '2024', eras: [{ id: '1943', label: 'Сороковые', from: '1943', to: '1945' }, { id: '2024', label: 'Сейчас', from: '2024' }], canon: 'КАНОН', existing: [{ id: 'h1', t: 'старый хэд' }], text: 'Bucky would…', hasImg: true, who: 'Bucky Barnes' });
    assert.match(t, /\{\{user\}\} — это Hedy Barlow/);
    assert.match(t, /1943 — Сороковые \(1943–1945\)/);
    assert.match(t, /Сейчас чат в эпохе 2024/);
    assert.match(t, /h1 — старый хэд/);
    assert.match(t, /на картинке/);
    assert.match(C.importSystem(), /\{\{user\}\}/);
});

test('0.1.1: превью обложки живёт в подборке (айфону не тянуть полный скрин)', () => {
    const s = C.fixSet({ pending: true, src: { type: 'img', img: '/user/images/shkaf/a.jpg' }, img: '/user/images/shkaf/a.jpg', thumb: '/user/images/shkaf/a_mini.jpg' });
    assert.equal(s.thumb, '/user/images/shkaf/a_mini.jpg');
    const d = C.fixData({ items: [], sets: [s] });
    assert.equal(d.sets[0].thumb, '/user/images/shkaf/a_mini.jpg');
    assert.equal(C.fixSet({ src: { type: 'text', text: 'x' } }).thumb, '');
});

test('0.1.1: попытки разбора переживают перезагрузку', () => {
    const s = C.fixSet({ pending: true, tries: 2, src: { type: 'img', img: '/a.jpg' } });
    assert.equal(s.tries, 2);
    assert.equal(C.fixSet({ src: { type: 'text', text: 'x' } }).tries, 0);
});

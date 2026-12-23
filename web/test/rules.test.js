import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, act, hotspots, exitOpen, serialize, restore } from '../src/rules.js';
import { SCENES, NOTES, DIALOGUE } from '../src/story.js';

const run = (state, ...actions) => actions.reduce((s, a) => act(s, a).state, state);
const read = id => [{ type: 'open', id }, { type: 'close' }];
const ids = s => hotspots(s).map(h => h.id).sort();
const hits = Array(5).fill({ type: 'hit' });

const atLiving = () => run(newGame(), ...hits, { type: 'exit' });
const atBath = () => run(atLiving(), ...read('july'), ...read('august'), ...read('portrait'), { type: 'exit' });
const atBedroom = () => run(atBath(), ...read('sept15'), ...read('sept18'), ...read('bloodnote'), { type: 'exit' });
const atBalcony = () => run(atBedroom(), ...read('diary'), ...read('threat'), ...read('key'), { type: 'exit' });

test('the door needs five hits before it opens', () => {
  const four = run(newGame(), ...hits.slice(1));
  assert.equal(exitOpen(four), false);
  assert.equal(act(four, { type: 'exit' }).state.scene, 'door');
  const last = act(four, { type: 'hit' });
  assert.deepEqual(last.events, ['door-broken']);
  assert.equal(act(last.state, { type: 'hit' }).state.hits, 5);
  assert.equal(act(last.state, { type: 'exit' }).state.scene, 'living');
});

test('a full playthrough reaches the ending', () => {
  let s = atBalcony();
  assert.equal(s.scene, 'balcony');
  const symbols = ids(s);
  assert.equal(symbols.length, 6);
  for (const id of symbols.reverse()) s = run(s, { type: 'symbol', id });
  assert.equal(s.scene, 'scare');
  s = run(s, { type: 'advance' });
  assert.equal(s.scene, 'porch');
  s = run(s, { type: 'exit' });
  assert.equal(s.scene, 'ending');
});

test('living room clues can be read in any order, and all are required', () => {
  let s = atLiving();
  assert.deepEqual(ids(s), ['august', 'july', 'portrait']);
  s = run(s, ...read('portrait'), ...read('july'));
  assert.equal(exitOpen(s), false);
  assert.equal(act(s, { type: 'exit' }).state.scene, 'living');
  assert.equal(exitOpen(run(s, ...read('august'))), true);
});

test('bathroom clues appear one after another and change the room', () => {
  let s = atBath();
  assert.deepEqual(ids(s), ['sept15']);
  assert.equal(act(s, { type: 'open', id: 'bloodnote' }).state.open, null);
  s = run(s, { type: 'open', id: 'sept15' });
  const shut = act(s, { type: 'close' });
  assert.ok(shut.events.includes('blood'));
  assert.deepEqual(ids(shut.state), ['sept15', 'sept18']);
  const shut2 = act(run(shut.state, { type: 'open', id: 'sept18' }), { type: 'close' });
  assert.ok(shut2.events.includes('help'));
  assert.ok(ids(shut2.state).includes('bloodnote'));
});

test('re-reading a clue does not replay its scare', () => {
  const s = run(atBath(), ...read('sept15'), { type: 'open', id: 'sept15' });
  assert.deepEqual(act(s, { type: 'close' }).events, ['close']);
});

test('the key appears after both bedroom clues and is needed to leave', () => {
  let s = run(atBedroom(), ...read('diary'));
  assert.ok(!ids(s).includes('key'));
  s = run(s, ...read('threat'));
  assert.ok(ids(s).includes('key'));
  assert.equal(exitOpen(s), false);
  assert.equal(exitOpen(run(s, ...read('key'))), true);
});

test('touching the same symbol twice counts once', () => {
  const s = run(atBalcony(), { type: 'symbol', id: 'left-top' }, { type: 'symbol', id: 'left-top' });
  assert.deepEqual(s.symbols, ['left-top']);
});

test('illegal actions change nothing', () => {
  const s = atLiving();
  for (const a of [{ type: 'hit' }, { type: 'close' }, { type: 'advance' }, { type: 'symbol', id: 'left-top' },
    { type: 'open', id: 'nope' }, { type: 'open' }, { type: 'nonsense' }]) {
    const r = act(s, a);
    assert.equal(r.state, s);
    assert.deepEqual(r.events, []);
  }
  const open = run(s, { type: 'open', id: 'july' });
  assert.equal(act(open, { type: 'open', id: 'august' }).state, open);
  assert.equal(act(open, { type: 'exit' }).state, open);
});

test('saves round-trip, and an open note comes back unread', () => {
  const s = run(atLiving(), ...read('july'));
  assert.deepEqual(restore(serialize(s)), s);
  const back = restore(serialize(run(s, { type: 'open', id: 'august' })));
  assert.equal(back.open, null);
  assert.ok(!back.read.includes('august'));
});

test('a save made during the scare still leads to the ending', () => {
  let s = atBalcony();
  for (const id of ids(s)) s = run(s, { type: 'symbol', id });
  const back = restore(serialize(s));
  assert.equal(run(back, { type: 'advance' }, { type: 'exit' }).scene, 'ending');
});

test('damaged saves are treated as no save', () => {
  const good = JSON.parse(serialize(atLiving()));
  for (const bad of [null, '', '{', 'null', '[]', '42', JSON.stringify({ ...good, version: 99 }),
    JSON.stringify({ ...good, scene: 'attic' }), JSON.stringify({ ...good, read: 'july' }),
    JSON.stringify({ ...good, read: ['bogus'] }), JSON.stringify({ ...good, hits: -3 }),
    JSON.stringify({ ...good, symbols: ['bogus'] })]) {
    assert.equal(restore(bad), null, String(bad));
  }
});

test('every clue has something to show and sits inside the picture', () => {
  for (const scene of Object.values(SCENES)) for (const h of scene.hotspots ?? []) {
    if (!h.symbol) assert.ok(NOTES[h.id], h.id);
    assert.ok(h.x > 0 && h.x < 1280 && h.y > 0 && h.y < 720, h.id);
  }
  assert.ok(DIALOGUE.length >= 12);
});

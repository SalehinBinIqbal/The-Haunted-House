// Turns what the rules say happened into light, movement and sound.
import { newGame, act, hotspots, exitOpen, serialize, restore, HITS_TO_BREAK } from './rules.js';
import { SCENES, DIALOGUE } from './story.js';
import { Renderer, PHOTOS, drawFigure } from './renderer.js';
import { Effects } from './effects.js';
import { Sound } from './audio.js';
import { ui, el } from './ui.js';

const $ = id => document.getElementById(id);
const stage = $('stage'), sound = new Sound();
const SAVE = 'haunted-house-save', PREFS = 'haunted-house-settings';
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* private mode */ } },
};
const prefs = { volume: .8, calm: matchMedia('(prefers-reduced-motion: reduce)').matches };
try { const p = JSON.parse(store.get(PREFS)); if (typeof p?.volume === 'number') prefs.volume = Math.min(1, Math.max(0, p.volume)); if (typeof p?.calm === 'boolean') prefs.calm = p.calm; } catch { /* defaults */ }
const savePrefs = () => store.set(PREFS, JSON.stringify(prefs));
sound.volume = prefs.volume;

let renderer, effects, state = null, mode = 'boot', paused = false;
let fade = 0, fadeTo = 0, fadeRate = 1.5, light = [640, 360], aim = [640, 360], sway = [0, 0], idle = 0;
let shake = 0, flicker = 0, strikes = [], glimpse = null, stopScare = null;

// ---- timing: everything scheduled belongs to the current scene and dies with it
let jobs = [];
const later = (s, fn) => jobs.push({ t: s, fn });
const wait = s => new Promise(done => later(s, done));
const cancelAll = () => { jobs = []; };
const fadeOut = (s = .7) => { fadeTo = 0; fadeRate = 1 / s; return wait(s); };
const fadeIn = (s = 1.4) => { fadeTo = 1; fadeRate = 1 / s; };

function clearStage() {
  cancelAll(); ui.hide(); ui.spots([]); ui.exit(null); ui.hint(); ui.tools(false); ui.cursor('torch');
  sound.heartbeat(0); effects.clear(); renderer.reset();
  strikes = []; glimpse = null; shake = 0; flicker = 0; idle = 0; paused = false;
  stopScare?.(); stopScare = null;
}

// ---- lightning and scares
function lightning(level = 1) {
  const pan = Math.random() * 2 - 1;
  strikes = prefs.calm ? [[0, .5 * level, 1.2]] : [[0, 1.5 * level, .12], [.17, .5 * level, .08], [.3, 1.9 * level, .5]];
  strikes = strikes.map(([at, v, d]) => ({ at, v, d }));
  later(.5 + Math.random() * .8, () => sound.fx('thunder', { pan, level: .8 }));
}
const jolt = v => { shake = prefs.calm ? 0 : Math.max(shake, v); };
const blink = s => { flicker = s; };

// Show Lilith for a moment. `rect` is where she stands in the photo.
function appear(g, seconds) {
  glimpse = { ...g, left: seconds, alpha: 0 };
}
const AT_WINDOW = { rect: [502, 424, 26, 56], depth: .6 }; // upstairs, seen from outside
const lightWindow = () => { renderer.fx.glow = { rect: [499, 420, 31, 60], power: 0 }; };
const GLIMPSES = {
  living: () => { appear({ rect: [418, 22, 78, 156], clip: [399, 8, 115, 115], depth: .5 }, 2.6); sound.fx('breath', { pan: -.4 }); sound.fx('sting', { pan: -.4, level: .35 }); blink(.5); },
  bedroom: () => { appear({ rect: [888, 118, 108, 216], depth: .26, shy: true }, 9); sound.fx('whisper', { pan: .6 }); blink(.5); },
};

// ---- now and then the house makes a noise of its own
const NOISES = {
  menu: [['thunder', 16, 34]],
  talk: [['steps', 20, 40]],
  door: [['creak', 9, 18], ['whisper', 20, 34]],
  living: [['clock', 1, 1], ['creak', 8, 17], ['steps', 13, 26], ['whisper', 24, 45]],
  bath: [['drip', 1.4, 4.5], ['pipe', 11, 22], ['steps', 22, 38], ['whisper', 26, 44]],
  bedroom: [['creak', 7, 15], ['breath', 13, 26], ['whisper', 12, 24], ['steps', 18, 34]],
  balcony: [['creak', 9, 16], ['whisper', 9, 20]],
};
const QUIET = { menu: .45, clock: .35, drip: .8, whisper: .4, steps: .6, creak: .5 };
function haunt(name) {
  for (const [fx, min, max] of NOISES[name] ?? []) {
    const again = () => later(min + Math.random() * (max - min), () => {
      if (name === 'menu') lightning(.5); else sound.fx(fx, { level: QUIET[fx] ?? .6 });
      if (fx === 'creak' && Math.random() < .35) blink(.35);
      again();
    });
    again();
  }
}

// ---- screens before the game
async function boot() {
  $('splash').hidden = false;
  try {
    const photos = {};
    const load = (name, tries = 2) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i);
      i.onerror = () => tries ? ok(load(name, tries - 1)) : no(new Error(`missing ${name}`)); i.src = `assets/img/${name}.webp`; });
    sound.preload();
    renderer = new Renderer($('scene'), drawFigure());
    const [list] = await Promise.all([Promise.all([...PHOTOS, 'key'].map(n => load(n))), new Promise(r => setTimeout(r, 2200))]);
    [...PHOTOS, 'key'].forEach((n, i) => { photos[n] = list[i]; });
    renderer.photos = photos;
    effects = new Effects($('overlay'), renderer);
  } catch (e) {
    console.error(e);
    $('splash').replaceChildren(el('p', { className: 'small', textContent: e.message === 'no-webgl2'
      ? 'This game needs WebGL 2. Please update your browser or turn on hardware acceleration.'
      : 'The house would not load. Check your connection and refresh the page.' }));
    return;
  }
  resize(); requestAnimationFrame(frame);
  ui.hide('splash'); ui.show('warning');
  $('enter').onclick = () => { sound.unlock().catch(console.error); menu(); };
  $('enter').focus({ preventScroll: true });
}

function menu() {
  clearStage(); state = null; mode = 'menu';
  renderer.show('house'); fade = 0; fadeIn(2.5);
  sound.ambience(null); sound.music('menu'); haunt('menu');
  const saved = restore(store.get(SAVE));
  ui.menu([
    ['Start', talk],
    ['Continue', () => play(saved), !saved],
    ['How to play', () => ui.panel('How to play', [
      el('p', { textContent: 'Point and click your way through the house to uncover what really happened to this family.' }),
      el('p', { textContent: 'Your cursor is a flashlight. Clues glint when the light finds them. On a phone, drag to move the light and tap a glint.' }),
      el('p', { textContent: 'Esc pauses. The game saves itself. Once you leave a room, there is no turning back.' }),
      el('p', { className: 'red', textContent: 'Best played alone, late at night, in the dark, with headphones on.' })], [['Back', backToMenu]])],
    ['Credits', () => { renderer.show('graves'); ui.panel('iBoTs', ['Ahammed Tarik Aziz', 'Salehin Bin Iqbal', 'Syed Mohibul Alam']
      .map(n => el('p', { className: 'red', textContent: n })), [['Back', backToMenu]]); }],
    ['Settings', () => ui.panel('Settings', settings(), [['Back', backToMenu]])],
  ]);
}
const backToMenu = () => { ui.hide('panel'); renderer.show('house'); $('menu').querySelector('button').focus({ preventScroll: true }); };
const settings = () => [
  ui.slider('Volume', prefs.volume, v => { prefs.volume = v; sound.setVolume(v); savePrefs(); }),
  ui.toggle('Reduced flashing', 'Softer lightning, no shaking', prefs.calm, v => { prefs.calm = v; savePrefs(); }),
];

function talk() {
  clearStage(); mode = 'talk';
  renderer.show('house'); renderer.fx.zoom = 1.12; fade = 0; fadeIn(2);
  sound.music('convo'); haunt('talk');
  let i = -1, chars = 0, line, typing;
  const text = el('p'), who = el('h2'), next = el('button', { className: 'next', ariaLabel: 'Next line', onclick: () => step() });
  const skip = el('button', { className: 'skip', textContent: 'Skip conversation', onclick: () => decide() });
  const live = el('p', { className: 'sr' }); live.setAttribute('aria-live', 'polite');
  const more = el('div', { className: 'more' }, el('span'));
  more.setAttribute('aria-hidden', 'true');
  more.insertAdjacentHTML('beforeend', '<svg viewBox="0 0 32 32"><circle cx="16" cy="16" r="14.5"/><path d="M9.5 16h12M16.5 10.5 22 16l-5.5 5.5"/></svg>');
  const ready = on => more.classList.toggle('ready', on);
  text.setAttribute('aria-hidden', 'true');
  ui.show('talk', [next, el('div', { className: 'speech' }, who, text, live, more), skip]);
  next.focus({ preventScroll: true });
  function type(run) {
    if (run !== typing) return;
    text.textContent = line.slice(0, ++chars);
    if (chars % 3 === 0) sound.fx('type');
    if (chars < line.length) later(/[.…?!]/.test(line[chars - 1]) ? .16 : .028, () => type(run)); else ready(true);
  }
  function step() {
    if (i >= 0 && chars < line.length) { chars = line.length; typing = null; text.textContent = line; ready(true); return; }
    if (++i >= DIALOGUE.length) return decide();
    const [name, words, cue] = DIALOGUE[i];
    who.textContent = name; who.className = name === 'Stranger' ? 'red' : '';
    line = words; chars = 0; ready(false);
    more.firstChild.textContent = i === 0 ? 'Click to continue' : ''; live.textContent = `${name}: ${words}`;
    type(typing = {});
    if (cue === 'girl') { // a light comes on upstairs, and someone is standing in it
      lightWindow();
      later(2.5, () => { sound.fx('sting', { level: .2 }); appear(AT_WINDOW, 5.5); });
    } else if (renderer.fx.glow) renderer.fx.glow.off = true;
  }
  step();
}

function decide() {
  cancelAll(); mode = 'decide'; ui.hide('talk');
  ui.panel('Want to investigate?', [], [['Yes', () => { state = newGame(); play(state); }], ['No', async () => {
    ui.hide(); await fadeOut(); ui.card('Game over'); sound.fx('sting', { level: .4 }); await wait(2.6); menu();
  }]]);
}

// ---- the game itself
function play(from) {
  state = from; store.set(SAVE, serialize(state)); enterScene();
}
function dispatch(action) {
  const { state: next, events } = act(state, action);
  if (next === state) return events;
  state = next; store.set(SAVE, serialize(state));
  return events;
}

async function enterScene() {
  const scene = state.scene, info = SCENES[scene];
  const wasVisible = mode !== 'boot' && fade > 0;
  cancelAll(); ui.spots([]); ui.exit(null); ui.hint(); ui.tools(false); ui.hide(); mode = 'moving';
  if (wasVisible) await fadeOut(.8);
  clearStage(); mode = 'moving'; fade = 0; fadeTo = 0;
  if (scene === 'scare') return scareScene();
  if (scene === 'porch') return porchScene();
  if (scene === 'ending') return endingScene();

  sound.music(null);
  sound.ambience(scene === 'balcony' ? 'rain' : 'insects', scene === 'door' ? 1.3 : .7);
  ui.card(info.title); sound.fx(scene === 'door' ? 'walk' : 'door');
  await wait(2.3); ui.hide('card'); await wait(.4);
  mode = 'room';
  renderer.show(scene === 'door' && state.hits < HITS_TO_BREAK ? 'planks' : scene);
  if (scene === 'bath') {
    renderer.fx.blood = state.read.includes('sept15') ? 1 : 0;
    renderer.fx.help = state.read.includes('sept18') ? 1 : 0;
  }
  if (scene === 'door') for (let i = 0; i < state.hits && state.hits < HITS_TO_BREAK; i++) effects.crack(680 + i * 45, 225 + (i % 3) * 50);
  fadeIn(); haunt(scene); ui.tools(true);
  if (scene === 'bedroom') sound.heartbeat(56);
  if (scene === 'balcony') { sound.heartbeat(64); later(2, storm); }
  refresh();
}

const NAMES = { july: 'A page on the sofa', august: 'A page on the side table', portrait: 'A framed picture', sept15: 'A page on the shelf',
  sept18: 'A page by the vent', bloodnote: 'Something floating in the tub', threat: 'A torn page on the bed', diary: 'A diary on the shelf', key: 'A key on the stool' };

function refresh() {
  if (mode !== 'room') return;
  const focused = document.activeElement?.dataset?.id;
  const list = state.scene === 'door'
    ? (state.hits < HITS_TO_BREAK ? [{ id: 'planks', x: 745, y: 275, w: 420, h: 230, label: 'Strike the planks' }] : [])
    : hotspots(state).filter(h => !state.symbols.includes(h.id)).map((h, i) => ({ ...h, label: h.symbol ? `Door panel ${i + 1}` : NAMES[h.id] }));
  ui.spots(list, pick, h => { aim = [h.x, h.y]; });
  if (focused) $('spots').querySelector(`[data-id="${focused}"]`)?.focus({ preventScroll: true });
  ui.cursor(state.scene === 'door' && state.hits < HITS_TO_BREAK ? 'hammer' : 'torch');
  ui.exit(exitOpen(state) ? SCENES[state.scene].exit : null, () => { if (dispatch({ type: 'exit' }).length) { sound.fx('walk'); enterScene(); } });
  ui.hint({ door: state.hits ? '' : 'The door is boarded up. Break the planks.',
    living: state.read.length ? '' : 'Search the room with your light.',
    balcony: state.symbols.length ? '' : 'Those doors… like the ones in her diary.' }[state.scene] ?? '');
}

function pick(h, e) {
  if (mode !== 'room' || paused || state.open) return;
  idle = 0;
  if (h.id === 'planks') return strike(e);
  if (h.symbol) return touchSymbol(h);
  if (!dispatch({ type: 'open', id: h.id }).length) return;
  sound.fx(h.id === 'key' ? 'key' : 'paper', { pan: 0 });
  ui.exit(null); ui.hint(); ui.tools(false);
  ui.note(h.id, putDown);
}

function putDown() {
  const events = dispatch({ type: 'close' });
  if (!events.length) return;
  ui.hide('note'); ui.tools(true); sound.fx('paper', { pan: 0 });
  for (const e of events) {
    if (e === 'glimpse') later(.5, GLIMPSES[state.scene]);
    if (e === 'blood') { sound.clip('scare3', { level: .8 }); blink(1); renderer.fx.bleeding = true; later(.8, () => sound.fx('pour', { pan: .3 })); later(3, () => sound.fx('pipe', { pan: .3 })); }
    if (e === 'help') { sound.clip('scare2', { level: .8 }); blink(1.4); jolt(.5); later(.8, () => { renderer.fx.writing = true; sound.fx('scratch', { pan: .3 }); }); }
    if (e === 'exit-open') sound.fx('creak', { pan: .8, level: .6 });
  }
  refresh();
}

function strike(e) {
  const [x, y] = e.detail > 0 ? toStage(e) : [640 + Math.random() * 200, 275]; // detail is 0 from the keyboard
  const [event] = dispatch({ type: 'hit' });
  if (!event) return;
  $('hammer').classList.remove('swing'); void $('hammer').offsetWidth; $('hammer').classList.add('swing');
  const pan = (x - 640) / 1000;
  sound.clip('hit', { pan, level: .9, rate: .9 + Math.random() * .2 }); sound.fx('wood');
  effects.crack(x, y); jolt(.6);
  if (event === 'door-broken') {
    sound.clip('break', { level: 1.1 }); jolt(1.3); effects.shatter(renderer.photos.planks); renderer.show('door');
    later(1.2, () => sound.fx('whisper', { pan: 0, level: .5 }));
  }
  refresh();
}

function touchSymbol(h) {
  const events = dispatch({ type: 'symbol', id: h.id });
  if (!events.length) return;
  const n = state.symbols.length, pan = (h.x - 640) / 500;
  sound.fx('burn', { pan }); jolt(.25);
  sound.heartbeat(64 + n * 14);
  if (n === 3) { appear({ rect: [622, 236, 92, 214], depth: .12 }, 2.2); lightning(1); }
  if (n === 5) { appear({ rect: [590, 230, 150, 330], depth: .45 }, 1.6); lightning(1.2); sound.fx('sting', { level: .5 }); }
  if (events.includes('enter')) { // the last one
    ui.spots([]); ui.tools(false); mode = 'moving'; lightning(1.5); blink(2);
    later(1.6, enterScene);
  } else refresh();
}
function storm() { lightning(.8); later(9 + Math.random() * 9, storm); }

async function scareScene() {
  sound.music(null); sound.ambience(null); mode = 'scare';
  // This recording falls silent at 16 s and then screams; start it so the face lands on the scream.
  stopScare = sound.clip('scare', { offset: 6, level: 1 });
  sound.heartbeat(110);
  await wait(1.5); ui.card('What on earth is happening?!');
  await wait(4.5); ui.hide('card'); sound.heartbeat(150);
  await wait(3.2); sound.heartbeat(0);              // the silence
  await wait(1.25);
  renderer.show('scare'); renderer.fx.zoom = 1; renderer.fx.power = .4;
  mode = 'face'; face = 0;
  if (prefs.calm) fadeIn(.8); else { fade = fadeTo = 1; }
  await wait(3.4); fade = fadeTo = 0; mode = 'scare';
  stopScare(1.2);
  await wait(3); dispatch({ type: 'advance' }); enterScene();
}
let face = 0;

async function porchScene() {
  sound.music(null); sound.ambience('insects', 1.3); mode = 'moving';
  await wait(1); renderer.show('planks'); fadeIn(4); // boarded up, as if nobody had touched it
  await wait(4.5); ui.hint('The planks… they were never broken.');
  await wait(2.5); mode = 'porch'; ui.exit('Walk away', () => { if (dispatch({ type: 'exit' }).length) { sound.fx('walk'); enterScene(); } });
}

async function endingScene() {
  mode = 'ending'; store.set(SAVE, null);
  sound.ambience(null); sound.music('credits');
  await wait(.8); ui.card('Was that all my imagination?'); await wait(4); ui.hide('card'); await wait(1);
  ui.show('talk', el('button', { className: 'skip', textContent: 'Skip credits', onclick: menu }));
  for (const lines of ui.creditLines()) { ui.show('card', lines); await wait(3.4); }
  ui.hide('card'); renderer.show('house'); fadeIn(3); await wait(4.5);
  lightWindow();
  await wait(1.6); appear(AT_WINDOW, 4); await wait(4);
  await fadeOut(2); menu();
}

// ---- pause
function pause(on) {
  if (on && (mode !== 'room' || state.open)) return;
  if (!on && !paused) return;
  paused = on;
  if (on) ui.panel('Paused', settings(), [['Resume', () => pause(false)], ['Save & exit', () => { store.set(SAVE, serialize(state)); menu(); }]]);
  else { ui.hide('panel'); $('pause').focus({ preventScroll: true }); }
}

// ---- input
const toStage = e => { const b = stage.getBoundingClientRect(); return [(e.clientX - b.left) / b.width * 1280, (e.clientY - b.top) / b.height * 720]; };
for (const type of ['pointermove', 'pointerdown']) stage.addEventListener(type, e => { aim = toStage(e); });
$('pause').onclick = () => pause(true);
addEventListener('keydown', e => {
  if (e.repeat && ['Enter', ' '].includes(e.key)) return e.preventDefault();
  if (['Escape', 'End', 'Insert'].includes(e.key)) {
    if (state?.open) putDown(); else if (mode === 'menu' && ui.isOpen('panel')) backToMenu(); else pause(!paused);
  } else if (e.key.toLowerCase() === 'b') {
    if (state?.open) putDown(); else if (mode === 'menu' && ui.isOpen('panel')) backToMenu();
  } else if (mode === 'room' && !paused && !state.open && e.key.startsWith('Arrow')) {
    e.preventDefault();
    const d = 40; aim = [aim[0] + (e.key === 'ArrowRight' ? d : e.key === 'ArrowLeft' ? -d : 0), aim[1] + (e.key === 'ArrowDown' ? d : e.key === 'ArrowUp' ? -d : 0)]
      .map((v, i) => Math.max(0, Math.min(i ? 720 : 1280, v)));
  }
});
document.addEventListener('visibilitychange', () => sound.sleep(document.hidden));

function resize() {
  const b = stage.getBoundingClientRect(), k = Math.min(devicePixelRatio || 1, 2);
  const w = Math.round(Math.min(1920, Math.max(640, b.width * k)));
  for (const id of ['scene', 'overlay']) { $(id).width = w; $(id).height = Math.round(w * 9 / 16); }
}
addEventListener('resize', () => renderer && resize());

// ---- every frame
let last = 0;
function frame(ms) {
  requestAnimationFrame(frame);
  const dt = Math.min(.05, (ms - last) / 1000 || 0), time = ms / 1000; last = ms;
  tick(dt, time);
}
function tick(dt, time) {
  const fx = renderer.fx, ease = (a, b, k) => a + (b - a) * (1 - Math.exp(-k * dt));
  if (!paused) {
    for (const j of jobs) j.t -= dt;
    const due = jobs.filter(j => j.t <= 0); jobs = jobs.filter(j => j.t > 0);
    for (const j of due) j.fn();
    idle += dt;
  }
  fade += Math.sign(fadeTo - fade) * Math.min(Math.abs(fadeTo - fade), fadeRate * dt);
  light = light.map((v, i) => ease(v, aim[i] + Math.sin(time * (1.3 + i * .4)) * 4, 11));
  const want = [(aim[0] / 640 - 1) + Math.sin(time * .37) * .25, (aim[1] / 360 - 1) * .8 + Math.sin(time * .5) * .2];
  sway = sway.map((v, i) => ease(v, want[i], 3));

  flicker = Math.max(0, flicker - dt);
  const off = flicker > 0 ? (prefs.calm ? .35 : (Math.sin(time * 47) + Math.sin(time * 31) > .2 ? .9 : .06)) : 1;
  const outside = mode === 'menu' || mode === 'talk' || mode === 'decide' || mode === 'ending';
  if (mode !== 'face') fx.power = (outside ? .25 : 1) * off * (.96 + .04 * Math.sin(time * 9 + Math.sin(time * 23)));

  let flash = 0;
  for (const s of strikes) { s.at -= dt; if (s.at <= 0) { flash += s.v * Math.max(0, 1 + s.at / s.d); } }
  strikes = strikes.filter(s => s.at > -s.d);
  fx.flash = flash;

  shake = Math.max(0, shake - dt * 2.2);
  fx.shake = [(Math.random() - .5) * shake * .022, (Math.random() - .5) * shake * .022];

  if (fx.glow) { fx.glow.power = ease(fx.glow.power, fx.glow.off ? 0 : .9 + .1 * Math.sin(time * 13), 3); }
  if (glimpse) {
    glimpse.left -= dt;
    const [x, y, w, h] = glimpse.rect;
    if (glimpse.shy && glimpse.alpha > .8 && glimpse.left > .4 && Math.hypot(light[0] - x - w / 2, light[1] - y - h / 2) < 130) { glimpse.left = .25; blink(.5); sound.fx('sting', { pan: .5, level: .3 }); }
    glimpse.alpha = ease(glimpse.alpha, glimpse.left > .3 ? 1 : 0, glimpse.left > .3 ? 4 : 12);
    fx.figure = glimpse;
    if (glimpse.left < -.5) { glimpse = null; fx.figure = null; }
  }
  // The room changes quickly behind your back, slowly while you watch.
  if (fx.bleeding && !paused) { const seen = Math.hypot(light[0] - 820, light[1] - 540) < 330; fx.blood = Math.min(1, fx.blood + dt * (seen ? .09 : .3)); }
  if (fx.writing && !paused) { const seen = Math.hypot(light[0] - 790, light[1] - 320) < 330; fx.help = Math.min(1, fx.help + dt * (seen ? .22 : .4)); }
  if (mode === 'room' && state.scene === 'balcony') { const k = state.symbols.length / 6; fx.crimson = fx.crimson.map((v, i) => ease(v, [1, .02, .12][i] * k * .8, 1.2)); }
  if (mode === 'face') {
    face += dt; fx.zoom = 1 + (prefs.calm ? .06 * face : .55 * (1 - Math.exp(-face * 9)) + .09 * face);
    fx.chroma = prefs.calm ? 0 : .012 + .03 * Math.random() * Math.exp(-face);
    if (!prefs.calm) { shake = Math.max(shake, 1.5 * Math.exp(-face * .7)); fx.flash = face < .1 ? 1.5 : 0; }
  }

  renderer.draw(time, prefs.calm ? sway.map(v => v * .5) : sway, light, fade);
  const inRoom = mode === 'room';
  effects.draw(paused ? 0 : dt, time, light, { power: fade * fx.power * (inRoom ? 1 : 0),
    spots: inRoom && !state.open ? hotspots(state).filter(h => !state.symbols.includes(h.id)).map(h => ({ ...h, done: state.read.includes(h.id) })) : [],
    symbols: renderer.name === 'balcony' ? SCENES.balcony.hotspots.filter(h => state?.symbols.includes(h.id)) : [],
    key: renderer.name === 'bedroom' && hotspots(state).some(h => h.id === 'key') && !state.read.includes('key') && state.open !== 'key' ? renderer.photos.key : null,
    hint: inRoom && idle > 30 ? Math.min(1, (idle - 30) / 3) : 0 });
  $('overlay').style.opacity = fade;
  $('hammer').style.transform = `translate(${aim[0] / 12.8}cqw, ${aim[1] / 12.8}cqw)`;
}

// Handy for testing from the console on a local machine.
if (['localhost', '127.0.0.1'].includes(location.hostname)) window.game = {
  get state() { return state; }, get light() { return light; }, get mode() { return mode; }, get renderer() { return renderer; }, sound, tick,
  aim(x, y) { aim = [x, y]; light = [x, y]; }, load(s) { sound.unlock().catch(() => {}); play(s); }, appear, lightning, GLIMPSES,
};
boot();

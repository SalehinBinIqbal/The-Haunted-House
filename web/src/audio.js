// Original recordings, plus effects made on the spot from noise and tones.
const LONG = ['menu', 'convo', 'credits'];                       // streamed
const SHORT = ['insects', 'rain', 'scare', 'scare2', 'scare3', 'hit', 'break']; // decoded
const LEVEL = { menu: .7, convo: .32, credits: .7, insects: 7, rain: .8 };
// Raw noise bursts come out at wildly different strengths, so each is
// scaled to a chosen peak. Measured with an OfflineAudioContext.
const LOUD = { creak: 3.6, whisper: 3, steps: .95, walk: 1.5, door: 1.15, drip: 5, pipe: .9, pour: 1, breath: 3.4, thunder: 4.5,
  heart: 1.4, paper: 2.2, key: 3.4, type: 28, clock: 130, wood: 5, burn: 2.6, sting: 1.6, scratch: 5 };
const rnd = (a, b) => a + Math.random() * (b - a);

export class Sound {
  constructor() { this.volume = .8; this.buffers = {}; this.tracks = {}; }

  // Fetch early; decoding needs the context, which browsers only allow after a click.
  preload() {
    this.files = Object.fromEntries(SHORT.map(n => [n, fetch(`assets/audio/${n}.mp3`)
      .then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).catch(() => null)]));
  }

  // `ctx` can be an OfflineAudioContext so the levels can be measured.
  async unlock(ctx = new AudioContext()) {
    if (this.ctx) return;
    this.ctx = ctx;
    this.master = ctx.createGain(); this.master.gain.value = this.volume;
    const limit = ctx.createDynamicsCompressor();
    limit.threshold.value = -8; limit.ratio.value = 12; limit.attack.value = .002; limit.release.value = .2;
    this.master.connect(limit).connect(ctx.destination);
    this.reverb = ctx.createConvolver(); this.reverb.buffer = this.room(2.6);
    this.reverb.connect(this.master);
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    for (const n of LONG) {
      if (typeof Audio === 'undefined' || !ctx.createMediaElementSource) break;
      const el = new Audio(`assets/audio/${n}.mp3`); el.loop = true; el.preload = 'auto';
      const gain = ctx.createGain(); gain.gain.value = 0;
      ctx.createMediaElementSource(el).connect(gain).connect(this.master);
      this.tracks[n] = { el, gain };
    }
    await Promise.all(SHORT.map(async n => {
      const data = await this.files?.[n];
      if (data) this.buffers[n] = await ctx.decodeAudioData(data).catch(() => null);
    }));
    if (this.wantAmbience) this.ambience(this.wantAmbience);
  }

  room(seconds) {
    const { ctx } = this, len = seconds * ctx.sampleRate, b = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3.2 * .5; }
    return b;
  }

  setVolume(v) { this.volume = v; if (this.ctx) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, .05); }

  sleep(yes) {
    if (!this.ctx) return;
    if (yes) { this.ctx.suspend(); for (const t of Object.values(this.tracks)) t.el.pause(); }
    else { this.ctx.resume(); if (this.song) this.tracks[this.song]?.el.play().catch(() => {}); }
  }

  music(name) {
    if (!this.ctx || this.song === name) return;
    const now = this.ctx.currentTime, old = this.tracks[this.song], next = this.tracks[name];
    if (old) { old.gain.gain.setTargetAtTime(0, now, .5); setTimeout(() => { if (this.tracks[this.song] !== old) old.el.pause(); }, 2500); }
    this.song = name;
    if (next) { next.el.currentTime = 0; next.el.play().catch(() => {}); next.gain.gain.setTargetAtTime(LEVEL[name], now, .9); }
  }

  // Loops overlap their own ends, so there is no seam.
  ambience(name, level = 1) {
    this.wantAmbience = name;
    if (!this.ctx) return;
    if (this.bed) { const old = this.bed; old.gain.gain.setTargetAtTime(0, this.ctx.currentTime, .6); clearTimeout(old.timer);
      setTimeout(() => old.gain.disconnect(), 4000); this.bed = null; }
    const buffer = this.buffers[name];
    if (!buffer) return;
    const bed = this.bed = { gain: this.ctx.createGain() };
    bed.gain.gain.setValueAtTime(0, this.ctx.currentTime);
    bed.gain.gain.setTargetAtTime(LEVEL[name] * level, this.ctx.currentTime, 1.2);
    bed.gain.connect(this.master);
    const lap = 3, spin = at => {
      const s = this.ctx.createBufferSource(), g = this.ctx.createGain(), end = at + buffer.duration;
      s.buffer = buffer; s.connect(g).connect(bed.gain);
      g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(1, at + lap);
      g.gain.setValueAtTime(1, end - lap); g.gain.linearRampToValueAtTime(0, end);
      s.start(at);
      const check = () => { if (this.bed !== bed) return;
        if (this.ctx.currentTime > end - lap - 2) spin(end - lap); else bed.timer = setTimeout(check, 1000); };
      check();
    };
    spin(this.ctx.currentTime);
  }

  out(pan = 0, wet = .3, level = 1) {
    const g = this.ctx.createGain(), p = this.ctx.createStereoPanner(), w = this.ctx.createGain();
    g.gain.value = level * (this.boost ?? 1); p.pan.value = pan; w.gain.value = wet;
    g.connect(p); p.connect(this.master); p.connect(w).connect(this.reverb);
    return g;
  }

  // Play an original recording; returns a stop function.
  clip(name, { pan = 0, wet = .15, level = 1, offset = 0, rate = 1 } = {}) {
    if (!this.ctx || !this.buffers[name]) return () => {};
    const s = this.ctx.createBufferSource(), g = this.out(pan, wet, level);
    s.buffer = this.buffers[name]; s.playbackRate.value = rate; s.connect(g); s.start(0, offset);
    return (fade = .3) => g.gain.setTargetAtTime(0, this.ctx.currentTime, fade);
  }

  hiss(to, { type = 'bandpass', freq, q = 1, at = 0, dur, peak = 1, attack = .01, sweep }) {
    const c = this.ctx, t = c.currentTime + at, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise; s.loop = true; f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(freq, t); if (sweep) f.frequency.exponentialRampToValueAtTime(sweep, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + attack); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    s.connect(f).connect(g).connect(to); s.start(t, Math.random() * 2); s.stop(t + dur + .05);
  }

  tone(to, { type = 'sine', freq, end = freq, at = 0, dur, peak = 1, attack = .005 }) {
    const c = this.ctx, t = c.currentTime + at, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(end, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + attack); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    o.connect(g).connect(to); o.start(t); o.stop(t + dur + .05);
  }

  fx(name, { pan = rnd(-.8, .8), level = 1 } = {}) {
    if (!this.ctx || this.ctx.state === 'suspended') return;
    this.effect(name, pan, level);
  }

  effect(name, pan, level) {
    this.boost = LOUD[name] ?? 1;
    EFFECTS[name](this, pan, level);
    this.boost = 1;
  }

  // Beats per minute; 0 stops it.
  heartbeat(bpm) {
    clearTimeout(this.heart); this.bpm = bpm;
    const beat = () => { if (!this.bpm) return; this.fx('heart', { pan: 0 }); this.heart = setTimeout(beat, 60000 / this.bpm); };
    if (bpm) beat();
  }
}

export const EFFECTS = {
  creak(s, pan, level) { // wood slipping and sticking: a burst of clicks with a wandering rate
    const o = s.out(pan, .6, level), dur = rnd(.7, 1.6); let t = 0, rate = rnd(28, 55);
    while (t < dur) {
      const v = Math.sin(t / dur * Math.PI);
      s.hiss(o, { freq: 480 + 420 * v, q: 9, at: t, dur: .035, peak: 1.5 * v, attack: .001 });
      s.hiss(o, { freq: 1350 + 500 * v, q: 14, at: t, dur: .025, peak: .9 * v, attack: .001 });
      rate = Math.max(18, Math.min(95, rate + rnd(-9, 10))); t += 1 / rate;
    }
  },
  whisper(s, pan, level) { // breathy syllables through two moving vowels
    const o = s.out(pan, .8, level); let t = 0;
    for (let i = 0, n = 5 + Math.random() * 5; i < n; i++) {
      const d = rnd(.09, .26);
      s.hiss(o, { freq: rnd(500, 1100), sweep: rnd(500, 1100), q: 5, at: t, dur: d, peak: .55, attack: d * .4 });
      s.hiss(o, { freq: rnd(1700, 2900), sweep: rnd(1700, 2900), q: 6, at: t, dur: d, peak: .4, attack: d * .4 });
      if (Math.random() < .4) s.hiss(o, { type: 'highpass', freq: 5200, at: t + d * .7, dur: .13, peak: .09, attack: .04 });
      t += d * rnd(.8, 1.4);
    }
  },
  steps(s, pan, level) {
    const n = 3 + Math.floor(Math.random() * 3), dir = Math.random() < .5 ? -.18 : .18;
    for (let i = 0; i < n; i++) {
      const o = s.out(Math.max(-1, Math.min(1, pan + dir * i)), .5, level), at = i * .62 + rnd(0, .05);
      s.tone(o, { freq: 95, end: 42, at, dur: .16, peak: .8 });
      s.hiss(o, { type: 'lowpass', freq: 420, at, dur: .09, peak: .5 });
      s.hiss(o, { freq: 700, q: 6, at: at + .11, dur: .07, peak: .22 });
    }
  },
  walk(s) { for (let i = 0; i < 4; i++) { const o = s.out(i % 2 ? .15 : -.15, .35, .7);
    s.tone(o, { freq: 85, end: 45, at: i * .48, dur: .13, peak: .6 }); s.hiss(o, { type: 'lowpass', freq: 900, at: i * .48, dur: .08, peak: .4 }); } },
  door(s) { EFFECTS.creak(s, .1, 1.1); s.tone(s.out(0, .6, 1), { freq: 75, end: 32, at: 1.5, dur: .5, peak: .9 });
    s.hiss(s.out(0, .6, 1), { type: 'lowpass', freq: 300, at: 1.5, dur: .25, peak: .8 }); },
  drip(s, pan, level) { const f = rnd(900, 1500), o = s.out(pan, 1, level); s.tone(o, { freq: f, end: f * 1.9, dur: .07, peak: .28 }); s.tone(o, { freq: f * .6, end: f, at: .08, dur: .09, peak: .1 }); },
  pour(s, pan, level) { const o = s.out(pan, .5, level); s.hiss(o, { type: 'lowpass', freq: 500, sweep: 260, dur: 6, peak: .8, attack: 1.5 });
    for (let i = 0; i < 34; i++) { const f = rnd(170, 520); s.tone(o, { freq: f, end: f * 1.7, at: .5 + rnd(0, 5), dur: rnd(.05, .12), peak: rnd(.06, .2) }); } },
  pipe(s, pan, level) { const o = s.out(pan, .9, level), f = rnd(62, 84); for (const [k, v] of [[1, .4], [2.76, .16], [5.4, .07]]) s.tone(o, { freq: f * k, end: f * k * .86, dur: 2.2, peak: v, attack: .5 }); },
  breath(s, pan, level) { const o = s.out(pan, .25, level); s.hiss(o, { freq: 700, sweep: 1300, q: 1.2, dur: 1, peak: .3, attack: .6 }); s.hiss(o, { freq: 1000, sweep: 380, q: 1.2, at: 1.15, dur: 1.4, peak: .38, attack: .3 }); },
  thunder(s, pan, level) { const o = s.out(pan * .5, .7, level);
    s.hiss(o, { type: 'lowpass', freq: 2200, sweep: 200, dur: .5, peak: .7 });
    for (let i = 0; i < 6; i++) s.hiss(o, { type: 'lowpass', freq: rnd(90, 220), at: .1 + i * rnd(.25, .5), dur: rnd(1, 2.6), peak: rnd(.7, 1.5), attack: .15 }); },
  heart(s, pan, level) { const o = s.out(0, .05, level); s.tone(o, { freq: 68, end: 38, dur: .16, peak: .9 }); s.tone(o, { freq: 58, end: 34, at: .21, dur: .18, peak: .6 }); },
  paper(s) { const o = s.out(0, .1, .8); for (let i = 0; i < 7; i++) s.hiss(o, { type: 'highpass', freq: rnd(1800, 4200), at: i * .045 + rnd(0, .03), dur: rnd(.03, .1), peak: rnd(.08, .26) }); },
  key(s) { const o = s.out(.1, .5, .7); for (let i = 0; i < 5; i++) { const f = rnd(2600, 5400), at = i * .08; s.tone(o, { freq: f, dur: .3, at, peak: .12 }); s.tone(o, { freq: f * 1.51, dur: .2, at, peak: .06 }); } },
  type(s) { s.hiss(s.out(rnd(-.1, .1), .05, .5), { freq: rnd(1500, 2400), q: 3, dur: .022, peak: .22, attack: .001 }); },
  clock(s) { s.hiss(s.out(.55, .3, .5), { freq: 2300, q: 12, dur: .03, peak: .5, attack: .001 }); },
  wood(s) { const o = s.out(.1, .35, 1); s.tone(o, { freq: 150, end: 55, dur: .2, peak: 1 }); s.hiss(o, { freq: 1500, q: .8, dur: .1, peak: .9, attack: .001 });
    for (let i = 0; i < 5; i++) s.hiss(o, { freq: rnd(1800, 3800), q: 5, at: rnd(.04, .4), dur: .04, peak: .35, attack: .001 }); },
  burn(s, pan) { const o = s.out(pan, .8, .8); s.hiss(o, { type: 'highpass', freq: 2500, sweep: 600, dur: .9, peak: .32, attack: .05 }); s.tone(o, { type: 'sawtooth', freq: 55, end: 41, dur: 1.6, peak: .22, attack: .2 }); s.tone(o, { type: 'sawtooth', freq: 58.3, end: 43, dur: 1.6, peak: .22, attack: .2 }); },
  sting(s, pan, level) { const o = s.out(pan, .9, level); for (const f of [311, 330, 349, 466, 494]) s.tone(o, { type: 'sawtooth', freq: f, end: f * 1.04, dur: 1.5, peak: .1, attack: .02 }); s.tone(o, { freq: 60, end: 30, dur: 1, peak: .9 }); },
  scratch(s, pan) { const o = s.out(pan, .5, .8); for (let i = 0; i < 9; i++) s.hiss(o, { freq: rnd(2200, 3600), sweep: rnd(1200, 2000), q: 5, at: i * .3 + rnd(0, .1), dur: rnd(.12, .26), peak: .4, attack: .03 }); },
};

// Draws one photo as a lit, swaying scene.
import { VERT, FRAG } from './shaders.js';
import { buildDepth, sampleDepth, DW, DH } from './depth.js';

const AMP = .045, FOCUS = .35; // same numbers as in the shader

// How each photo is exposed: gain/gamma lift the dark originals so the torch has something to find.
const LOOKS = {
  house: { depth: 'house', gain: 1.5, gamma: 1.6, ambient: .85, radius: .3, mist: 1, tint: [.86, .95, 1.1] },
  planks: { depth: 'door', gain: 1.25, gamma: 1.9, ambient: .1, radius: .5, mist: .5 },
  door: { depth: 'door', gain: 1.25, gamma: 1.9, ambient: .1, radius: .5, mist: .5 },
  living: { depth: 'living', gain: 2.2, gamma: 1.6, ambient: .06, radius: .46 },
  bath: { depth: 'bath', second: 'bath-blood', gain: 1.65, gamma: 1.7, ambient: .05, radius: .48 },
  bedroom: { depth: 'bedroom', gain: 2.4, gamma: 1.7, ambient: .05, radius: .44, tint: [1, .97, .96] },
  balcony: { depth: 'balcony', gain: 1.9, gamma: 1.5, ambient: .08, radius: .46, sat: 0, rain: 1 },
  graves: { depth: 'graves', gain: 1.1, gamma: 1.6, ambient: .55, radius: .4, mist: .8 },
  scare: { depth: 'scare', gain: 1.3, gamma: 1.5, ambient: 1.3, radius: .6 },
};
export const PHOTOS = [...Object.keys(LOOKS), 'bath-blood'];

export class Renderer {
  constructor(canvas, figure) {
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('no-webgl2');
    this.gl = gl; this.canvas = canvas; this.photos = {}; this.depths = {}; this.figure = figure;
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); this.lost = true; });
    canvas.addEventListener('webglcontextrestored', () => { this.lost = false; this.setup(); this.show(this.name); });
    this.setup();
    this.reset();
  }

  setup() {
    const gl = this.gl, prog = this.prog = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(prog, s);
    }
    gl.linkProgram(prog); gl.useProgram(prog);
    gl.bindVertexArray(gl.createVertexArray());
    this.loc = {};
    const count = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < count; i++) { const { name } = gl.getActiveUniform(prog, i); this.loc[name] = gl.getUniformLocation(prog, name); }
    ['uA', 'uB', 'uDepth', 'uFig'].forEach((n, i) => gl.uniform1i(this.loc[n], i));
    this.tex = [0, 1, 2, 3].map(i => {
      const t = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return t;
    });
    this.upload(3, this.figure);
  }

  upload(unit, source) {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
  }

  // Everything a scene may change while it is running.
  reset() {
    this.fx = { power: 1, flash: 0, blood: 0, help: 0, zoom: 1, shake: [0, 0], chroma: 0, crimson: [0, 0, 0],
      figure: null, glow: null };
  }

  show(name) {
    if (!name) return;
    const look = this.look = LOOKS[name], gl = this.gl;
    this.name = name;
    this.map = this.depths[look.depth] ??= buildDepth(look.depth);
    this.upload(0, this.photos[name]);
    this.upload(1, this.photos[look.second ?? name]);
    gl.activeTexture(gl.TEXTURE2);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, DW, DH, 0, gl.RED, gl.UNSIGNED_BYTE, this.map);
  }

  get zoom() { return 1.05 * this.fx.zoom; }

  // Where a point of the photo currently appears on the 1280x720 stage.
  project(x, y, sway = this.sway ?? [0, 0]) {
    const k = (sampleDepth(this.map, x, y) - FOCUS) * AMP, z = this.zoom;
    return [((x / 1280 - sway[0] * k - .5) * z + .5) * 1280, ((y / 720 - sway[1] * k - .5) * z + .5) * 720];
  }

  draw(time, sway, light, fade) {
    this.sway = sway;
    if (!this.look || this.lost) return;
    const { gl, loc, look, fx } = this;
    const f1 = (n, v) => gl.uniform1f(loc[n], v), rect = (n, r) => gl.uniform4f(loc[n], r[0] / 1280, r[1] / 720, r[2] / 1280, r[3] / 720);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    f1('uTime', time % 1000); f1('uZoom', this.zoom); f1('uFade', fade);
    f1('uGain', look.gain); f1('uGamma', look.gamma); f1('uSat', look.sat ?? 1);
    f1('uAmbient', look.ambient); f1('uPower', fx.power); f1('uRadius', look.radius);
    f1('uFlash', fx.flash); f1('uRain', look.rain ?? 0); f1('uMist', look.mist ?? 0);
    f1('uBlood', look.second ? Math.max(.0001, fx.blood) : 0); f1('uHelp', fx.help); f1('uChroma', fx.chroma);
    gl.uniform3fv(loc.uTint, look.tint ?? [1, 1, 1]); gl.uniform3fv(loc.uCrimson, fx.crimson);
    gl.uniform2fv(loc.uSway, sway); gl.uniform2fv(loc.uShake, fx.shake);
    const z = this.zoom;
    gl.uniform2f(loc.uLight, (light[0] / 1280 - .5) / z + .5, (light[1] / 720 - .5) / z + .5);
    f1('uFigAlpha', fx.figure?.alpha ?? 0);
    if (fx.figure) { rect('uFigRect', fx.figure.rect); rect('uFigClip', fx.figure.clip ?? [0, 0, 1280, 720]); f1('uFigDepth', fx.figure.depth); }
    f1('uGlow', fx.glow?.power ?? 0);
    if (fx.glow) rect('uGlowRect', fx.glow.rect);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}

// Lilith, only ever a shape: long hair, pale dress, arms too long. 200x400.
export function drawFigure() {
  const c = document.createElement('canvas');
  c.width = 200; c.height = 400;
  const g = c.getContext('2d');
  const shape = (fill, path) => { g.fillStyle = fill; g.fill(new Path2D(path)); };
  g.shadowBlur = 7; g.shadowColor = '#000';
  const dress = g.createLinearGradient(0, 110, 0, 390);
  dress.addColorStop(0, '#5f5b55'); dress.addColorStop(.6, '#36332f'); dress.addColorStop(1, '#0b0908');
  shape('#2b2927', 'M84 340 L88 392 L96 392 L97 340 Z M106 340 L107 392 L116 392 L117 340 Z');
  shape('#4d4a46', 'M66 128 Q50 190 53 262 L49 292 L56 294 L62 266 Q66 200 78 150 Z M134 128 Q150 190 147 262 L152 290 L145 293 L138 266 Q134 200 122 150 Z');
  shape(dress, 'M72 112 Q100 100 128 112 L134 200 Q150 290 156 356 L142 348 L134 362 L120 350 L106 364 L92 350 L78 362 L66 348 L44 356 Q52 280 66 200 Z');
  shape('#b9b4ac', 'M80 62 Q100 36 120 62 Q122 96 100 110 Q78 96 80 62 Z');
  const hair = g.createLinearGradient(0, 30, 0, 230);
  hair.addColorStop(0, '#050505'); hair.addColorStop(1, '#0c0a09');
  shape(hair, 'M100 28 Q60 28 64 84 Q58 150 64 222 L71 192 L76 232 L82 188 L87 214 Q91 150 87 104 Q84 76 97 52 Q113 74 112 104 Q110 150 113 210 L118 186 L124 230 L129 190 L136 218 Q142 150 136 84 Q140 28 100 28 Z');
  g.shadowBlur = 0; g.fillStyle = '#020202';
  g.beginPath(); g.ellipse(91, 76, 4.5, 6, 0, 0, 7); g.ellipse(108, 76, 4.5, 6, 0, 0, 7); g.fill();
  // Shrinking and stretching it again keeps her out of focus.
  const small = document.createElement('canvas'), soft = document.createElement('canvas');
  small.width = 50; small.height = 100; soft.width = 200; soft.height = 400;
  const a = small.getContext('2d'), b = soft.getContext('2d');
  a.imageSmoothingQuality = b.imageSmoothingQuality = 'high';
  a.drawImage(c, 0, 0, 50, 100); b.drawImage(small, 0, 0, 200, 400);
  return soft;
}

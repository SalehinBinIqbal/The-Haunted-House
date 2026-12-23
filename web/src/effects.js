// Loose things drawn over the photo: planks, splinters, dust, glints, burning symbols.
const rnd = (a, b) => a + Math.random() * (b - a);
const PLANKS = { x: 555, y: 186, w: 381, h: 179 };

export class Effects {
  constructor(canvas, renderer) {
    this.canvas = canvas; this.g = canvas.getContext('2d'); this.r = renderer;
    this.dust = Array.from({ length: 70 }, () => ({ x: rnd(0, 1280), y: rnd(0, 720), z: rnd(.3, 1), s: rnd(0, 7) }));
    this.clear();
  }

  clear() { this.bits = []; this.cracks = []; }

  crack(x, y) {
    const px = Math.min(PLANKS.x + PLANKS.w - 30, Math.max(PLANKS.x + 30, x));
    const py = Math.min(PLANKS.y + PLANKS.h - 15, Math.max(PLANKS.y + 15, y));
    for (let i = 0; i < 5; i++) {
      const line = [[px, py]];
      let a = rnd(0, 6.28), cx = px, cy = py;
      for (let j = 0; j < 5; j++) {
        a += rnd(-.6, .6); cx += Math.cos(a) * rnd(8, 24); cy += Math.sin(a) * rnd(4, 14);
        if (cy < PLANKS.y || cy > PLANKS.y + PLANKS.h || cx < PLANKS.x || cx > PLANKS.x + PLANKS.w) break;
        line.push([cx, cy]);
      }
      this.cracks.push(line);
    }
    this.splinters(px, py, 16);
  }

  splinters(x, y, n) {
    for (let i = 0; i < n; i++) this.bits.push({ x, y, vx: rnd(-330, 330), vy: rnd(-420, 60), a: rnd(0, 6), va: rnd(-14, 14),
      w: rnd(5, 26), h: rnd(1.5, 4), life: rnd(.7, 1.4), shade: rnd(60, 125) });
  }

  // Cut the boards out of the photo and let them fall.
  shatter(photo) {
    this.cracks = [];
    const rows = 6, h = PLANKS.h / rows;
    for (let r = 0; r < rows; r++) {
      const cut = PLANKS.w * rnd(.35, .65);
      for (const [sx, w, dir] of [[PLANKS.x, cut, -1], [PLANKS.x + cut, PLANKS.w - cut, 1]]) {
        const sy = PLANKS.y + r * h;
        this.bits.push({ photo, sx, sy, w, h, x: sx + w / 2, y: sy + h / 2, vx: dir * rnd(20, 170), vy: rnd(-200, -20), a: 0, va: dir * rnd(.6, 3.4), life: 1.9 });
      }
      this.splinters(PLANKS.x + cut, PLANKS.y + r * h, 9);
    }
  }

  draw(dt, time, light, { power = 1, spots = [], symbols = [], hint = 0, key = null }) {
    const { g, canvas } = this;
    g.setTransform(canvas.width / 1280, 0, 0, canvas.height / 720, 0, 0);
    g.clearRect(0, 0, 1280, 720);
    const lit = (x, y, radius = 300) => Math.max(0, 1 - Math.hypot(x - light[0], y - light[1]) / radius) * power;

    g.lineCap = 'round';
    for (const line of this.cracks) {
      for (const [color, off] of [['rgba(190,185,165,.35)', 1.6], ['rgba(4,5,4,.95)', 0]]) {
        g.strokeStyle = color;
        for (let i = 1; i < line.length; i++) { // thick at the blow, thin at the tip
          const [a, b] = this.r.project(...line[i - 1]), [c, d] = this.r.project(...line[i]);
          g.lineWidth = 5.5 * (1 - i / (line.length + .5)) + .4;
          g.beginPath(); g.moveTo(a + off, b + off); g.lineTo(c + off, d + off); g.stroke();
        }
      }
    }

    this.bits = this.bits.filter(b => (b.life -= dt) > 0);
    for (const b of this.bits) {
      b.vy += 1150 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.a += b.va * dt;
      const [x, y] = this.r.project(b.x, b.y);
      g.save(); g.translate(x, y); g.rotate(b.a); g.globalAlpha = Math.min(1, b.life * 2.5);
      const v = .22 + .9 * lit(x, y, 380);
      if (b.photo) {
        g.drawImage(b.photo, b.sx, b.sy, b.w, b.h, -b.w / 2, -b.h / 2, b.w, b.h);
        g.fillStyle = `rgba(0,0,0,${Math.max(0, .8 - v)})`;
      } else g.fillStyle = `rgb(${b.shade * v},${b.shade * v * .95},${b.shade * v * .8})`;
      g.fillRect(-b.w / 2, -b.h / 2, b.w, b.h);
      g.restore();
    }

    if (key) { // the key lies on the photo, so it needs lighting by hand
      const [x, y] = this.r.project(752, 641), v = lit(x, y, 330);
      g.save(); g.translate(x, y); g.rotate(-.16); g.scale(1, .55);
      g.filter = `brightness(${(.12 + 1.5 * v).toFixed(2)}) sepia(.45)`;
      g.shadowColor = '#000'; g.shadowBlur = 5; g.shadowOffsetY = 4;
      g.drawImage(key, -38, -15, 76, 30);
      g.restore();
    }

    g.globalCompositeOperation = 'lighter';
    for (const s of symbols) {
      const [x, y] = this.r.project(s.x, s.y);
      g.save(); g.translate(x, y); g.rotate(-Math.PI / 2);
      g.font = '600 25px "Rock Salt", Chiller, fantasy'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.shadowColor = '#f20'; g.shadowBlur = 16 + 6 * Math.sin(time * 5 + s.x + s.y);
      g.fillStyle = 'rgba(255,58,22,.95)';
      g.fillText(s.glyph, 0, 0, Math.max(62, s.h));
      g.restore();
    }

    for (const m of this.dust) {
      m.x = (m.x + (6 + 9 * m.z) * dt + 1280) % 1280;
      m.y = (m.y + Math.sin(time * .5 + m.s) * 7 * dt - 3 * dt + 720) % 720;
      const v = lit(m.x, m.y, 270);
      if (v > .02) { g.fillStyle = `rgba(255,236,200,${v * .42 * m.z})`; g.beginPath(); g.arc(m.x, m.y, m.z * 1.7, 0, 7); g.fill(); }
    }

    for (const s of spots) {
      const [x, y] = this.r.project(s.x, s.y);
      const pulse = .55 + .45 * Math.sin(time * 3.2 + s.x);
      const v = Math.max(lit(x, y, 230) * 1.5, hint * .8) * pulse * (s.done ? .22 : 1);
      if (v < .02) continue;
      const size = 26 * Math.min(1, v) + 8;
      g.globalAlpha = Math.min(1, v);
      const halo = g.createRadialGradient(x, y, 0, x, y, size);
      halo.addColorStop(0, 'rgba(255,240,205,.95)'); halo.addColorStop(.12, 'rgba(255,226,165,.5)'); halo.addColorStop(1, 'rgba(255,200,120,0)');
      g.fillStyle = halo;
      for (const [w, h] of [[size, 1.6], [1.6, size]]) { g.beginPath(); g.ellipse(x, y, w, h, 0, 0, 7); g.fill(); }
      g.beginPath(); g.arc(x, y, size * .45, 0, 7); g.fill();
      g.globalAlpha = 1;
    }
    g.globalCompositeOperation = 'source-over';
  }
}

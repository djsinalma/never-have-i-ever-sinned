// The living start photo of Never Have I Ever Sinned (kit/backdrop.js): the pool lounge.
// The pointer draws rings on the pool and pushes the rope swing, lanterns warm up near it, the mirror ball throws its lights.
const PINK = [255, 90, 200], GOLD = [255, 176, 90], BALL = [0.62, 0.106];
const DOTS = Array.from({ length: 46 }, (_, i) => ({ a: i * 2.4, r: 0.12 + ((i * 37) % 46) / 46 * 0.75, c: i % 3 ? [255, 190, 240] : [170, 235, 255] }));
const swing = { a: 0, v: 0, el: null };
let party = 0;

const duck = { up: false, trail: 0 };

export default {
  torch: { color: [255, 165, 130], size: 0.27, power: 0.9 },
  photos: {
    "pool-lounge": {
      eggs: [[0.16, 0.33, 0.06], [0.52, 0.05, 0.035]], // the carpet on the wall, on phones the rope of the swing
      lamps: [[0.17, 0.111, 0.05], [0.32, 0.204, 0.035], [0.415, 0.285, 0.025], [0.875, 0.115, 0.055], [0.798, 0.236, 0.03], [0.923, 0.246, 0.03], [0.055, 0.185, 0.03]].map(([x, y, r]) => ({ x, y, r, c: GOLD, kind: "candle" }))
        .concat([[0.483, 0.225], [0.59, 0.214], [0.655, 0.21], [0.7, 0.208], [0.759, 0.2]].map(([x, y]) => ({ x, y, r: 0.022, c: PINK, kind: "spot" })), { x: BALL[0], y: BALL[1], r: 0.045, c: [230, 190, 255], kind: "ball" }),
    },
  },
  sounds: { fin: (t, k) => { for (let i = 0; i < 6; i++) k.blip("sawtooth", i % 2 ? 92 : 82, t + [0, 0.4, 0.75, 1.05, 1.3, 1.5][i], 0.2, 0.16); }, quack: (t, k) => { k.blip("sawtooth", 420, t, 0.12, 0.12, 260); k.blip("sawtooth", 440, t + 0.17, 0.16, 0.12, 240); }, creak: (t, k) => { k.blip("sawtooth", 150, t, 0.16, 0.05, 210); k.blip("sawtooth", 205, t + 0.2, 0.18, 0.04, 140); k.noise(t, 0.3, 0.12, 400, 1400, 1); } },
  tick(s, dt) {
    // the swing is its own picture above the pool: a pendulum the pointer can push
    swing.el ||= s.root.querySelector(".swing");
    const p = s.ptr, near = p.on > 0.3 && Math.abs(p.x - 0.495 - swing.a * 0.006) < 0.09 && p.y < 0.6;
    swing.v += (-swing.a * 5.2 - swing.v * 0.35 + (near ? Math.max(-3, Math.min(3, p.vx)) * 26 : 0) + Math.sin(s.t * 1.2) * 0.9) * dt; swing.a = Math.max(-15, Math.min(15, swing.a + swing.v * dt));
    if (swing.el && !s.calm) { swing.el.style.animation = "none"; swing.el.style.transform = `rotate(${(-swing.a).toFixed(3)}deg)`; }
    // mirror ball
    party = Math.max(0, party - dt);
    const glow = Math.min(1, party) * 0.8 + Math.max(0, 1 - s.dist(p.x, p.y, ...BALL) / 0.3) * p.on * 0.35;
    if (glow > 0.02) for (const d of DOTS) { const a = d.a + s.t * (s.calm ? 0 : 0.5), x = BALL[0] + Math.cos(a) * d.r * 0.75, y = 0.24 + Math.sin(a) * d.r * 0.42; if (y < 0.56 && x > 0 && x < 1) s.glow(...s.at(x, y), s.unit * 1.5, d.c, glow * (0.5 + 0.5 * Math.sin(a * 3))); }
  },
  // Easter egg: rest the pointer on the carpet on the left wall. A shark fin crosses the pool, until you see who wears it.
  egg: {
    life: 9, sound: "fin",
    start() { duck.up = false; duck.trail = 0; },
    draw(s, k, dt) {
      const { g } = s, [l, r] = s.span, w = r - l, wide = w > 0.6, u = s.unit * (wide ? 1.25 : 0.62), stop = l + w * (wide ? 0.13 : 0.5), y0 = wide ? 0.72 : 0.92;
      const q = k < 0.42 ? k / 0.42 : 1, x = k < 0.42 ? r + 0.05 + (stop - r - 0.05) * (1 - (1 - q) ** 1.6) : k > 0.85 ? stop - ((k - 0.85) / 0.15) ** 2 * (stop - l + 0.12) : stop, rise = k < 0.47 ? 0 : Math.min(1, (k - 0.47) / 0.06), bob = Math.sin(s.t * 3) * 0.4;
      const [px, py] = s.at(x, y0); if ((duck.trail -= dt) < 0 && (k < 0.42 || k > 0.85)) { duck.trail = 0.28; s.ring(x, y0, 0.55); }
      if (rise > 0 && !duck.up) { duck.up = true; s.ring(x, y0, 1.3); s.burst(x, y0, 40, { speed: 44, up: 46, g: 120, size: 0.7, spread: 2.2, dir: -Math.PI / 2, colors: [[190, 250, 255], [90, 220, 240]] }); s.sfx("quack"); }
      g.beginPath(); g.rect(0, 0, s.width, py + u * 0.5); g.clip(); g.translate(px, py + u * (bob + 8.5 * (1 - rise))); g.rotate(Math.sin(s.t * 2.2) * 0.05);
      // the duck looks left and carries the fin on its back
      g.fillStyle = "#5d6a78"; g.beginPath(); g.moveTo(u * 0.4, -u * 5); g.quadraticCurveTo(u * 2.4, -u * 11.5, u * 5.2, -u * 12); g.quadraticCurveTo(u * 3.8, -u * 8, u * 5, -u * 4.6); g.fill();
      if (rise <= 0) return;
      const b = g.createLinearGradient(0, -u * 9, 0, u); b.addColorStop(0, "#ff7cc4"); b.addColorStop(1, "#d3036f"); g.fillStyle = b;
      g.beginPath(); g.moveTo(-u * 5.4, -u * 2.6); g.quadraticCurveTo(-u * 5, u * 1.6, 0, u * 1.6); g.quadraticCurveTo(u * 6.5, u * 1.6, u * 7.6, -u * 5.4); g.quadraticCurveTo(u * 4, -u * 3.4, 0, -u * 5); g.quadraticCurveTo(-u * 3.4, -u * 6, -u * 5.4, -u * 2.6); g.fill();
      g.beginPath(); g.arc(-u * 3.4, -u * 7, u * 3, 0, 7); g.fill(); g.fillStyle = "#ffb020"; g.beginPath(); g.ellipse(-u * 6.6, -u * 6.2, u * 1.6, u * 0.75, -0.1, 0, 7); g.fill();
      g.fillStyle = "#121212"; g.beginPath(); g.roundRect(-u * 6.3, -u * 8.5, u * 2.3, u * 1.5, u * 0.5); g.roundRect(-u * 3.7, -u * 8.5, u * 2.3, u * 1.5, u * 0.5); g.fill(); g.fillRect(-u * 4.4, -u * 8.3, u * 3.8, u * 0.35);
      g.fillStyle = "rgba(255,255,255,.7)"; g.fillRect(-u * 5.8, -u * 8.2, u * 0.7, u * 0.28); g.fillRect(-u * 3.2, -u * 8.2, u * 0.7, u * 0.28);
    },
  },
  click(s, x, y) {
    if (Math.abs(x - 0.495 - swing.a * 0.006) < 0.085 && y < 0.56) { swing.v += (x < 0.495 ? 1 : -1) * 26; return "creak"; }
    const l = s.lampAt(x, y);
    if (l) { l.hit = 1.6; if (l.kind !== "candle") { party = 5; for (const q of s.spec.lamps) if (q.kind !== "candle") q.hit = 1.3; return "reveal"; } s.burst(l.x, l.y, 22, { speed: 28, up: 0, g: 25, colors: [GOLD, [255, 220, 150]] }); return "select"; }
    if (s.water(x, y) > 0.3) { s.burst(x, y, 26, { speed: 38, up: 42, g: 120, size: 0.6, life: 0.8, spread: 2, dir: -Math.PI / 2, colors: [[190, 250, 255], [90, 220, 240]] }); return "drip"; }
    s.burst(x, y, 22, { colors: [PINK, GOLD, [255, 255, 255]] });
  },
};

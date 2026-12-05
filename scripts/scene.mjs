// Generates the animated home-screen background: an indoor pool club at night (draped fabric,
// patterned Moorish walls, lanterns, lounge benches) with a rope swing over the glowing pool.
// Original illustration in the Sin Alma palette, same drawing style as the sinlash yard.
// Output: public/img/home-scene.svg · Run: node scripts/scene.mjs
import fs from "node:fs";

let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
const r1 = (n) => Math.round(n * 10) / 10;

const W = 1600, H = 1000, HORIZON = 650;
const TOPS = ["#c2036c", "#0aa3b8", "#c9a72e", "#6d4cc2", "#c8642a", "#d8d8d8", "#2b2b2b", "#9b1d3a", "#1f6b4a"];
const SKIN = ["#7a4a36", "#9a6248", "#5a3426", "#b07a5c", "#8a5a40"];
const HAIR = ["#140a10", "#2b1a12", "#5a2a14", "#c2036c", "#d8b85a", "#0aa3b8", "#1b1b1b"];
const INK = "#140a16";

// ---------- people ---------------------------------------------------------------
function personStanding(x, y, s, mood) {
  const top = pick(TOPS), skin = pick(SKIN), hair = pick(HAIR), legs = pick(["#1a1020", "#2a2440", "#121212", "#3a2a24"]);
  const d = r1(-rnd() * 2);
  const hairShape = pick(["short", "long", "bun", "cap", "afro", "short"]);
  const hairSvg = {
    short: `<path d="M-11 -86 C-11 -100 11 -100 11 -86 C6 -92 -6 -92 -11 -86Z" fill="${hair}"/>`,
    long: `<path d="M-12 -84 C-14 -102 14 -102 12 -84 L13 -66 L8 -68 L8 -84 L-8 -84 L-8 -68 L-13 -66Z" fill="${hair}"/>`,
    bun: `<circle cx="0" cy="-101" r="6" fill="${hair}"/><path d="M-11 -86 C-11 -100 11 -100 11 -86 C6 -93 -6 -93 -11 -86Z" fill="${hair}"/>`,
    cap: `<path d="M-11 -88 C-11 -100 11 -100 11 -88Z M8 -90 L20 -88 L10 -86Z" fill="${pick(["#fc048c", "#00a6c8", "#f4f4f4", "#ffd84a"])}"/>`,
    afro: `<circle cx="0" cy="-90" r="15" fill="${hair}"/>`,
  }[hairShape];
  const armUp = mood === "dance" ? rnd() < 0.6 : mood === "cheers";
  const leftArm = armUp
    ? `<g class="wave" style="animation-delay:${d}s"><path d="M-10 -66 L-20 -92 L-22 -104" stroke="${skin}" stroke-width="6" fill="none" stroke-linecap="round" stroke-linejoin="round"/></g>`
    : `<path d="M-10 -66 L-14 -44 L-10 -30" stroke="${top}" stroke-width="7" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
  const rightArm = mood === "cheers" || (mood === "dance" && rnd() < 0.4)
    ? `<g class="cheers" style="animation-delay:${r1(d - 0.7)}s"><path d="M10 -66 L22 -86 L22 -98" stroke="${skin}" stroke-width="6" fill="none" stroke-linecap="round" stroke-linejoin="round"/><rect x="17" y="-112" width="10" height="14" rx="2" fill="#ffc94a" stroke="${INK}" stroke-width="1.5"/><rect x="17" y="-112" width="10" height="4" fill="#fff"/></g>`
    : `<path d="M10 -66 L15 -46 L12 -32" stroke="${top}" stroke-width="7" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
  const anim = mood === "dance" ? "dance" : mood === "cheers" ? "sway" : pick(["sway", "nod", "sway"]);
  return `<g transform="translate(${r1(x)} ${r1(y)}) scale(${r1(s * 100) / 100})"><g class="${anim}" style="animation-delay:${d}s">
    <ellipse cx="0" cy="0" rx="18" ry="4" fill="#000" opacity="0.35"/>
    <path d="M-7 -38 L-8 -2 M7 -38 L8 -2" stroke="${legs}" stroke-width="8" stroke-linecap="round"/>
    <path d="M-12 -68 C-12 -74 12 -74 12 -68 L10 -34 L-10 -34Z" fill="${top}"/>
    <path d="M6 -70 C11 -70 12 -66 12 -64 L10 -34 L5 -34Z" fill="#ff9a5a" opacity="0.35"/>
    ${leftArm}${rightArm}
    <rect x="-3.5" y="-78" width="7" height="8" fill="${skin}"/>
    <circle cx="0" cy="-86" r="10" fill="${skin}"/>
    <path d="M4 -94 A10 10 0 0 1 8 -80" stroke="#ffb07a" stroke-width="2" fill="none" opacity="0.6"/>
    ${hairSvg}
  </g></g>`;
}

function personSeated(x, y, s, flip) {
  const top = pick(TOPS), skin = pick(SKIN), hair = pick(HAIR);
  const d = r1(-rnd() * 3);
  const cheers = rnd() < 0.3;
  const arm = cheers
    ? `<g class="cheers" style="animation-delay:${d}s"><path d="M8 -40 L18 -58 L18 -66" stroke="${skin}" stroke-width="6" fill="none" stroke-linecap="round"/><rect x="13" y="-80" width="10" height="14" rx="2" fill="#ffc94a" stroke="${INK}" stroke-width="1.5"/><rect x="13" y="-80" width="10" height="4" fill="#fff"/></g>`
    : `<path d="M8 -40 L14 -22" stroke="${top}" stroke-width="7" stroke-linecap="round"/>`;
  return `<g transform="translate(${r1(x)} ${r1(y)}) scale(${flip ? -s : s} ${s})"><g class="${pick(["nod", "talk", "nod"])}" style="animation-delay:${d}s">
    <path d="M-12 -40 C-12 -46 12 -46 12 -40 L10 -6 L-10 -6Z" fill="${top}"/>
    ${arm}
    <rect x="-3.5" y="-50" width="7" height="8" fill="${skin}"/>
    <circle cx="0" cy="-58" r="10" fill="${skin}"/>
    <path d="M-11 -58 C-11 -72 11 -72 11 -58 C6 -65 -6 -65 -11 -58Z" fill="${hair}"/>
  </g></g>`;
}

function plant(x, y, s, flip) {
  const leaves = Array.from({ length: 9 }, (_, i) => {
    const a = -150 + i * 22 + rnd() * 10;
    return `<path d="M0 0 C10 -30 30 -60 22 -110 C10 -70 -6 -40 0 0Z" fill="${pick(["#0e1a14", "#13241a", "#0a140f"])}" transform="rotate(${r1(a + 90)})"/>`;
  }).join("");
  return `<g transform="translate(${x} ${y}) scale(${flip ? -s : s} ${s})"><g class="leaf" style="animation-delay:${r1(-rnd() * 4)}s">${leaves}</g></g>`;
}

// ---------- pool club ----------------------------------------------------------------
const POOL_Y = 690; // pool edge at the back

// Hanging oriental lantern with a warm glow; sways gently.
function lantern(x, len, s) {
  const d = r1(-rnd() * 4);
  return `<g transform="translate(${x} 0)"><g class="lamp" style="animation-delay:${d}s">
    <line x1="0" y1="0" x2="0" y2="${len}" stroke="#1d0b0a" stroke-width="2"/>
    <circle cx="0" cy="${len + 34 * s}" r="${70 * s}" fill="url(#lampglow)"/>
    <g transform="translate(0 ${len}) scale(${s})">
      <path d="M-6 0 L6 0 L10 10 L-10 10Z" fill="#b8862a" stroke="${INK}" stroke-width="2"/>
      <path d="M-20 10 L20 10 L26 30 L18 58 L-18 58 L-26 30Z" fill="#ffd27a" stroke="${INK}" stroke-width="2.5" class="glowfl" style="animation-delay:${d}s"/>
      <path d="M-20 10 L20 10 L26 30 L18 58 L-18 58 L-26 30Z" fill="none" stroke="#b8862a" stroke-width="1.5" stroke-dasharray="3 4"/>
      <path d="M-26 30 L26 30 M0 10 L0 58 M-12 10 L-9 58 M12 10 L9 58" stroke="#b8862a" stroke-width="1.6"/>
      <path d="M-18 58 L18 58 L8 70 L-8 70Z" fill="#b8862a" stroke="${INK}" stroke-width="2"/>
      <path d="M0 70 L0 84" stroke="#b8862a" stroke-width="2"/><circle cx="0" cy="86" r="3" fill="#fc048c"/>
    </g></g></g>`;
}

// Draped fabric swag between two points on the ceiling.
function swag(x1, x2, y, sag, color) {
  const mx = (x1 + x2) / 2;
  return `<path d="M${x1} ${y} Q${mx} ${y + sag * 2} ${x2} ${y} L${x2} ${y - 8} Q${mx} ${y + sag * 2 - 16} ${x1} ${y - 8}Z" fill="${color}" stroke="${INK}" stroke-width="2"/>
    <path d="M${x1 + 10} ${y - 2} Q${mx} ${y + sag * 2 - 6} ${x2 - 10} ${y - 2}" fill="none" stroke="#ffd27a" stroke-width="2" opacity="0.5"/>
    ${Array.from({ length: Math.floor((x2 - x1) / 14) }, (_, i) => { const t = (i + 0.5) / Math.floor((x2 - x1) / 14); const px = x1 + (x2 - x1) * t; const py = (1 - t) ** 2 * y + 2 * (1 - t) * t * (y + sag * 2) + t * t * y; return `<path d="M${r1(px)} ${r1(py)} l0 9" stroke="#ffd27a" stroke-width="2.5" opacity="0.8"/>`; }).join("")}`;
}

// Ornate wall panel with a Moorish arch, the club's patterned walls.
function archPanel(x, w, top, base, hue) {
  const cx = x + w / 2, r = w * 0.36;
  const dots = Array.from({ length: 7 }, (_, i) => `<circle cx="${r1(cx + Math.cos(Math.PI + (i / 6) * Math.PI) * (r + 12))}" cy="${r1(top + 70 + Math.sin(Math.PI + (i / 6) * Math.PI) * (r + 12))}" r="3" fill="#ffd27a" opacity="0.8"/>`).join("");
  return `<g>
    <rect x="${x}" y="${top}" width="${w}" height="${base - top}" fill="${hue}"/>
    <rect x="${x}" y="${top}" width="${w}" height="${base - top}" fill="url(#ornament)" opacity="0.45"/>
    <path d="M${cx - r} ${base} L${cx - r} ${top + 70} A${r} ${r} 0 0 1 ${cx + r} ${top + 70} L${cx + r} ${base}Z" fill="#3a140c" stroke="#ffb35c" stroke-width="3"/>
    <path d="M${cx - r + 12} ${base} L${cx - r + 12} ${top + 70} A${r - 12} ${r - 12} 0 0 1 ${cx + r - 12} ${top + 70} L${cx + r - 12} ${base}" fill="none" stroke="#c2036c" stroke-width="3" stroke-dasharray="6 5"/>
    ${dots}
    <rect x="${x}" y="${top}" width="4" height="${base - top}" fill="#1d0b0a" opacity="0.6"/>
  </g>`;
}

function poleLamp(x, y, h) {
  return `<g><rect x="${x - 4}" y="${y - h}" width="8" height="${h}" fill="#c2036c" stroke="${INK}" stroke-width="2"/>
    <rect x="${x - 2}" y="${y - h}" width="2" height="${h}" fill="#ff8ac8"/>
    <circle cx="${x}" cy="${y - h - 6}" r="40" fill="url(#lampglow)" opacity="0.8"/>
    <path d="M${x - 12} ${y - h} L${x + 12} ${y - h} L${x + 8} ${y - h - 18} L${x - 8} ${y - h - 18}Z" fill="#ffe6a8" stroke="${INK}" stroke-width="2" class="glowfl"/>
    <rect x="${x - 12}" y="${y - 6}" width="24" height="8" fill="#2a1414"/></g>`;
}

// Bench with cushions along the back wall.
function lounge(x1, x2, y) {
  const cushions = [];
  for (let x = x1 + 10; x < x2 - 40; x += 46 + rnd() * 10) cushions.push(`<rect x="${r1(x)}" y="${y - 34}" width="40" height="30" rx="8" fill="${pick(["#c2036c", "#ff8a3c", "#9b1d3a", "#c9a72e", "#6d4cc2"])}" stroke="${INK}" stroke-width="2"/>`);
  return `<g>${cushions.join("")}
    <rect x="${x1}" y="${y - 6}" width="${x2 - x1}" height="16" rx="4" fill="#f0d7c0" stroke="${INK}" stroke-width="2"/>
    <rect x="${x1}" y="${y + 10}" width="${x2 - x1}" height="22" fill="#5a2a1a" stroke="${INK}" stroke-width="2"/></g>`;
}

// A swimsuit figure for the swing, drawn around the hip at (0,0).
function swimmer(skin, suit, hair, pose) {
  if (pose === "sit") {
    // sitting on the seat, hands on the ropes, legs stretched forward, leaning back
    return `<g>
      <path d="M0 0 L46 -6 L74 4" stroke="${skin}" stroke-width="11" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M-4 -2 C-8 -20 -10 -36 -14 -52" stroke="${skin}" stroke-width="16" stroke-linecap="round"/>
      <path d="M-6 -6 C-8 -14 -9 -18 -10 -24 L4 -22 L6 -4Z" fill="${suit}"/>
      <path d="M-12 -40 L-3 -38" stroke="${suit}" stroke-width="7" stroke-linecap="round"/>
      <path d="M-12 -46 L-28 -62 L-30 -84" stroke="${skin}" stroke-width="6" fill="none" stroke-linecap="round"/>
      <path d="M-12 -46 L4 -66 L10 -86" stroke="${skin}" stroke-width="6" fill="none" stroke-linecap="round"/>
      <circle cx="-16" cy="-64" r="10" fill="${skin}"/>
      <path d="M-26 -66 C-26 -78 -6 -78 -6 -66 C-6 -60 -10 -56 -14 -58 L-24 -46 L-30 -50Z" fill="${hair}"/>
    </g>`;
  }
  // hanging below the seat, one hand on the rope, body stretched out, toes skimming the water
  return `<g>
    <path d="M0 0 L-8 -36" stroke="${skin}" stroke-width="6" stroke-linecap="round"/>
    <path d="M0 4 C10 30 24 52 40 70" stroke="${skin}" stroke-width="15" stroke-linecap="round"/>
    <path d="M30 56 L44 74 L36 80 L24 62Z" fill="${suit}"/>
    <path d="M14 26 L26 22" stroke="${suit}" stroke-width="7" stroke-linecap="round"/>
    <path d="M40 72 L44 112 L40 146 M40 72 L58 108 L70 138" stroke="${skin}" stroke-width="10" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M6 18 L-14 40 L-26 46" stroke="${skin}" stroke-width="6" fill="none" stroke-linecap="round"/>
    <circle cx="-2" cy="12" r="10" fill="${skin}"/>
    <path d="M-12 8 C-10 -2 8 -2 8 8 L10 44 L4 46 L2 14 L-6 14 L-10 40 L-14 38Z" fill="${hair}"/>
  </g>`;
}

function swing() {
  const PX = 800, LEN = 600; // pivot above the frame, seat at y = LEN - 40
  const seatY = LEN - 40;
  return `<g transform="translate(${PX} -110)"><g class="swing">
    <path d="M-50 0 L-50 ${seatY}" stroke="#d8b878" stroke-width="5"/>
    <path d="M50 0 L50 ${seatY}" stroke="#d8b878" stroke-width="5"/>
    <path d="M-50 0 L-50 ${seatY}" stroke="#8a6a3a" stroke-width="5" stroke-dasharray="4 6"/>
    <path d="M50 0 L50 ${seatY}" stroke="#8a6a3a" stroke-width="5" stroke-dasharray="4 6"/>
    <g transform="translate(-10 ${seatY - 8}) scale(1.35)">${swimmer("#e8b896", "#121212", "#5a2a14", "sit")}</g>
    <rect x="-62" y="${seatY}" width="124" height="12" rx="4" fill="#a8683e" stroke="${INK}" stroke-width="2.5"/>
    <g transform="translate(40 ${seatY + 46}) scale(1.3)">${swimmer("#d8a07a", "#fc048c", "#1b1b1b", "hang")}</g>
  </g></g>`;
}

const caustics = Array.from({ length: 26 }, (_, i) => {
  const y = POOL_Y + 40 + rnd() * 280, x = rnd() * W, w = 60 + rnd() * 160;
  return `<path d="M${r1(x)} ${r1(y)} q${r1(w / 4)} -8 ${r1(w / 2)} 0 t${r1(w / 2)} 0" stroke="${pick(["#9ff3ff", "#ffffff", "#ff9ad5", "#ffe6a8"])}" stroke-width="${r1(2 + rnd() * 3)}" fill="none" stroke-linecap="round" class="caustic" style="animation-delay:${r1(-rnd() * 4)}s;animation-duration:${r1(2.5 + rnd() * 2.5)}s" opacity="0.7"/>`;
}).join("");
const reflections = [[330, "#ffd27a"], [560, "#ffd27a"], [1060, "#ffd27a"], [1280, "#ffd27a"], [700, "#ff4fae"], [930, "#00e0ff"]].map(([x, c]) =>
  `<g class="refl" style="animation-delay:${r1(-rnd() * 3)}s">${Array.from({ length: 4 }, (_, i) => `<ellipse cx="${x + (rnd() - 0.5) * 30}" cy="${POOL_Y + 60 + i * 50}" rx="${r1(30 - i * 4 + rnd() * 10)}" ry="${r1(5 + rnd() * 3)}" fill="${c}" opacity="${r1(0.5 - i * 0.1)}" filter="url(#soft)"/>`).join("")}</g>`).join("");

let people = "";
// lounge crowd along the back wall
for (const [x1, x2] of [[60, 520], [1080, 1560]]) {
  people += lounge(x1, x2, POOL_Y - 40);
  for (let x = x1 + 30; x < x2 - 20; x += 70 + rnd() * 40) people += personSeated(x, POOL_Y - 40, 0.78, rnd() < 0.5);
}
// a few people chatting at the pool edge
for (const x of [150, 250, 1350, 1460]) people += personStanding(x + rnd() * 30, POOL_Y + 6, 0.9, pick(["cheers", "chill", "dance"]));

const tiles = Array.from({ length: 40 }, (_, i) => `<rect x="${i * 40}" y="${POOL_Y}" width="38" height="14" fill="${i % 2 ? "#f0e6d8" : "#e0d0bc"}"/>`).join("");
const ledStrip = Array.from({ length: 40 }, (_, i) => `<rect x="${i * 40 + 6}" y="${POOL_Y + 15}" width="26" height="4" rx="2" fill="${["#fc048c", "#9b6bff", "#00e0ff"][i % 3]}" class="twinkle" style="animation-delay:${r1(-i * 0.15)}s"/>`).join("");

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMax slice">
<style>
  .twinkle { animation: tw 2.6s ease-in-out infinite; }
  .glowfl { animation: gl 3s ease-in-out infinite; }
  .lamp { transform-box: view-box; transform-origin: 0 0; animation: lamp 4.5s ease-in-out infinite alternate; }
  .swing { transform-origin: 0 0; animation: swing 3.6s ease-in-out infinite alternate; }
  .ripple { transform-box: fill-box; transform-origin: 50% 50%; animation: ripple 3.6s ease-out infinite; }
  .caustic { animation: caustic 3.5s ease-in-out infinite alternate; }
  .refl { animation: refl 2.2s ease-in-out infinite alternate; }
  .dance { animation: dance 0.47s ease-in-out infinite alternate; }
  .sway { transform-box: fill-box; transform-origin: 50% 100%; animation: sway 2.8s ease-in-out infinite alternate; }
  .nod { animation: nod 1.6s ease-in-out infinite alternate; }
  .talk { animation: nod 0.7s ease-in-out infinite alternate; }
  .wave { transform-box: fill-box; transform-origin: 80% 100%; animation: wave 0.94s ease-in-out infinite alternate; }
  .cheers { transform-box: fill-box; transform-origin: 20% 100%; animation: cheers 3.2s ease-in-out infinite; }
  .leaf { animation: leaf 5s ease-in-out infinite alternate; transform-origin: 0 0; }
  @keyframes tw { 50% { opacity: 0.35; } }
  @keyframes gl { 50% { opacity: 0.8; } }
  @keyframes lamp { from { transform: rotate(-1.5deg); } to { transform: rotate(1.5deg); } }
  @keyframes swing { from { transform: rotate(-17deg); } to { transform: rotate(13deg); } }
  @keyframes ripple { 0%, 40% { transform: scale(0.2); opacity: 0; } 50% { opacity: 0.9; } 100% { transform: scale(1.6); opacity: 0; } }
  @keyframes caustic { from { transform: translateX(-18px); opacity: 0.25; } to { transform: translateX(18px); opacity: 0.8; } }
  @keyframes refl { from { transform: translateX(-6px) scaleX(0.9); } to { transform: translateX(6px) scaleX(1.1); } }
  @keyframes dance { from { transform: translateY(0); } to { transform: translateY(-6px); } }
  @keyframes sway { from { transform: rotate(-2.5deg); } to { transform: rotate(2.5deg); } }
  @keyframes nod { from { transform: translateY(0); } to { transform: translateY(-2.5px); } }
  @keyframes wave { from { transform: rotate(-14deg); } to { transform: rotate(16deg); } }
  @keyframes cheers { 0%, 60%, 100% { transform: rotate(0); } 72% { transform: rotate(-16deg) translateY(-4px); } 84% { transform: rotate(4deg); } }
  @keyframes leaf { from { transform: rotate(-2deg); } to { transform: rotate(3deg); } }
  @media (prefers-reduced-motion: reduce) { * { animation: none !important; } }
</style>
<defs>
  <linearGradient id="wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1a0a10"/><stop offset="0.35" stop-color="#3a1418"/><stop offset="1" stop-color="#6a2a1a"/></linearGradient>
  <linearGradient id="water" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a2a9a"/><stop offset="0.35" stop-color="#1a4ad8"/><stop offset="0.7" stop-color="#2a1a8a"/><stop offset="1" stop-color="#140a40"/></linearGradient>
  <radialGradient id="poolglow" cx="0.5" cy="0.4" r="0.6"><stop offset="0" stop-color="#00e0ff" stop-opacity="0.45"/><stop offset="0.6" stop-color="#9b6bff" stop-opacity="0.2"/><stop offset="1" stop-color="#fc048c" stop-opacity="0"/></radialGradient>
  <radialGradient id="lampglow"><stop offset="0" stop-color="#ffd27a" stop-opacity="0.75"/><stop offset="0.5" stop-color="#ff8a3c" stop-opacity="0.25"/><stop offset="1" stop-color="#ff8a3c" stop-opacity="0"/></radialGradient>
  <pattern id="ornament" width="40" height="40" patternUnits="userSpaceOnUse">
    <path d="M20 2 L38 20 L20 38 L2 20Z" fill="none" stroke="#ffb35c" stroke-width="1.5"/>
    <circle cx="20" cy="20" r="5" fill="#c2036c"/><circle cx="0" cy="0" r="3" fill="#ffd27a"/><circle cx="40" cy="40" r="3" fill="#ffd27a"/>
  </pattern>
  <filter id="soft" x="-50%" y="-200%" width="200%" height="500%"><feGaussianBlur stdDeviation="6"/></filter>
  <pattern id="beams" width="160" height="200" patternUnits="userSpaceOnUse"><rect width="160" height="200" fill="#1d0c0a"/><rect width="22" height="200" fill="#2e1610"/></pattern>
</defs>
<rect width="${W}" height="${H}" fill="url(#wall)"/>
<rect width="${W}" height="250" fill="url(#beams)"/>
<rect y="236" width="${W}" height="20" fill="#3a1a10" stroke="${INK}" stroke-width="2"/>
${swag(-20, 400, 256, 26, "#9b1d3a")}${swag(400, 800, 256, 24, "#c9a72e")}${swag(800, 1200, 256, 24, "#9b1d3a")}${swag(1200, 1620, 256, 26, "#c9a72e")}
${[0, 1, 2, 3, 4, 5, 6].map((i) => archPanel(-30 + i * 240, 240, 330, POOL_Y - 40, i % 2 ? "#a83a1a" : "#c8642a")).join("")}
<path d="M-20 300 Q60 420 40 ${POOL_Y - 40} L-20 ${POOL_Y - 40}Z" fill="#9b1d3a" stroke="${INK}" stroke-width="2"/>
<path d="M1620 300 Q1540 420 1560 ${POOL_Y - 40} L1620 ${POOL_Y - 40}Z" fill="#9b1d3a" stroke="${INK}" stroke-width="2"/>
${poleLamp(560, POOL_Y - 8, 290)}${poleLamp(1040, POOL_Y - 8, 290)}
${people}
${lantern(330, 300, 1.1)}${lantern(560, 250, 0.9)}${lantern(1060, 270, 1)}${lantern(1280, 320, 1.15)}${lantern(150, 260, 0.85)}${lantern(1460, 240, 0.85)}
<rect x="0" y="${POOL_Y}" width="${W}" height="${H - POOL_Y}" fill="url(#water)"/>
<rect x="0" y="${POOL_Y}" width="${W}" height="${H - POOL_Y}" fill="url(#poolglow)"/>
${reflections}
${caustics}
${tiles}${ledStrip}
<ellipse cx="930" cy="${POOL_Y + 34}" rx="90" ry="12" fill="none" stroke="#bff6ff" stroke-width="3" class="ripple"/>
<ellipse cx="930" cy="${POOL_Y + 34}" rx="55" ry="7" fill="none" stroke="#ffffff" stroke-width="2" class="ripple" style="animation-delay:-0.3s"/>
${swing()}
${plant(40, 1010, 1.4, false)}
${plant(1570, 1010, 1.3, true)}
</svg>
`;
fs.writeFileSync(new URL("../public/img/home-scene.svg", import.meta.url), svg);
console.log("home-scene.svg", (svg.length / 1024).toFixed(1), "KB");

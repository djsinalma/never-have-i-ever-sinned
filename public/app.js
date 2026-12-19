// Never Have I Ever Sinned client. Vanilla JS, no build step. All game logic lives on the server;
// this file only renders state and sends player actions.

// Must match src/build.ts. A different server build makes the page reload itself.
const BUILD = "2026-12-19.2";

import * as Fx from "/fx.js?v=2026-12-19.2";
import * as Stage from "/stage.js?v=2026-12-19.2";
// Sin Radio lives on sinlash (one playlist for all three games).
Fx.setRadio("https://sinlash.sinalma-official.workers.dev/audio/radio.json");

const $app = document.getElementById("app");
const $toast = document.getElementById("toast");
const params = new URLSearchParams(location.search);
// When embedded in the shop, the theme passes the page URL so invite links point to the shop.
const SHARE_BASE = params.get("share") || location.origin + location.pathname;

let ws = null;
let state = null;
let session = null; // { code, pid, token, name }
let clockOffset = 0;
let screenKey = "";
let retry = 0;
let retryTimer = null;
let wantSocket = false;
let ui = { categories: null, infoDeck: null };

// ---- helpers ------------------------------------------------------------------
function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k === "html") el.innerHTML = v; // only ever used with static strings
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  return el;
}
const pad2 = (n) => String(n).padStart(2, "0");
const me = () => state?.players.find((p) => p.id === state.me);
const isHost = () => state && state.hostId === state.me;
const avatar = (p, size) => p.avatar
  ? h("img", { class: `avatar avatar--img${size ? " avatar--" + size : ""}`, src: avSrc(p.avatar), alt: "", "aria-hidden": "true" })
  : h("span", { class: `avatar c${p.color % 8}`, "aria-hidden": "true" }, (p.name || "?")[0].toUpperCase());

// Avatar art URL, versioned so phones never keep showing an old drawing.
function avSrc(id) { return `/img/avatars/${id}.webp?v=${BUILD}`; }
const CROWN_SVG = '<svg viewBox="0 0 24 18" aria-hidden="true"><path d="M2 16 L1 4 L7 9 L12 1 L17 9 L23 4 L22 16Z" fill="#ffd84a" stroke="#121212" stroke-width="1.6" stroke-linejoin="round"/><circle cx="12" cy="11" r="1.8" fill="#fc048c"/></svg>';
function crownIcon(cls = "") { const el = h("span", { class: `crown ${cls}` }); el.innerHTML = CROWN_SVG; return el; }
// Devil horns for the Biggest Sinner, a halo for the Saint.
const HORNS_SVG = '<svg viewBox="0 0 32 18" aria-hidden="true"><path d="M3 17 C2 9 4 3 9 1 C8 6 9 10 13 14Z" fill="#fc048c" stroke="#121212" stroke-width="1.6" stroke-linejoin="round"/><path d="M29 17 C30 9 28 3 23 1 C24 6 23 10 19 14Z" fill="#fc048c" stroke="#121212" stroke-width="1.6" stroke-linejoin="round"/></svg>';
const HALO_SVG = '<svg viewBox="0 0 32 14" aria-hidden="true"><ellipse cx="16" cy="7" rx="13" ry="4.5" fill="none" stroke="#121212" stroke-width="5"/><ellipse cx="16" cy="7" rx="13" ry="4.5" fill="none" stroke="#ffd84a" stroke-width="2.6"/></svg>';
function hornsIcon(cls = "") { const el = h("span", { class: `crown horns ${cls}` }); el.innerHTML = HORNS_SVG; return el; }
function haloIcon(cls = "") { const el = h("span", { class: `crown halo ${cls}` }); el.innerHTML = HALO_SVG; return el; }

// Character-select roster (art in /img/avatars, film renders, see scripts/avatars.mjs for ids).
const ROSTER = [
  {
    "id": "sin-alma",
    "name": "Sin Alma",
    "tag": "your idol's favorite dj. born to sin!",
    "crown": "king"
  },
  {
    "id": "fur-fifi",
    "name": "SixSeven",
    "tag": "Arrived Friday, leaves Tuesday",
    "crown": "queen"
  },
  {
    "id": "tracksuit-tobi",
    "name": "Parasexx",
    "tag": "Whistle at every drop",
    "crown": "king"
  },
  {
    "id": "kinky-karo",
    "name": "Kinky K",
    "tag": "Knows every darkroom by name, position and taste.",
    "crown": "queen"
  },
  {
    "id": "latex-lana",
    "name": "Latex Lana",
    "tag": "Dress code is a lifestyle",
    "crown": "queen"
  },
  {
    "id": "afterhours-andy",
    "name": "Afterhours Arti",
    "tag": "Still going, somehow",
    "crown": "king"
  },
  {
    "id": "wodka-willy",
    "name": "Wodka Willy",
    "tag": "Just one more round",
    "crown": "king"
  },
  {
    "id": "hinge-heidi",
    "name": "Hinge Heidi",
    "tag": "Swiping between sets",
    "crown": "queen"
  },
  {
    "id": "poly-pascal",
    "name": "Poly Pascal",
    "tag": "Brought his partner, her partner and their partner",
    "crown": "king"
  },
  {
    "id": "horny-hannah",
    "name": "Horny Hannah",
    "tag": "Already flirting with the bouncer",
    "crown": "queen"
  },
  {
    "id": "sidequest-simon",
    "name": "Sidequest Simon",
    "tag": "Went for a lighter, came back with a band",
    "crown": "king"
  },
  {
    "id": "promiscuous-phil",
    "name": "Promiscuous P",
    "tag": "Shirt off by the second drop",
    "crown": "king"
  },
  {
    "id": "acrobatic-anna",
    "name": "Acrobatic Anna",
    "tag": "Best moves, right behind the decks",
    "crown": "queen"
  },
  {
    "id": "rambling-rosalie",
    "name": "Rambling Rosalie",
    "tag": "Long story short... it's not short",
    "crown": "queen"
  },
  {
    "id": "ursa",
    "name": "Kuma",
    "tag": "Free hugs, all night long",
    "crown": "queen"
  },
  {
    "id": "vesper",
    "name": "Vesper",
    "tag": "Only comes out after dark",
    "crown": "queen"
  }
];

// Booster-pack motifs, drawn as bold-outline icons (viewBox 0 0 64 64).
const MOTIFS = {
  discoball: `<line x1="32" y1="2" x2="32" y2="12" stroke="#121212" stroke-width="3"/><circle cx="32" cy="34" r="22" fill="#d9d9e6" stroke="#121212" stroke-width="3"/><g stroke="#121212" stroke-width="1.6" fill="none"><ellipse cx="32" cy="34" rx="22" ry="8"/><ellipse cx="32" cy="34" rx="22" ry="16"/><ellipse cx="32" cy="34" rx="8" ry="22"/><ellipse cx="32" cy="34" rx="16" ry="22"/></g><g fill="#00e0ff"><rect x="20" y="24" width="5" height="5"/><rect x="38" y="38" width="5" height="5"/></g><g fill="#fc048c"><rect x="34" y="20" width="5" height="5"/><rect x="22" y="40" width="5" height="5"/></g><path d="M52 10 l2 -5 l2 5 l5 2 l-5 2 l-2 5 l-2 -5 l-5 -2z" fill="#fff"/>`,
  donut: `<circle cx="32" cy="34" r="24" fill="#f2b16b" stroke="#121212" stroke-width="3"/><path d="M12 30 C14 16 26 10 34 10 C48 10 56 22 56 32 C52 30 50 36 46 34 C42 32 40 38 36 36 C30 34 28 40 22 36 C18 34 16 30 12 30Z" fill="#fc048c" stroke="#121212" stroke-width="3"/><circle cx="32" cy="34" r="8" fill="#121212"/><g stroke-width="3" stroke-linecap="round"><line x1="22" y1="20" x2="26" y2="18" stroke="#00e0ff"/><line x1="40" y1="18" x2="43" y2="21" stroke="#fff"/><line x1="46" y1="27" x2="49" y2="25" stroke="#ffd84a"/><line x1="18" y1="27" x2="21" y2="29" stroke="#fff"/></g><path d="M48 46 C52 44 56 46 57 50 C54 54 50 54 48 52 C46 50 46 48 48 46Z" fill="#121212"/>`,
  lips: `<path d="M6 30 C14 18 24 16 32 22 C40 16 50 18 58 30 C50 46 40 52 32 52 C24 52 14 46 6 30Z" fill="#fc048c" stroke="#121212" stroke-width="3"/><path d="M8 30 C20 34 44 34 56 30" fill="none" stroke="#121212" stroke-width="3"/><path d="M18 24 C22 22 26 22 28 24" stroke="#fff" stroke-width="2.5" fill="none" stroke-linecap="round" opacity="0.8"/><path d="M22 42 C28 44 34 44 40 42" stroke="#fff" stroke-width="2.5" fill="none" stroke-linecap="round" opacity="0.5"/><path d="M50 8 C46 12 46 16 50 18 C54 16 54 12 50 8Z" fill="#00e0ff" stroke="#121212" stroke-width="2"/>`,
  crown: `<path d="M8 46 L6 18 L20 30 L32 10 L44 30 L58 18 L56 46Z" fill="#ffd84a" stroke="#121212" stroke-width="3" stroke-linejoin="round"/><rect x="8" y="46" width="48" height="8" rx="2" fill="#fc048c" stroke="#121212" stroke-width="3"/><circle cx="32" cy="34" r="4" fill="#00e0ff" stroke="#121212" stroke-width="2"/><circle cx="18" cy="38" r="3" fill="#fc048c" stroke="#121212" stroke-width="2"/><circle cx="46" cy="38" r="3" fill="#fc048c" stroke="#121212" stroke-width="2"/><path d="M54 6 l2 -4 l2 4 l4 2 l-4 2 l-2 4 l-2 -4 l-4 -2z" fill="#fff"/>`,
  star: `<path d="M32 4 L40 24 L60 26 L44 40 L50 60 L32 48 L14 60 L20 40 L4 26 L24 24Z" fill="#ffd84a" stroke="#121212" stroke-width="3" stroke-linejoin="round"/>`,
  cherry: `<path d="M22 40 C26 22 34 12 46 8 M42 42 C42 28 44 16 46 8" fill="none" stroke="#2f6b2f" stroke-width="3"/><circle cx="22" cy="44" r="12" fill="#fc048c" stroke="#121212" stroke-width="3"/><circle cx="42" cy="46" r="12" fill="#fc048c" stroke="#121212" stroke-width="3"/><circle cx="18" cy="40" r="3" fill="#fff" opacity="0.8"/><circle cx="38" cy="42" r="3" fill="#fff" opacity="0.8"/>`,
  fire: `<path d="M32 4 C36 18 50 24 50 40 C50 52 42 60 32 60 C22 60 14 52 14 40 C14 30 20 24 24 18 C26 26 28 28 32 30 C30 20 30 12 32 4Z" fill="#ff7a3d" stroke="#121212" stroke-width="3"/><path d="M32 30 C36 38 42 40 42 48 C42 54 38 58 32 58 C26 58 22 54 22 48 C22 42 28 40 32 30Z" fill="#ffd84a"/>`,
  skull: `<path d="M12 30 C12 16 22 6 32 6 C42 6 52 16 52 30 C52 38 48 42 46 44 L46 54 L18 54 L18 44 C16 42 12 38 12 30Z" fill="#f2f2f2" stroke="#121212" stroke-width="3"/><circle cx="24" cy="30" r="6" fill="#fc048c"/><circle cx="40" cy="30" r="6" fill="#fc048c"/><path d="M30 40 L32 36 L34 40Z" fill="#121212"/><path d="M26 54 L26 48 M32 54 L32 48 M38 54 L38 48" stroke="#121212" stroke-width="2.5"/>`,
};

function pack(c, { selected = false, onclick = null } = {}) {
  const el = h(onclick ? "button" : "div", {
    class: `pack pack--${c.color || "pink"} ${selected ? "is-on" : ""}`, onclick, type: onclick ? "button" : null,
    "aria-pressed": onclick ? String(selected) : null, "aria-label": `${c.name} deck`,
  },
    h("span", { class: "pack__body" },
      h("img", { class: "pack__logo", src: `/img/nhies-logo.svg?v=${BUILD}`, alt: "" }),
      h("span", { class: "pack__art", html: `<svg viewBox="0 0 64 64" aria-hidden="true">${MOTIFS[c.art] || MOTIFS.star}</svg>` }),
      h("span", { class: "pack__name" }, c.name.replace(/\s*·.*$/, "")),
      h("span", { class: "pack__count" }, `${c.prompts ?? "?"} sins`),
    ),
    h("span", { class: "pack__shine", "aria-hidden": "true" }),
    selected ? h("span", { class: "pack__check", "aria-hidden": "true" }, "✓") : null,
  );
  return el;
}

function toast(msg, ms = 2600) {
  $toast.textContent = msg;
  $toast.hidden = false;
  clearTimeout(toast.t);
  toast.t = setTimeout(() => ($toast.hidden = true), ms);
}

function saveSession() { if (session) localStorage.setItem("nhies:" + session.code, JSON.stringify(session)); localStorage.setItem("nhies:name", session?.name || ""); }
function loadSession(code) { try { return JSON.parse(localStorage.getItem("nhies:" + code) || "null"); } catch { return null; } }

function send(msg) { if (ws?.readyState === 1) ws.send(JSON.stringify(msg)); else toast("Reconnecting…"); }

// ---- connection ---------------------------------------------------------------
function connect() {
  wantSocket = true;
  clearTimeout(retryTimer);
  if (ws && ws.readyState <= 1) { ws.onclose = null; ws.close(); }
  const proto = location.protocol === "https:" ? "wss" : "ws";
  ws = new WebSocket(`${proto}://${location.host}/api/rooms/${session.code}/ws`);
  ws.onopen = () => {
    retry = 0;
    ws.send(JSON.stringify(session.present ? { t: "present" } : { t: "join", name: session.name, pid: session.pid, token: session.token }));
  };
  ws.onmessage = (e) => {
    const msg = JSON.parse(e.data);
    if (msg.build && msg.build !== BUILD) {
      // Old page open in a tab: reload once to get the current game.
      const key = "nhies:reloaded:" + msg.build;
      if (!sessionStorage.getItem(key)) { sessionStorage.setItem(key, "1"); location.reload(); return; }
    }
    if (msg.t === "welcome" && msg.screen) { /* Presentation Mode: nothing to remember */ }
    else if (msg.t === "welcome") { session.pid = msg.pid; session.token = msg.token; saveSession(); }
    else if (msg.t === "state") {
      clockOffset = msg.serverNow - Date.now();
      const prev = state;
      state = msg;
      if (state.screen) stageOnState(prev, state);
      render();
      fxOnState(prev, state);
    }
    else if (msg.t === "react") stageOnReact(msg);
    else if (msg.t === "error") {
      if (msg.code === "no_room" || msg.code === "full") { leave(); toast(msg.message, 4000); }
      else toast(msg.message);
    } else if (msg.t === "kicked") { leave(); toast("The host removed you from the room."); }
  };
  ws.onclose = (e) => {
    if (!wantSocket || e.code === 4404 || e.code === 4000 || e.code === 4410) return;
    retry++;
    retryTimer = setTimeout(connect, Math.min(8000, 500 * 2 ** retry));
  };
}

function leave() {
  wantSocket = false;
  ws?.close();
  if (session && !session.present) localStorage.removeItem("nhies:" + session.code);
  session = null; state = null; screenKey = "";
  Fx.radio(false); Fx.setRole("phone");
  document.body.classList.remove("is-present", "is-present-lobby");
  history.replaceState(null, "", location.pathname + (params.get("share") ? "?share=" + encodeURIComponent(params.get("share")) : ""));
  renderHome();
}

async function joinRoom(code, name) {
  code = code.toUpperCase().replace(/[^A-Z]/g, "");
  if (code.length !== 4) return toast("Room codes have 4 letters.");
  const res = await fetch(`/api/rooms/${code}`).then((r) => r.json()).catch(() => null);
  if (!res?.exists) return toast("Room not found. Check the code.");
  const prev = loadSession(code);
  session = prev && prev.pid ? { ...prev, name: name || prev.name } : { code, name };
  saveSession();
  const u = new URL(location.href); u.searchParams.set("room", code); history.replaceState(null, "", u);
  connect();
}

async function createRoom(name) {
  const res = await fetch("/api/rooms", { method: "POST" }).then((r) => r.json()).catch(() => null);
  if (!res?.code) return toast("Couldn't open a room. Try again.");
  await joinRoom(res.code, name);
}

// ---- timer loop -----------------------------------------------------------------
function tick() {
  requestAnimationFrame(tick);
  if (!state?.phaseEndsAt) return;
  const left = Math.max(0, state.phaseEndsAt - (Date.now() + clockOffset));
  const total = tick.total || 1;
  document.querySelectorAll("[data-timer-bar]").forEach((b) => {
    b.style.transform = `scaleX(${Math.min(1, left / total)})`;
    b.classList.toggle("low", left < 10000);
  });
  document.querySelectorAll("[data-secs]").forEach((s) => {
    const n = Math.ceil(left / 1000);
    s.textContent = n;
    s.classList.toggle("low", n <= 10);
  });
  fxTick(Math.ceil(left / 1000));
  if (state.screen) Stage.tense(["answer", "buddy"].includes(state.phase) && left > 0 && left <= 5500);
}
requestAnimationFrame(tick);

function tableScene(players) {
  const seated = players.filter((p) => p.connected);
  const seats = Math.max(4, seated.length + (seated.length < 10 ? 1 : 0));
  const back = [], front = [];
  for (let i = 0; i < Math.min(seats, 10); i++) (i % 2 ? front : back).push(seated[i] || null);
  const seat = (p, i, row) => p
    ? h("div", { class: `seat seat--${row} ${p.id === state.me ? "is-me" : ""}`, style: `animation-delay:${-(i * 0.37).toFixed(2)}s` },
        h("img", { class: "seat__av", src: avSrc(p.avatar), alt: "" }),
        h("span", { class: "seat__name" }, p.id === state.hostId ? "★ " : "", p.name))
    : h("div", { class: `seat seat--${row} seat--empty` }, h("span", { class: "seat__ghost" }, "+"), h("span", { class: "seat__name" }, "free seat"));
  const mugs = Array.from({ length: Math.max(2, seated.length) }, (_, i) => `<g transform="translate(${40 + i * (320 / Math.max(2, seated.length))} 6)"><rect width="16" height="22" rx="3" fill="#ffc94a" stroke="#140a16" stroke-width="2"/><rect width="16" height="6" fill="#fff"/><path d="M16 6 h5 a3 3 0 0 1 3 3 v5 a3 3 0 0 1 -3 3 h-5" fill="none" stroke="#140a16" stroke-width="2"/></g>`).join("");
  const table = h("div", { class: "tablescene__table" });
  table.innerHTML = `<svg viewBox="0 0 400 70" preserveAspectRatio="none" aria-hidden="true"><path d="M18 26 L382 26 L398 46 L2 46Z" fill="#b8703e" stroke="#140a16" stroke-width="3" stroke-linejoin="round"/><path d="M18 26 L382 26 L386 31 L14 31Z" fill="#e0a070"/><path d="M2 46 L398 46 L398 54 L2 54Z" fill="#7a4228" stroke="#140a16" stroke-width="3"/><path d="M40 54 L30 70 M360 54 L370 70" stroke="#4a2414" stroke-width="6"/>${mugs}</svg>`;
  return h("div", { class: "tablescene", "aria-label": `${seated.length} players at the table` },
    h("div", { class: "tablescene__row tablescene__row--back" }, back.map((p, i) => seat(p, i * 2, "back"))),
    table,
    h("div", { class: "tablescene__row tablescene__row--front" }, front.map((p, i) => seat(p, i * 2 + 1, "front"))),
  );
}

function confetti() {
  const box = h("div", { class: "confetti", "aria-hidden": "true" });
  const colors = ["#fc048c", "#00e0ff", "#ffffff", "#fc048c"];
  for (let i = 0; i < 70; i++) {
    const s = h("i");
    s.style.left = Math.random() * 100 + "vw";
    s.style.background = colors[i % colors.length];
    s.style.animationDuration = 2.2 + Math.random() * 2.5 + "s";
    s.style.animationDelay = Math.random() * 0.8 + "s";
    box.append(s);
  }
  document.body.append(box);
  setTimeout(() => box.remove(), 6000);
}


// ---- screens ---------------------------------------------------------------------
const OPENER = "Never have I ever";
const sinLabel = (n) => `${n} sin${n === 1 ? "" : "s"}`;
const byId = (id) => state.players.find((p) => p.id === id);
const nameOf = (id) => byId(id)?.name ?? "someone";
const sinnerIds = () => state.round?.sinners || [];
const isSinner = (p) => sinnerIds().includes(p.id);

function renderHome() {
  $app.replaceChildren();
  document.body.classList.add("is-home");
  document.body.dataset.bg = "home";
  const name = localStorage.getItem("nhies:name") || "";
  const presetCode = (params.get("room") || "").toUpperCase();
  const nameIn = h("input", { class: "input", id: "name", maxlength: 16, placeholder: "Your name", autocomplete: "nickname", value: name, enterkeyhint: "next" });
  const codeIn = h("input", { class: "input input--code", id: "code", maxlength: 4, placeholder: "CODE", autocapitalize: "characters", autocomplete: "off", value: presetCode, inputmode: "text" });
  const getName = () => {
    const n = nameIn.value.trim();
    if (!n) { toast("Pick a name first."); nameIn.focus(); return null; }
    return n;
  };
  const screen = h("section", { class: "screen" },
    h("div", { class: "logo" },
      h("h1", { class: "logo__mark" }, h("img", { src: `/img/nhies-logo.svg?v=${BUILD}`, alt: "Never Have I Ever Sinned", width: 640, height: 230 })),
      h("p", { class: "logo__tag" }, "Confess. ", h("b", {}, "Drink."), " Repeat."),
      h("p", { class: "age" }, h("span", { class: "age__badge" }, "18+"), "Adult content. Drink responsibly, water counts."),
    ),
    h("div", { class: "card home-join" },
      h("label", { class: "label", for: "name" }, "Your name"),
      nameIn,
      presetCode
        ? h("button", { class: "btn", onclick: () => { const n = getName(); if (n) joinRoom(codeIn.value, n); } }, `Join room ${presetCode}`)
        : h("button", { class: "btn", onclick: () => { const n = getName(); if (n) createRoom(n); } }, "Start a room"),
      h("div", { class: "divider pixel" }, presetCode ? "or other code" : "or join one"),
      h("div", { class: "row" },
        codeIn,
        h("button", { class: "btn btn--ghost", style: "width:auto;flex:none", onclick: () => { const n = getName(); if (n) joinRoom(codeIn.value, n); } }, "Join"),
      ),
    ),
    h("details", { class: "card" },
      h("summary", { class: "row", style: "justify-content:space-between" }, h("span", { class: "eyebrow" }, "How to play"), h("span", { class: "pixel muted" }, "+")),
      h("ol", { class: "steps" },
        h("li", {}, h("span", { class: "pixel" }, "01"), h("span", {}, "Grab 2 to 12 friends (18+). Everyone plays on their own phone.")),
        h("li", {}, h("span", { class: "pixel" }, "02"), h("span", {}, "A confession pops up: \"Never have I ever…\". Tap \"I have\" or \"Never\". Everyone sees your answer, live. No hiding.")),
        h("li", {}, h("span", { class: "pixel" }, "03"), h("span", {}, "Guilty? Drink and score a sin point. The only sinner in the room gets a bonus point.")),
        h("li", {}, h("span", { class: "pixel" }, "04"), h("span", {}, "After each round the Biggest Sinner picks a drinking buddy, who drinks along every time they drink.")),
        h("li", {}, h("span", { class: "pixel" }, "05"), h("span", {}, "Most sin points after the last round: Biggest Sinner of the Night.")),
      ),
    ),
    h("button", { class: "card present-entry", onclick: () => renderPresentSetup() },
      tvIcon("tv--lg"),
      h("span", {}, h("span", { class: "eyebrow" }, "Presentation Mode"), h("span", { class: "present-entry__txt" }, "Cast the game to a TV or beamer. This screen watches, everyone plays on their phone.")),
      h("span", { class: "pixel muted" }, ">")),
    h("p", { class: "foot" }, h("a", { href: "https://sinalma.berlin", target: "_blank", rel: "noopener" }, "a sin alma game · sin in paradise")),
  );
  $app.append(screen);
}

function hud(withTimer = true) {
  const idx = state.round ? state.round.index : -1;
  return h("div", { class: "hud-wrap" },
    h("div", { class: "hud" },
      h("div", { class: "pips", "aria-label": `Round ${idx + 1} of ${state.totalRounds}` },
        Array.from({ length: state.totalRounds }, (_, i) => h("span", { class: `pip ${i < idx ? "done" : i === idx ? "now" : ""}` }))),
      h("div", { class: "row" },
        isHost() && ["intro", "answer", "reveal", "results", "buddy"].includes(state.phase)
          ? h("button", { class: "btn btn--ghost btn--small", onclick: () => send({ t: "skip" }), title: "Host: skip to the next step" }, "skip >") : null,
        withTimer && state.phaseEndsAt ? h("span", { class: "secs", "data-secs": "" }, "") : null,
        h("span", { class: "score-chip" }, sinLabel(me()?.score ?? 0)),
      ),
    ),
    withTimer && state.phaseEndsAt ? h("div", { class: "timer" }, h("div", { class: "timer__bar", "data-timer-bar": "" })) : null,
    buddyBar(),
  );
}

// Reminder of the drinking-buddy chains that are active this round.
function buddyBar() {
  if (!["answer", "reveal"].includes(state.phase)) return null;
  const chains = state.players.filter((p) => p.buddy);
  if (!chains.length) return null;
  return h("div", { class: "lawbar" }, hornsIcon(), h("span", {}, chains.flatMap((p, i) => [i ? " · " : "", h("b", {}, p.name), ` drinks → ${nameOf(p.buddy)} drinks too`])));
}

// QR code with the invite link: friends scan it with their camera and land on the join screen.
function qrBox(url) {
  if (typeof qrcode !== "function") return null;
  const qr = qrcode(0, "M");
  qr.addData(url);
  qr.make();
  const n = qr.getModuleCount(), m = 2;
  let d = "";
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.isDark(y, x)) d += `M${x + m} ${y + m}h1v1h-1z`;
  const box = h("figure", { class: "qr", role: "button", tabindex: "0", title: "Show big", onclick: () => qrFull(box.querySelector("svg").outerHTML) });
  box.innerHTML = `<svg viewBox="0 0 ${n + 2 * m} ${n + 2 * m}" shape-rendering="crispEdges" role="img" aria-label="QR code to join room ${state.code}"><rect width="100%" height="100%" fill="#fff"/><path d="${d}" fill="#121212"/></svg>`;
  box.append(h("figcaption", { class: "label" }, "scan to join · no typing"));
  return box;
}
function qrFull(svg) {
  const el = h("div", { class: "qr-full", onclick: () => el.remove() },
    h("span", { class: "eyebrow" }, "scan to join"), h("div", { class: "qr-full__code", html: svg }),
    h("span", { class: "code-box__code" }, state.code), h("span", { class: "muted" }, "Tap anywhere to close"));
  document.body.append(el);
}

function renderLobby() {
  const host = isHost();
  const players = state.players;
  const enough = players.filter((p) => p.connected).length >= 2;
  if (!ui.categories) {
    ui.categories = [];
    fetch("/api/categories").then((r) => r.json()).then((c) => { ui.categories = c; screenKey = ""; render(); }).catch(() => {});
  }
  const shareUrl = `${SHARE_BASE}${SHARE_BASE.includes("?") ? "&" : "?"}room=${state.code}`;
  const share = async () => {
    const data = { title: "Never Have I Ever Sinned", text: `Join my Never Have I Ever Sinned room ${state.code}. Confess. Drink. Repeat.`, url: shareUrl };
    try {
      if (navigator.share) await navigator.share(data);
      else { await navigator.clipboard.writeText(shareUrl); toast("Invite link copied."); }
    } catch { /* cancelled */ }
  };
  const mine = me();
  const pick = ROSTER.find((a) => a.id === mine?.avatar) || ROSTER[0];
  const chosen = new Set(state.categoryIds || []);
  const decks = ui.categories || [];
  const shown = decks.find((d) => d.id === ui.infoDeck) || decks.find((d) => chosen.has(d.id)) || decks[0];
  const toggleDeck = (id) => {
    const next = new Set(chosen);
    next.has(id) ? next.delete(id) : next.add(id);
    ui.infoDeck = id;
    send({ t: "decks", ids: [...next] });
  };
  return h("section", { class: "screen" },
    h("div", { class: "row", style: "justify-content:space-between" },
      h("span", { class: "eyebrow" }, state.gameNo ? "back in the lobby" : "lobby"),
      h("button", { class: "link", onclick: () => leave() }, "Leave"),
    ),
    h("div", { class: "code-box" },
      h("span", { class: "label" }, "Room code"),
      h("span", { class: "code-box__code" }, state.code),
      qrBox(shareUrl),
      h("button", { class: "btn btn--ghost btn--small", onclick: share }, "Invite friends"),
    ),
    presentChip(),
    h("div", { class: "card select" },
      h("span", { class: "eyebrow" }, "Choose your sinner"),
      h("div", { class: "select__hero" },
        h("img", { class: "select__big", src: avSrc(pick.id), alt: pick.name }),
        h("div", {}, h("p", { class: "select__name" }, pick.name), h("p", { class: "muted" }, pick.tag), h("p", { class: "pixel select__you" }, `player · ${mine?.name ?? ""}`))),
      h("div", { class: "select__grid" }, ROSTER.map((a) => {
        const others = players.filter((p) => p.avatar === a.id && p.id !== state.me);
        return h("button", { class: `select__opt ${a.id === pick.id ? "is-on" : ""}`, "aria-label": a.name, "aria-pressed": String(a.id === pick.id), onclick: () => send({ t: "avatar", id: a.id }) },
          h("img", { src: avSrc(a.id), alt: "" }),
          others.length ? h("span", { class: "select__taken" }, others.map((o) => o.name[0].toUpperCase()).join("")) : null);
      })),
    ),
    h("div", { class: "card" },
      h("div", { class: "row", style: "justify-content:space-between" },
        h("span", { class: "label" }, `Players ${players.length}/12`),
        h("span", { class: "label" }, enough ? "ready" : "need 2+")),
      tableScene(players),
      h("ul", { class: "players" }, players.map((p) =>
        h("li", { class: `player ${p.connected ? "" : "off"}` }, avatar(p),
          h("span", { class: "player__name" }, p.name),
          p.id === state.hostId ? h("span", { class: "player__tag" }, "host") : p.id === state.me ? h("span", { class: "player__tag" }, "you") : null,
          host && p.id !== state.me ? h("button", { class: "player__x", "aria-label": `Remove ${p.name}`, onclick: () => send({ t: "kick", pid: p.id }) }, "×") : null,
        ))),
    ),
    decks.length ? h("div", { class: "card" },
      h("div", { class: "row", style: "justify-content:space-between" },
        h("span", { class: "eyebrow" }, "Sin decks"),
        h("span", { class: "label" }, chosen.size ? `${chosen.size} picked` : "all decks")),
      h("div", { class: "packs" }, decks.map((d) => pack(d, { selected: chosen.has(d.id), onclick: host ? () => toggleDeck(d.id) : () => { ui.infoDeck = d.id; screenKey = ""; render(); } }))),
      shown ? h("div", { class: "deckinfo" }, h("p", { class: "deckinfo__name" }, shown.name), h("p", { class: "muted" }, shown.description || "")) : null,
      h("p", { class: "muted", style: "font-size:13px" }, host ? "Tap packs to pick the decks for this game. None picked = all decks." : "The host picks the decks."),
    ) : null,
    h("div", { class: "card" },
      h("span", { class: "label" }, "The run"),
      h("ol", { class: "steps" },
        h("li", {}, h("span", { class: "pixel" }, "01"), h("span", {}, `${state.totalRounds} rounds, ${state.perRound} confessions each. Answers are open for everyone to see.`)),
        h("li", {}, h("span", { class: "pixel" }, "02"), h("span", {}, "Guilty = drink + 1 sin point. Only sinner in the room = +1 bonus.")),
        h("li", {}, h("span", { class: "pixel" }, "03"), h("span", {}, "Biggest Sinner of each round picks a drinking buddy for the next one."))),
      h("p", { class: "muted", style: "font-size:13px" }, "What's said in the game stays in the game. Not drinking? Water counts."),
    ),
    h("div", { class: "sticky-cta" },
      host
        ? h("button", { class: "btn", disabled: !enough, onclick: () => send({ t: "start", categoryIds: state.categoryIds || [] }) }, enough ? "Start the game" : "Waiting for players")
        : h("p", { class: "pixel center muted", style: "text-align:center" }, "Waiting for the host to start…"),
    ),
  );
}

function renderIntro() {
  const r = state.round;
  const chains = state.players.filter((p) => p.buddy);
  return h("section", { class: "screen" }, hud(false),
    h("div", { class: "intro" },
      h("span", { class: "intro__num" }, `Round ${pad2(r.index + 1)} / ${pad2(state.totalRounds)}`),
      h("h2", { class: "intro__title" }, r.index + 1 === state.totalRounds ? "Last call" : r.index === 0 ? "Confess" : "Sin harder"),
      h("p", { class: "intro__rules" }, `${r.total} confessions. Tap "I have" or "Never". Everyone sees it. Guilty drinks.`),
      chains.length ? h("div", { class: "card card--law" },
        h("div", { class: "row" }, hornsIcon("crown--lg"), h("span", { class: "eyebrow" }, "Drinking buddies this round")),
        chains.map((p) => h("div", { class: "chain" }, avatar(p), h("span", { class: "chain__link", "aria-hidden": "true" }, "⛓"), avatar(byId(p.buddy) || { name: "?", color: 7 }),
          h("p", {}, h("b", {}, nameOf(p.buddy)), " drinks every time ", h("b", {}, p.name), " drinks."))),
      ) : null,
      h("span", { class: "pixel muted" }, "get ready ", h("span", { "data-secs": "" }, "")),
    ),
  );
}

function statementCard(t) {
  return h("div", { class: "card card--pink confess" },
    h("div", { class: "row", style: "justify-content:space-between" }, h("span", { class: "label" }, OPENER + "…"), h("span", { class: "pixel muted" }, `${t.number}/${state.round.total}`)),
    h("p", { class: "prompt confess__text" }, t.text, "."));
}

// Live, open answers: everyone sees who tapped what.
function verdictBoard() {
  const people = state.players.filter((p) => p.connected || p.answer);
  const col = (key, title) => h("div", { class: `verdict__col verdict__col--${key}` },
    h("span", { class: "label" }, title),
    h("div", { class: "verdict__list" }, people.filter((p) => (p.answer || "waiting") === key).map((p) =>
      h("span", { class: `verdict__p ${p.id === state.me ? "is-me" : ""}` }, avatar(p), h("span", {}, p.name)))));
  return h("div", { class: "verdict", "data-dyn": "verdict" },
    col("guilty", "I have 😈"), col("innocent", "Never 😇"),
    people.some((p) => !p.answer) ? col("waiting", "Thinking…") : null);
}

function renderAnswer() {
  const t = state.turn;
  const mine = t.mine;
  const tap = (a) => { Fx.fx(a === "guilty" ? "lock" : "select"); send({ t: "answer", a }); };
  // Swipe the confession: right = "I have", left = "Never". The buttons below do the same.
  const card = Fx.swipe(statementCard(t), { disabled: !!mine, onRight: () => send({ t: "answer", a: "guilty" }), onLeft: () => send({ t: "answer", a: "innocent" }) });
  return h("section", { class: "screen" }, hud(),
    card,
    mine ? null : h("p", { class: "pixel muted swipe-hint", "aria-hidden": "true" }, h("span", {}, "« never"), h("span", {}, "swipe"), h("span", {}, "i have »")),
    h("div", { class: "vote2" },
      h("button", { class: `vote2__btn vote2__btn--guilty ${mine === "guilty" ? "is-on" : ""}`, disabled: !!mine, "data-fx-tap": "off", onclick: () => tap("guilty") }, h("span", { class: "vote2__icon" }, "😈"), h("span", {}, "I have")),
      h("button", { class: `vote2__btn vote2__btn--innocent ${mine === "innocent" ? "is-on" : ""}`, disabled: !!mine, "data-fx-tap": "off", onclick: () => tap("innocent") }, h("span", { class: "vote2__icon" }, "😇"), h("span", {}, "Never")),
    ),
    mine ? h("p", { class: "pixel muted", style: "text-align:center" }, mine === "guilty" ? "guilty as charged" : "pure as snow… sure") : h("p", { class: "muted", style: "text-align:center;font-size:13px" }, "Be honest. Everyone sees your answer."),
    verdictBoard(),
  );
}

function renderReveal() {
  const t = state.turn;
  const res = t.result;
  const sips = res.sips || {};
  const drinkers = Object.keys(sips).map(byId).filter(Boolean).sort((a, b) => sips[b.id] - sips[a.id]);
  const sc = state.scoring || {};
  const everyone = res.guilty.length && res.guilty.length === state.players.filter((p) => p.answer).length && res.guilty.length > 1;
  const parts = [hud(), statementCard(t)];
  if (!res.guilty.length) {
    parts.push(h("div", { class: "locked" }, h("div", { class: "locked__icon" }, "😇"), h("p", { class: "pixel" }, "Nobody? Really?"), h("p", { class: "muted" }, "A room full of saints. Nobody drinks.")));
  } else {
    parts.push(h("div", { class: "card card--shot" },
      h("span", { class: "eyebrow" }, everyone ? "everybody's guilty" : res.lone ? "lone sinner" : "drink up"),
      res.lone ? h("p", { class: "shot__text" }, `Only ${nameOf(res.lone)}! +${sc.loneSinnerBonus ?? 1} bonus sin point.`) : null,
      h("ul", { class: "drinkers" }, drinkers.map((p, i) => {
        const own = res.guilty.includes(p.id);
        const forWho = p.buddyOf && res.guilty.includes(p.buddyOf) ? nameOf(p.buddyOf) : null;
        return h("li", { class: "drinker", style: `animation-delay:${i * 0.12}s` }, avatar(p),
          h("span", { class: "drinker__name" }, p.name,
            h("span", { class: "muted drinker__why" }, own && forWho ? `guilty + buddy of ${forWho}` : own ? "guilty" : `buddy of ${forWho}`)),
          h("span", { class: "drinker__sips" }, "🍸".repeat(Math.min(3, sips[p.id]))));
      })),
    ));
  }
  const saints = state.players.filter((p) => p.answer === "innocent" && !sips[p.id]);
  if (saints.length && res.guilty.length) parts.push(h("p", { class: "muted", style: "text-align:center;font-size:14px" }, "😇 ", saints.map((p) => p.name).join(", "), saints.length > 1 ? " stay sober. Allegedly." : " stays sober. Allegedly."));
  return h("section", { class: "screen" }, parts);
}

function board(list = state.players, showGain = false) {
  const sorted = [...list].sort((a, b) => b.score - a.score);
  const top = sorted[0]?.score ?? 0;
  let rank = 0, last = null;
  return h("ol", { class: "board" }, sorted.map((p, i) => {
    if (p.score !== last) { rank = i + 1; last = p.score; }
    const lead = top > 0 && p.score === top;
    return h("li", { class: `${p.id === state.me ? "me" : ""} ${lead ? "ruler" : ""}` }, h("span", { class: "rank" }, pad2(rank)), h("span", { class: "av-wrap" }, avatar(p), lead ? hornsIcon("crown--on") : null), h("span", {}, p.name),
      showGain && p.gained ? h("span", { class: "tag tag--pink", style: "margin-left:auto" }, `+${p.gained}`) : null,
      h("span", { class: "pts", style: showGain && p.gained ? "margin-left:10px" : "" }, `${p.score}`));
  }));
}

function renderResults() {
  const r = state.round;
  const last = r.index + 1 >= state.totalRounds;
  const sinners = sinnerIds().map(byId).filter(Boolean);
  return h("section", { class: "screen" }, hud(),
    h("span", { class: "eyebrow" }, `Round ${r.index + 1} · done`),
    sinners.length ? h("div", { class: "decree" },
      h("div", { class: "podium__avatars" }, sinners.map((p) => h("span", { class: "av-wrap" }, avatar(p, "xl"), hornsIcon("crown--xl")))),
      h("span", { class: "eyebrow" }, "biggest sinner of the round"),
      h("h2", { class: "podium__name" }, sinners.map((p) => p.name).join(" & ")),
      h("p", { class: "muted" }, last ? "Final scores incoming." : `${sinners.length > 1 ? "They each pick" : "Picks"} a drinking buddy for the next round.`)) : h("p", { class: "muted" }, "Not a single sin this round. Suspicious."),
    h("h2", { class: "h2" }, "sin meter"),
    board(state.players, true),
  );
}

function renderBuddy() {
  const picks = state.picks || {};
  const mineOpen = state.me in picks && !picks[state.me];
  const pickers = Object.keys(picks).map(byId).filter(Boolean);
  if (!mineOpen) {
    return h("section", { class: "screen" }, hud(),
      h("div", { class: "decree" },
        h("div", { class: "podium__avatars" }, pickers.map((p) => h("span", { class: "av-wrap" }, avatar(p, "xl"), hornsIcon("crown--xl")))),
        h("span", { class: "eyebrow" }, "drinking buddy"),
        h("h2", { class: "podium__name" }, pickers.map((p) => p.name).join(" & ")),
        h("p", { class: "muted" }, state.me in picks ? "Your buddy is locked in." : "Choosing a drinking buddy… pray it's not you.")),
      h("div", { class: "card", "data-dyn": "picks" }, h("span", { class: "label" }, "Picks"),
        h("div", { class: "waiting" }, pickers.map((p) => h("span", { class: `w ${picks[p.id] ? "ok" : ""}` }, picks[p.id] ? `✓ ${p.name} → ${nameOf(picks[p.id])}` : `… ${p.name}`)))),
    );
  }
  const others = state.players.filter((p) => p.connected && p.id !== state.me);
  return h("section", { class: "screen" }, hud(),
    h("div", { class: "decree" },
      h("div", { class: "decree__av" }, avatar(me(), "xl"), hornsIcon("crown--xl")),
      h("span", { class: "eyebrow" }, "you sinned the most"),
      h("p", {}, "Pick your drinking buddy. Next round, they drink every time you drink.")),
    h("div", { class: "buddygrid" }, others.map((p) => h("button", { class: "buddy", onclick: () => send({ t: "buddy", pid: p.id }) },
      h("img", { src: avSrc(p.avatar), alt: "" }), h("span", {}, p.name)))),
  );
}

function renderFinal() {
  const sorted = [...state.players].sort((a, b) => b.score - a.score);
  const top = sorted[0]?.score ?? 0;
  const low = sorted[sorted.length - 1]?.score ?? 0;
  const winners = sorted.filter((p) => p.score === top);
  const saints = top > low ? sorted.filter((p) => p.score === low) : [];
  setTimeout(confetti, 200);
  return h("section", { class: "screen" },
    h("div", { class: "podium" },
      h("span", { class: "podium__crown" }, winners.length > 1 ? "shared shame" : "biggest sinner of the night"),
      h("div", { class: "podium__avatars" }, winners.map((w) => h("span", { class: "av-wrap" }, avatar(w, "xl"), hornsIcon("crown--xl")))),
      h("h2", { class: "podium__name" }, winners.map((w) => w.name).join(" & ")),
      h("p", { class: "pixel muted" }, `${top} sin points · sin in paradise`),
    ),
    saints.length ? h("div", { class: "card saint" },
      h("div", { class: "row" }, h("span", { class: "podium__avatars" }, saints.map((w) => h("span", { class: "av-wrap" }, avatar(w), haloIcon("crown--on")))),
        h("div", {}, h("span", { class: "eyebrow" }, "saint of the night"), h("p", { style: "margin:4px 0 0;font-weight:700" }, saints.map((w) => w.name).join(" & ")), h("p", { class: "muted", style: "margin:2px 0 0;font-size:13px" }, "Either an angel or a liar.")))) : null,
    h("span", { class: "label" }, "Final sin meter"),
    board(),
    h("div", { class: "sticky-cta", style: "display:grid;gap:10px" },
      isHost() ? h("button", { class: "btn", onclick: () => send({ t: "again" }) }, "Play again") : h("p", { class: "pixel muted", style: "text-align:center" }, "The host can start a rematch"),
      h("button", { class: "btn btn--ghost", onclick: () => leave() }, "Leave room"),
    ),
  );
}

// ---- Presentation Mode ------------------------------------------------------------------
// A big screen (TV, beamer, laptop on HDMI) that watches a room without playing: room code + QR,
// every confession, the live "I have" / "Never" board, who drinks, the sin meter. Players keep using their phones.
const TV_SVG = '<svg viewBox="0 0 24 20" aria-hidden="true"><rect x="1.5" y="1.5" width="21" height="13" rx="2" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M7 19h10M12 15v4" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="M6 6h4M6 9.5h7" stroke="#fc048c" stroke-width="2" stroke-linecap="round"/></svg>';
function tvIcon(cls = "") { const el = h("span", { class: `tv ${cls}` }); el.innerHTML = TV_SVG; return el; }
const presentUrl = (code) => `${location.origin}/?present=${code}${params.get("share") ? "&share=" + encodeURIComponent(params.get("share")) : ""}`;
const joinUrl = () => `${SHARE_BASE}${SHARE_BASE.includes("?") ? "&" : "?"}room=${state.code}`;
const shortUrl = (u) => { try { const x = new URL(u); return (x.host + x.pathname).replace(/\/$/, ""); } catch { return u; } };
const LOGO = () => `/img/nhies-logo.svg?v=${BUILD}`;
function qrSvg(text) {
  if (typeof qrcode !== "function") return "";
  const qr = qrcode(0, "M"); qr.addData(text); qr.make();
  const n = qr.getModuleCount(), q = 2;
  let d = "";
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) d += `M${c + q} ${r + q}h1v1h-1z`;
  return `<svg viewBox="0 0 ${n + q * 2} ${n + q * 2}" shape-rendering="crispEdges" role="img" aria-label="QR code to join"><rect width="100%" height="100%" fill="#fff"/><path d="${d}" fill="#121212"/></svg>`;
}

// Chip in the phone lobby: open the room on a TV, and see whether a screen is connected.
function presentChip() {
  const on = (state.screens || 0) > 0;
  return h("div", { class: `present-chip ${on ? "is-on" : ""}` },
    tvIcon(),
    h("span", { class: "present-chip__txt" }, h("b", {}, "Presentation Mode"), h("span", { class: "muted" }, on ? " · screen connected" : " · show the game on a TV or beamer")),
    h("a", { class: "btn btn--ghost btn--small", href: presentUrl(state.code), target: "_blank", rel: "noopener" }, on ? "Open again" : "Open"));
}

function renderPresentSetup() {
  $app.replaceChildren();
  document.body.classList.add("is-home");
  document.body.dataset.bg = "home";
  const codeIn = h("input", { class: "input input--code", maxlength: 4, placeholder: "CODE", autocapitalize: "characters", autocomplete: "off", value: (params.get("room") || "").toUpperCase() });
  const go = async (code) => {
    code = String(code || "").toUpperCase().replace(/[^A-Z]/g, "");
    if (code.length !== 4) return toast("Room codes have 4 letters.");
    const res = await fetch(`/api/rooms/${code}`).then((r) => r.json()).catch(() => null);
    if (!res?.exists) return toast("Room not found. Check the code.");
    startPresent(code);
  };
  const create = async () => {
    const res = await fetch("/api/rooms", { method: "POST" }).then((r) => r.json()).catch(() => null);
    if (!res?.code) return toast("Couldn't open a room. Try again.");
    startPresent(res.code);
  };
  $app.append(h("section", { class: "screen" },
    h("div", { class: "row", style: "justify-content:space-between" }, h("span", { class: "eyebrow" }, "presentation mode"), h("button", { class: "link", onclick: () => renderHome() }, "Back")),
    h("div", { class: "logo" }, h("h1", { class: "logo__mark" }, h("img", { src: LOGO(), alt: "Never Have I Ever Sinned", width: 640, height: 230 }))),
    h("div", { class: "card home-join" },
      h("div", { class: "row" }, tvIcon("tv--lg"), h("p", { style: "margin:0" }, "Put this screen on a TV or beamer. It doesn't play: it shows the room code, every confession, who's guilty and the sin meter while everyone plays on their phone.")),
      h("button", { class: "btn", onclick: create }, "Open a new room on this screen"),
      h("div", { class: "divider pixel" }, "or show a room"),
      h("div", { class: "row" }, codeIn, h("button", { class: "btn btn--ghost", style: "width:auto;flex:none", onclick: () => go(codeIn.value) }, "Show")),
      h("p", { class: "muted", style: "font-size:13px;margin:0" }, "Tip: press F for fullscreen. The first player who joins becomes the host and starts the game."),
    ),
  ));
}

function startPresent(code) {
  session = { code, present: true };
  const u = new URL(location.href); u.searchParams.delete("room"); u.searchParams.set("present", code); history.replaceState(null, "", u);
  document.body.classList.add("is-present");
  Fx.setRole("screen");
  keepAwake();
  connect();
}

// Keep the TV from going to sleep while the game runs.
async function keepAwake() {
  try { keepAwake.lock = await navigator.wakeLock?.request("screen"); } catch { /* not supported */ }
}
document.addEventListener("visibilitychange", () => { if (session?.present && document.visibilityState === "visible") keepAwake(); });
function toggleFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen?.();
  else document.documentElement.requestFullscreen?.().catch(() => {});
}
document.addEventListener("keydown", (e) => { if (session?.present && (e.key === "f" || e.key === "F") && !e.target.closest?.("input,textarea")) toggleFullscreen(); });

const pAv = (p) => h("img", { src: avSrc(p.avatar), alt: "" });

function pBar() {
  const idx = state.round ? state.round.index : -1;
  const inGame = state.phase !== "lobby" && state.phase !== "final";
  return h("header", { class: "pres__bar" },
    h("img", { class: "pres__logo", src: LOGO(), alt: "Never Have I Ever Sinned" }),
    inGame ? h("div", { class: "pips pres__pips" }, Array.from({ length: state.totalRounds }, (_, i) => h("span", { class: `pip ${i < idx ? "done" : i === idx ? "now" : ""}` }))) : null,
    inGame && state.round ? h("span", { class: "pres__round" }, `Round ${idx + 1}/${state.totalRounds}${state.turn ? ` · confession ${state.turn.number}/${state.round.total}` : ""}`) : h("span"),
    h("span", { class: "grow" }),
    state.phaseEndsAt && inGame ? h("span", { class: "pres__secs secs", "data-secs": "" }, "") : null,
    state.phase !== "lobby" ? h("span", { class: "pres__code" }, h("span", { class: "muted" }, shortUrl(SHARE_BASE) + " · "), h("b", {}, state.code)) : null,
    h("button", { class: "pres__fs", onclick: toggleFullscreen, title: "Fullscreen (F)", "aria-label": "Fullscreen" }, "⛶"),
  );
}

function pFrame(phase, ...stage) {
  const chains = ["answer", "reveal"].includes(phase) ? state.players.filter((p) => p.buddy) : [];
  return h("section", { class: `pres pres--${phase}` },
    pBar(),
    chains.length ? h("div", { class: "lawbar pres__law" }, hornsIcon("crown--lg"), h("span", {}, chains.flatMap((p, i) => [i ? " · " : "", h("b", {}, p.name), ` drinks → ${nameOf(p.buddy)} drinks too`]))) : null,
    h("main", { class: "pres__stage" }, ...stage),
    state.phaseEndsAt && phase !== "lobby" ? h("div", { class: "timer pres__timer" }, h("div", { class: "timer__bar", "data-timer-bar": "" })) : null,
  );
}

function pPlayer(p, { done = null, sub = null, big = false, mark = null } = {}) {
  return h("div", { class: `pp ${big ? "pp--big" : ""} ${p.connected ? "" : "off"} ${done === true ? "is-done" : done === false ? "is-wait" : ""}` },
    h("span", { class: "pp__av av-wrap" }, pAv(p), mark, done === true ? h("span", { class: "pp__ok" }, "✓") : null),
    h("span", { class: "pp__name" }, p.id === state.hostId && state.phase === "lobby" ? "★ " : "", p.name),
    sub != null ? h("span", { class: "pp__sub" }, sub) : null);
}

function pLobby() {
  const players = state.players.filter((p) => p.connected);
  const host = byId(state.hostId);
  const qr = h("div", { class: "pres__qr" }); qr.innerHTML = qrSvg(joinUrl());
  const chosen = new Set(state.categoryIds || []);
  const decks = (ui.categories || []).filter((d) => chosen.has(d.id));
  if (!ui.categories) { ui.categories = []; fetch("/api/categories").then((r) => r.json()).then((c) => { ui.categories = c; screenKey = ""; render(); }).catch(() => {}); }
  return pFrame("lobby",
    h("div", { class: "pres__join" },
      h("span", { class: "eyebrow" }, "scan to join"),
      qr,
      h("span", { class: "pres__or muted" }, "or go to ", h("b", {}, shortUrl(SHARE_BASE)), " and enter"),
      h("span", { class: "pres__bigcode" }, state.code),
    ),
    h("div", { class: "pres__side" },
      h("div", { class: "row", style: "justify-content:space-between" },
        h("span", { class: "pres__h" }, state.gameNo ? "back in the lobby" : "the sinners"),
        h("span", { class: "pres__count" }, `${players.length}/12`)),
      players.length
        ? h("div", { class: "pres__roster" }, players.map((p) => pPlayer(p, { big: true })))
        : h("p", { class: "pres__empty muted" }, "Nobody here yet. Grab your phone and scan the code."),
      h("div", { class: "pres__info" },
        h("p", {}, players.length < 2 ? "Need 1 more to start (2 to 12 players, 18+)." : host ? `${host.name} starts the game on their phone.` : "Ready when you are."),
        h("p", { class: "muted" }, "Decks: ", decks.length ? decks.map((d) => d.name).join(" · ") : "all decks", `  ·  ${state.totalRounds} rounds × ${state.perRound} confessions`),
      ),
    ),
  );
}

function pIntro() {
  const r = state.round;
  const chains = state.players.filter((p) => p.buddy);
  return pFrame("intro",
    h("div", { class: "pres__center" },
      h("span", { class: "intro__num" }, `Round ${pad2(r.index + 1)} / ${pad2(state.totalRounds)}`),
      h("h2", { class: "intro__title pres__title" }, r.index + 1 === state.totalRounds ? "Last call" : r.index === 0 ? "Confess" : "Sin harder"),
      h("p", { class: "pres__rules" }, `${r.total} confessions. Tap "I have" or "Never" on your phone. Everyone sees it. Guilty drinks.`),
      chains.length ? h("div", { class: "card card--law pres__lawcard" },
        h("div", { class: "row" }, hornsIcon("crown--lg"), h("span", { class: "eyebrow" }, "Drinking buddies this round")),
        chains.map((p) => h("p", { class: "law__text" }, `${nameOf(p.buddy)} drinks every time ${p.name} drinks.`))) : null,
      h("span", { class: "pixel muted" }, "get ready ", h("span", { "data-secs": "" }, "")),
    ));
}

function pStatement(t) {
  return h("div", { class: "pres__duelhead" },
    h("span", { class: "eyebrow" }, OPENER + "…"),
    h("p", { class: "pres__prompt" }, t.text, "."));
}

function pAnswer() {
  const t = state.turn;
  const people = state.players.filter((p) => p.connected || p.answer);
  const col = (key, title, icon) => {
    const list = people.filter((p) => (p.answer || "waiting") === key);
    return h("div", { class: `pres__answer pres__vcol pres__vcol--${key}` },
      h("span", { class: "pres__letter" }, icon, " ", title),
      h("div", { class: "pres__roster" }, list.map((p) => pPlayer(p))),
      list.length ? null : h("p", { class: "muted pres__note" }, key === "waiting" ? "everyone's in" : "nobody… yet"));
  };
  return pFrame("answer", pStatement(t),
    h("div", { class: "pres__duel" }, col("guilty", "I have", "😈"), col("waiting", "Thinking…", "🤔"), col("innocent", "Never", "😇")));
}

function pReveal() {
  const t = state.turn;
  const res = t.result;
  const sips = res.sips || {};
  const sc = state.scoring || {};
  const drinkers = Object.keys(sips).map(byId).filter(Boolean).sort((a, b) => sips[b.id] - sips[a.id]);
  const everyone = res.guilty.length > 1 && res.guilty.length === state.players.filter((p) => p.answer).length;
  const saints = state.players.filter((p) => p.answer === "innocent" && !sips[p.id]);
  if (!res.guilty.length) {
    return pFrame("reveal", pStatement(t),
      h("div", { class: "pres__center" }, h("div", { class: "pres__bigicon" }, "😇"), h("h2", { class: "pres__headline" }, "nobody? really?"), h("p", { class: "pres__rules" }, "A room full of saints. Nobody drinks.")));
  }
  return pFrame("reveal", pStatement(t),
    h("div", { class: "pres__center" },
      h("h2", { class: "pres__headline" }, everyone ? "everybody's guilty" : res.lone ? `only ${nameOf(res.lone)}!` : "drink up"),
      res.lone ? h("p", { class: "pres__rules" }, `Lone sinner: +${sc.loneSinnerBonus ?? 1} bonus sin point.`) : null,
      h("div", { class: "pres__roster pres__drinkers" }, drinkers.map((p, i) => {
        const own = res.guilty.includes(p.id);
        const forWho = p.buddyOf && res.guilty.includes(p.buddyOf) ? nameOf(p.buddyOf) : null;
        const el = pPlayer(p, { big: true, mark: own ? hornsIcon("crown--on") : null, sub: own && forWho ? `guilty + buddy` : own ? "guilty" : `buddy of ${forWho}` });
        el.style.animationDelay = `${i * 0.12}s`;
        el.append(h("span", { class: "pp__sips" }, "🍸".repeat(Math.min(3, sips[p.id]))));
        return el;
      })),
      saints.length ? h("p", { class: "pres__rules muted" }, "😇 ", saints.map((p) => p.name).join(", "), saints.length > 1 ? " stay sober. Allegedly." : " stays sober. Allegedly.") : null,
    ));
}

function pBoard(showGain) {
  const sorted = [...state.players].filter((p) => p.connected || p.score).sort((a, b) => b.score - a.score);
  const top = sorted[0]?.score ?? 0;
  let rank = 0, last = null;
  return h("ol", { class: `pres__board ${sorted.length > 6 ? "two" : ""}` }, sorted.map((p, i) => {
    if (p.score !== last) { rank = i + 1; last = p.score; }
    const lead = top > 0 && p.score === top;
    return h("li", { class: `${lead ? "first" : ""}`, style: `animation-delay:${i * 0.08}s` },
      h("span", { class: "rank" }, pad2(rank)),
      h("span", { class: "av-wrap" }, pAv(p), lead ? hornsIcon("crown--on") : null),
      h("span", { class: "nm" }, p.name),
      showGain && p.gained ? h("span", { class: "gain" }, `+${p.gained}`) : null,
      h("span", { class: "pts" }, p.score));
  }));
}

function pResults() {
  const r = state.round;
  const lastRound = r.index + 1 >= state.totalRounds;
  const sinners = sinnerIds().map(byId).filter(Boolean);
  return pFrame("results",
    h("div", { class: "pres__cols" },
      h("div", { class: "pres__main" }, h("span", { class: "eyebrow" }, `Round ${r.index + 1} · done`), h("h2", { class: "pres__headline" }, "sin meter"), pBoard(true)),
      h("div", { class: "pres__aside" },
        sinners.length ? [
          h("div", { class: "podium__avatars" }, sinners.map((p) => h("span", { class: "av-wrap pres__hero" }, pAv(p), hornsIcon("crown--xl")))),
          h("span", { class: "eyebrow" }, "biggest sinner of the round"),
          h("h2", { class: "podium__name" }, sinners.map((p) => p.name).join(" & ")),
          h("p", { class: "pres__rules" }, lastRound ? "Final scores incoming." : `${sinners.length > 1 ? "They each pick" : "Picks"} a drinking buddy for the next round.`),
        ] : h("p", { class: "pres__rules" }, "Not a single sin this round. Suspicious."),
      )));
}

function pBuddy() {
  const picks = state.picks || {};
  const pickers = Object.keys(picks).map(byId).filter(Boolean);
  return pFrame("buddy",
    h("div", { class: "pres__center" },
      h("div", { class: "podium__avatars" }, pickers.map((p) => h("span", { class: "av-wrap pres__hero" }, pAv(p), hornsIcon("crown--xl")))),
      h("span", { class: "eyebrow" }, "drinking buddy"),
      h("h2", { class: "podium__name" }, pickers.map((p) => p.name).join(" & ")),
      h("p", { class: "pres__rules" }, "Choosing a drinking buddy… pray it's not you."),
      h("div", { class: "pres__picks" }, pickers.map((p) => picks[p.id]
        ? h("div", { class: "pres__chain" }, pAv(p), h("span", { class: "chain__link" }, "⛓"), pAv(byId(picks[p.id]) || p), h("span", {}, h("b", {}, nameOf(picks[p.id])), " drinks with ", h("b", {}, p.name)))
        : h("div", { class: "pres__chain is-wait" }, pAv(p), h("span", { class: "muted" }, `${p.name} is choosing…`)))),
    ));
}

function pFinal() {
  const sorted = [...state.players].sort((a, b) => b.score - a.score);
  const top = sorted[0]?.score ?? 0;
  const low = sorted[sorted.length - 1]?.score ?? 0;
  const winners = sorted.filter((p) => p.score === top);
  const saints = top > low ? sorted.filter((p) => p.score === low) : [];
  const reel = stageReel();
  if (reel) return reel;
  if (ui.confettiGame !== state.gameNo) { ui.confettiGame = state.gameNo; setTimeout(confetti, 200); }
  return pFrame("final",
    h("div", { class: "pres__cols" },
      h("div", { class: "pres__main podium" },
        h("span", { class: "podium__crown" }, winners.length > 1 ? "shared shame" : "biggest sinner of the night"),
        h("div", { class: "podium__avatars" }, winners.map((w) => h("span", { class: "av-wrap pres__hero" }, pAv(w), hornsIcon("crown--xl")))),
        h("h2", { class: "podium__name pres__title" }, winners.map((w) => w.name).join(" & ")),
        h("p", { class: "pixel muted" }, `${top} sin points · sin in paradise`),
        saints.length ? h("div", { class: "card saint pres__saint" },
          h("div", { class: "row" }, h("span", { class: "podium__avatars" }, saints.map((w) => h("span", { class: "av-wrap" }, pAv(w), haloIcon("crown--on")))),
            h("div", {}, h("span", { class: "eyebrow" }, "saint of the night"), h("p", { class: "law__text" }, saints.map((w) => w.name).join(" & ")), h("p", { class: "muted" }, "Either an angel or a liar.")))) : null),
      h("div", { class: "pres__aside" }, h("span", { class: "pres__h" }, "final sin meter"), pBoard(false),
        h("p", { class: "muted" }, "The host can start a rematch on their phone."))));
}

function presentKey(s) {
  const r = s.round;
  const ppl = JSON.stringify(s.players.map((p) => [p.id, p.connected, p.name, p.avatar, p.answer, p.score]));
  return `P:${s.phase}:${r?.index ?? "-"}:${s.gameNo}:${s.turn?.number ?? ""}:${ppl}:${JSON.stringify(s.picks || {})}:${s.hostId}:${JSON.stringify(s.categoryIds || [])}:${ui.categories?.length || 0}`;
}

function renderPresent() {
  const key = presentKey(state);
  if (key === screenKey) return;
  const samePhase = screenKey.split(":").slice(0, 5).join(":") === key.split(":").slice(0, 5).join(":");
  screenKey = key;
  document.body.classList.remove("is-home");
  document.body.dataset.bg = state.phase === "lobby" ? "home" : "game";
  document.body.classList.add("is-present");
  document.body.classList.toggle("is-present-lobby", state.phase === "lobby");
  if (!samePhase) tick.total = state.phaseEndsAt ? Math.max(1, state.phaseEndsAt - (Date.now() + clockOffset)) : 1;
  const view = { lobby: pLobby, intro: pIntro, answer: pAnswer, reveal: pReveal, results: pResults, buddy: pBuddy, final: pFinal }[state.phase];
  const el = view();
  if (samePhase) el.classList.add("no-anim");
  if (!samePhase) stageCut(el);
  $app.replaceChildren(el);
  el.start?.();
}

// ---- sound + haptics ---------------------------------------------------------------------
// The big screen carries Sin Radio and the public moments (joins, reveals, who drinks).
// Phones stay quiet except for their own moments: your answer, your sip, your buddy, your win.
const fxMem = { dropRound: null, tick: "", hurry: "" };
function fxOnState(prev, s) {
  Fx.radio(true);
  const screen = !!s.screen;
  const ph = s.phase, was = prev?.phase;
  const newPhase = ph !== was || (prev && prev.gameNo !== s.gameNo);
  const newTurn = s.turn?.number !== prev?.turn?.number;
  const roundKey = `${s.gameNo}:${s.round?.index ?? "-"}`;
  const res = s.turn?.result;
  if (screen) {
    const on = (l) => (l || []).filter((p) => p.connected).length;
    if (prev && ph === "lobby" && was === "lobby") {
      if (on(s.players) > on(prev.players)) Fx.sfx("join");
      else if (on(s.players) < on(prev.players)) Fx.sfx("leave");
    }
    if (prev && ph === "answer" && !newPhase && !newTurn && s.players.filter((p) => p.answer).length > prev.players.filter((p) => p.answer).length) Fx.sfx("tap");
    if ((ph === "answer" && (newPhase || newTurn)) || (ph === "intro" && newPhase)) Fx.sfx("whoosh");
    if (ph === "reveal" && (newPhase || newTurn) && res) {
      // First reveal of a round: the full drop. Afterwards just the hit.
      if (fxMem.dropRound !== roundKey) { fxMem.dropRound = roundKey; Fx.drop(); } else Fx.sfx("impact");
      if (!res.guilty.length) Fx.sfx("reveal", 0.8);
      else { Fx.sfx("shot", 0.9); if (res.lone) Fx.sfx("crown", 1.7); }
    }
    if (newPhase && ph === "results") Fx.sfx("reveal");
    if (newPhase && ph === "buddy") Fx.sfx("crown");
    if (newPhase && ph === "final") { Fx.drop(); Fx.sfx("win", 0.9); }
    return;
  }
  const meP = s.players.find((p) => p.id === s.me);
  if (!meP) return;
  if ((ph === "answer" && (newTurn || newPhase)) || (newPhase && ph === "intro")) Fx.haptic("select");
  if (ph === "reveal" && (newPhase || newTurn) && res) {
    if (res.sips?.[s.me]) setTimeout(() => Fx.fx("shot"), 500);
    else Fx.haptic("reveal");
  }
  if (newPhase && ph === "buddy" && (s.round?.sinners || []).includes(s.me)) Fx.fx("crown");
  const pickedMe = (x) => Object.values(x?.picks || {}).filter((v) => v === s.me).length;
  if (prev && ph === "buddy" && pickedMe(s) > pickedMe(prev)) Fx.fx("wrong");
  if (newPhase && ph === "final") {
    const top = Math.max(...s.players.map((p) => p.score));
    setTimeout(() => Fx.fx(meP.score === top ? "win" : "reveal"), 400);
  }
}
// Countdown: the big screen ticks through the last 5 seconds; a phone that still owes an answer buzzes at 5.
function fxTick(n) {
  if (!state || !["answer", "buddy"].includes(state.phase)) return;
  const key = `${state.phase}:${state.gameNo}:${state.round?.index}:${state.turn?.number ?? ""}`;
  if (state.screen) {
    if (n >= 1 && n <= 5 && fxMem.tick !== key + n) { fxMem.tick = key + n; Fx.sfx(n === 1 ? "tickLast" : "tick"); }
    return;
  }
  const owes = state.phase === "answer" ? !state.turn?.mine : state.me in (state.picks || {}) && !state.picks[state.me];
  if (owes && n === 5 && fxMem.hurry !== key) { fxMem.hurry = key; Fx.haptic("hurry"); }
}

// ---- render dispatch -----------------------------------------------------------------
function keyFor(s) {
  const r = s.round;
  const base = `${s.phase}:${r?.index ?? "-"}:${s.gameNo}`;
  if (s.phase === "lobby") return base + ":" + JSON.stringify(s.players.map((p) => [p.id, p.connected, p.name, p.avatar])) + s.hostId + (ui.categories?.length || 0) + JSON.stringify(s.categoryIds || []) + ui.infoDeck + ":" + (s.screens || 0);
  if (s.phase === "answer") return base + `:${s.turn?.number}:${s.turn?.mine}:${s.hostId}`;
  if (s.phase === "reveal") return base + `:${s.turn?.number}:${s.hostId}`;
  if (s.phase === "buddy") return base + `:${s.picks && s.picks[s.me]}:${s.hostId}`;
  return base + ":" + s.hostId;
}

function render() {
  if (!state) return;
  if (state.screen) return renderPresent();
  const key = keyFor(state);
  if (key !== screenKey) {
    const prevPhase = screenKey.split(":").slice(0, 2).join(":");
    const newPhase = key.split(":").slice(0, 2).join(":");
    screenKey = key;
    document.body.classList.remove("is-home");
  document.body.dataset.bg = state.phase === "lobby" ? "home" : "game";
    tick.total = state.phaseEndsAt ? Math.max(1, state.phaseEndsAt - (Date.now() + clockOffset)) : 1;
    const view = { lobby: renderLobby, intro: renderIntro, answer: renderAnswer, reveal: renderReveal, results: renderResults, buddy: renderBuddy, final: renderFinal }[state.phase];
    const el = view();
    // A TV is watching: phones get a reaction strip that throws emojis onto the big screen.
    if (state.screens && state.phase !== "lobby") el.append(Stage.reactBar((e) => send({ t: "react", e })));
    $app.replaceChildren(el);
    if (prevPhase !== newPhase) window.scrollTo({ top: 0 });
  } else {
    // Same screen: only refresh live parts.
    const v = $app.querySelector('[data-dyn="verdict"]');
    if (v) v.replaceWith(verdictBoard());
    const pk = $app.querySelector('[data-dyn="picks"]');
    if (pk) { screenKey = ""; render(); return; }
    const chip = $app.querySelector(".score-chip");
    if (chip) chip.textContent = sinLabel(me()?.score ?? 0);
  }
}

// ---- boot -----------------------------------------------------------------------------
const bootCode = (params.get("room") || "").toUpperCase();
const presentCode = (params.get("present") || "").toUpperCase().replace(/[^A-Z]/g, "");
const saved = bootCode && loadSession(bootCode);
Fx.mount();
Fx.autoTap();
Stage.mount({ level: Fx.level });
if (presentCode.length === 4) startPresent(presentCode);
else if (params.has("present")) renderPresentSetup();
else if (saved?.pid) { session = saved; connect(); } else renderHome();
setInterval(() => { if (ws?.readyState === 1) ws.send(JSON.stringify({ t: "ping" })); }, 25000);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && session && wantSocket && (!ws || ws.readyState >= 2)) { retry = 0; connect(); }
});

// ---- TV stage (camera, lights, live reactions, moments of the night; see stage.js) ------
// stageMove(), stageOnState() and STAGE_GAME are this game's part; the rest is the same in every game.
const stagePlayer = (id) => state.players.find((p) => p.id === id);
const stageWho = (ids, s = state) => ids.map((id) => s.players.find((p) => p.id === id)).filter(Boolean).map((p) => ({ name: p.name, avatar: p.avatar }));
function stageCut(el) {
  const [move, flash, mood] = stageMove();
  Stage.mood(mood);
  if (move && !el.classList.contains("stg-reel")) Stage.cut(el, move, { flash });
}
function stageNight() {
  const key = `${STAGE_GAME}:${state.code}:${state.gameNo}`;
  if (ui.night?.key !== key) ui.night = Stage.night(key);
  return ui.night;
}
function stageOnReact(msg) {
  if (!state?.screen) return;
  Stage.react(stagePlayer(msg.pid), msg.e, avSrc);
  if (state.phase !== "lobby") stageNight().react(msg.e);
  const now = Date.now();
  if (now - (stageOnReact.at || 0) > 220) { stageOnReact.at = now; Fx.sfx("tap"); }
}
// Final on the TV: first the replay of the night's best moments, then the podium.
function stageReel() {
  const key = `${state.code}:${state.gameNo}`;
  if (ui.reelDone === key) return null;
  if (ui.reel?.key === key) return ui.reel;
  const night = stageNight();
  const best = night.reel(3).filter((m) => m.kind !== "pending");
  if (!best.length) { ui.reelDone = key; return null; }
  ui.reel = Stage.reel(best, { avatarSrc: avSrc, brand: STAGE_BRAND, onDone: () => { ui.reelDone = key; ui.reel = null; screenKey = ""; render(); } });
  ui.reel.key = key;
  return ui.reel;
}
const STAGE_GAME = "nhies";
const STAGE_BRAND = "never have i ever sinned · tonight";
function stageMove() {
  const ph = state.phase;
  const move = { intro: "dolly", answer: "pan", reveal: "crash", results: "crane", buddy: "dolly", final: "crane" }[ph];
  const mood = ph === "lobby" ? "off" : ph === "reveal" ? "spot" : ph === "final" ? "party" : "sweep";
  return [move, ph === "reveal" ? "pink" : null, mood];
}
// Every confession becomes a moment; the reveal decides how dramatic it was.
function stageOnState(prev, s) {
  const t = s.turn;
  if (!t || !s.round || !["answer", "reveal"].includes(s.phase)) return;
  const id = `${s.round.index}:${t.number}`;
  const text = `${OPENER} ${t.text}.`;
  const night = stageNight();
  if (s.phase === "answer") { if (prev?.turn?.number !== t.number || prev?.phase !== "answer") night.moment(id, { kind: "pending", eyebrow: `round ${s.round.index + 1} · confession ${t.number}`, title: "", text }); return; }
  const res = t.result;
  if (!res || (prev?.phase === "reveal" && prev?.turn?.number === t.number)) return;
  const answered = s.players.filter((p) => p.answer).length;
  const m = !res.guilty.length ? { kind: "saints", eyebrow: "a room full of saints", title: "nobody? really?", drama: 1 }
    : res.lone ? { kind: "lone", eyebrow: "lone sinner", title: `only ${stageWho([res.lone], s)[0]?.name ?? "one"}!`, drama: 3 + Math.max(0, answered - 3) }
    : res.guilty.length > 1 && res.guilty.length === answered ? { kind: "all", eyebrow: "everybody's guilty", title: "the whole room", drama: 2 }
    : { kind: "drink", eyebrow: "drink up", title: `${res.guilty.length} sinners`, drama: 0 };
  night.moment(id, { ...m, text, people: stageWho(Object.keys(res.sips || {}).length ? Object.keys(res.sips) : res.guilty, s) });
}

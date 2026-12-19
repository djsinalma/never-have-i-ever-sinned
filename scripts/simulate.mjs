// Plays full Never Have I Ever Sinned games against a running server (wrangler dev) and checks the rules.
// Usage: node scripts/simulate.mjs [baseUrl] [adminToken] [playerCounts, e.g. 2,3,5]
const BASE = process.argv[2] || "http://127.0.0.1:8787";
const ADMIN = process.argv[3] || "dev-admin";
const COUNTS = (process.argv[4] || "2,3,5").split(",").map(Number);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let restore = null;
const assert = async (c, m) => { if (!c) { console.error("FAIL:", m); if (restore) await restore(); process.exit(1); } else console.log("ok  ", m); };

const admin = (method, path, body) => fetch(`${BASE}/api/admin/${path}`, { method, headers: { authorization: `Bearer ${ADMIN}`, "content-type": "application/json" }, body: body && JSON.stringify(body) }).then((r) => r.json());
const content = await admin("GET", "content");
const original = content.settings;
await assert(content.categories.length === 5 && content.statements.length === 150, `seeded 5 decks, ${content.statements.length} confessions`);
await assert((await fetch(`${BASE}/api/admin/content`, { headers: { authorization: "Bearer nope" } })).status === 401, "admin API rejects wrong token");
const added = await admin("POST", "statements", { category_id: content.categories[0].id, text: "Never have I ever tested an admin panel." });
await assert(added.text === "tested an admin panel", `admin strips the opener: "${added.text}"`);
await admin("DELETE", `statements/${added.id}`);
const cats = await fetch(`${BASE}/api/categories`).then((r) => r.json());
await assert(cats.length === 5 && cats.every((c) => c.prompts === 30), "public decks list with counts");

restore = () => admin("PUT", "settings", original);
await admin("PUT", "settings", { ...original, timers: { introSeconds: 1, answerSeconds: 2, revealSeconds: 1, resultsSeconds: 1, buddySeconds: 2 }, game: { ...original.game, rounds: 3, statementsPerRound: 4 } });

async function game(N) {
  console.log(`\n===== ${N} players =====`);
  const { code } = await fetch(`${BASE}/api/rooms`, { method: "POST" }).then((r) => r.json());
  const names = ["Kim", "Lou", "Max", "Rae", "Ida", "Jo"].slice(0, N);
  const players = names.map((name) => {
    const p = { name, state: null, errors: [], ws: new WebSocket(`${BASE.replace("http", "ws")}/api/rooms/${code}/ws`) };
    p.ready = new Promise((res) => {
      p.ws.onopen = () => p.ws.send(JSON.stringify({ t: "join", name }));
      p.ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.t === "welcome") { p.pid = m.pid; res(); } if (m.t === "state") p.state = m; if (m.t === "error") p.errors.push(m.code); };
    });
    p.send = (m) => p.ws.send(JSON.stringify(m));
    return p;
  });
  await Promise.all(players.map((p) => p.ready));
  // Presentation Mode: a screen watches the room without becoming a player.
  const tv = { states: [], ws: new WebSocket(`${BASE.replace("http", "ws")}/api/rooms/${code}/ws`) };
  tv.ws.onopen = () => tv.ws.send(JSON.stringify({ t: "present" }));
  tv.reacts = [];
  tv.ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.t === "state") tv.states.push(m); if (m.t === "react") tv.reacts.push(m); };
  await sleep(300);
  const host = players[0];
  await assert(tv.states.at(-1)?.screen && tv.states.at(-1).players.length === N && host.state.screens === 1, "Presentation Mode screen joins as spectator, not as a player");
  // Live reactions: only the screen gets them, throttled per player, bad emoji ignored.
  let phoneGotReact = false;
  const hostOnMsg = players[1].ws.onmessage;
  players[1].ws.onmessage = (e) => { if (JSON.parse(e.data).t === "react") phoneGotReact = true; hostOnMsg(e); };
  host.send({ t: "react", e: 1 }); host.send({ t: "react", e: 2 }); host.send({ t: "react", e: 99 });
  await sleep(500);
  host.send({ t: "react", e: 3 });
  await sleep(200);
  await assert(tv.reacts.length === 2 && tv.reacts[0].pid === host.pid && tv.reacts[0].e === 1 && tv.reacts[1].e === 3 && !phoneGotReact, `live reactions reach only the TV, throttled (${tv.reacts.length})`);
  host.send({ t: "decks", ids: [cats[1].id] });
  await sleep(150);
  host.send({ t: "start", categoryIds: [cats[1].id] });
  const wait = async (pred, what) => { for (let i = 0; i < 600; i++) { if (host.state && pred(host.state)) return; await sleep(25); } throw new Error("timeout " + what + " now " + host.state?.phase); };
  const deck = new Set(content.statements.filter((s) => s.category_id === cats[1].id).map((s) => s.text));
  const expected = Object.fromEntries(players.map((p) => [p.pid, 0]));
  let buddies = {};
  const seen = new Set();

  for (let r = 0; r < 3; r++) {
    await wait((s) => s.phase === "intro" && s.round?.index === r, `intro R${r + 1}`);
    const chains = host.state.players.filter((p) => p.buddy).map((p) => [p.id, p.buddy]);
    await assert(JSON.stringify(Object.fromEntries(chains)) === JSON.stringify(buddies), `R${r + 1}: buddy chains active as picked (${chains.length})`);
    const gained = Object.fromEntries(players.map((p) => [p.pid, 0]));
    for (let i = 0; i < 4; i++) {
      await wait((s) => s.phase === "answer" && s.turn?.number === i + 1 && s.round.index === r, `answer R${r + 1}.${i + 1}`);
      await sleep(40);
      const text = host.state.turn.text;
      await assert(deck.has(text) && !seen.has(text), `R${r + 1}.${i + 1}: fresh confession from the picked deck`);
      seen.add(text);
      // Pattern: i=0 everyone guilty except host, i=1 only last player (lone), i=2 nobody, i=3 last player skips (timer), rest guilty.
      const plan = players.map((p, k) => (i === 0 ? (k === 0 ? "innocent" : "guilty") : i === 1 ? (k === N - 1 ? "guilty" : "innocent") : i === 2 ? "innocent" : k === N - 1 ? null : "guilty"));
      players[1].send({ t: "answer", a: plan[1] ?? "guilty" });
      await sleep(120);
      if (N > 2) await assert(players[2].state.players.find((x) => x.id === players[1].pid).answer === (plan[1] ?? "guilty"), `R${r + 1}.${i + 1}: answers are open, others see them live`);
      players[1].send({ t: "answer", a: "innocent" });
      await sleep(80);
      await assert(players[1].errors.includes("answered"), `R${r + 1}.${i + 1}: no take-backs`);
      players[1].errors.length = 0;
      players.forEach((p, k) => { if (k !== 1 && plan[k]) p.send({ t: "answer", a: plan[k] }); });
      if (!plan[1]) { /* already answered guilty above */ }
      await wait((s) => s.phase === "reveal" && s.turn?.number === i + 1, `reveal R${r + 1}.${i + 1}`);
      const res = host.state.turn.result;
      const final = plan.map((a, k) => (k === 1 ? a ?? "guilty" : a));
      const guilty = players.filter((p, k) => final[k] === "guilty").map((p) => p.pid);
      const answered = final.filter(Boolean).length;
      const lone = guilty.length === 1 && answered >= 3 ? guilty[0] : null;
      await assert(JSON.stringify([...res.guilty].sort()) === JSON.stringify([...guilty].sort()) && res.lone === lone, `R${r + 1}.${i + 1}: ${guilty.length} guilty${lone ? " (lone sinner)" : ""}`);
      const sips = {};
      for (const g of guilty) { sips[g] = (sips[g] ?? 0) + 1; const b = buddies[g]; if (b) sips[b] = (sips[b] ?? 0) + 1; }
      await assert(JSON.stringify(Object.entries(res.sips).sort()) === JSON.stringify(Object.entries(sips).sort()), `R${r + 1}.${i + 1}: right people drink, buddies included`);
      for (const g of guilty) { const pts = 1 + (g === lone ? 1 : 0); expected[g] += pts; gained[g] += pts; }
    }
    await wait((s) => s.phase === "results" && s.round.index === r, `results R${r + 1}`);
    await assert(host.state.players.every((p) => p.score === expected[p.id]), `R${r + 1}: sin meter correct (${host.state.players.map((p) => p.score).join(",")})`);
    const top = Math.max(...Object.values(gained));
    const sinners = Object.keys(gained).filter((id) => gained[id] === top);
    await assert(JSON.stringify([...host.state.round.sinners].sort()) === JSON.stringify(sinners.sort()), `R${r + 1}: Biggest Sinner(s) of the round: ${sinners.map((id) => players.find((p) => p.pid === id).name).join(" & ")}`);
    if (r < 2) {
      await wait((s) => s.phase === "buddy", `buddy R${r + 1}`);
      const sp = players.filter((p) => sinners.includes(p.pid));
      sp[0].send({ t: "buddy", pid: sp[0].pid });
      await sleep(80);
      await assert(sp[0].errors.includes("bad_buddy"), "can't pick yourself as buddy");
      const nonSinner = players.find((p) => !sinners.includes(p.pid));
      if (nonSinner) { nonSinner.send({ t: "buddy", pid: host.pid }); await sleep(60); }
      // first sinner picks, others (if tied) let the timer pick at random
      const target = players.find((p) => p.pid !== sp[0].pid);
      sp[0].send({ t: "buddy", pid: target.pid });
      await wait((s) => s.phase === "intro" && s.round.index === r + 1, `next round after buddy R${r + 1}`);
      buddies = Object.fromEntries(host.state.players.filter((p) => p.buddy).map((p) => [p.id, p.buddy]));
      await assert(buddies[sp[0].pid] === target.pid && Object.keys(buddies).length === sp.length && Object.entries(buddies).every(([a, b]) => a !== b), `R${r + 1}: buddies set (${Object.keys(buddies).length}), missing picks filled at random`);
    }
  }
  await wait((s) => s.phase === "final", "final");
  await assert(host.state.players.every((p) => p.score === expected[p.id]), `final sin meter: ${host.state.players.map((p) => `${p.name} ${p.score}`).join(", ")}`);
  host.send({ t: "again" });
  await wait((s) => s.phase === "lobby", "back to lobby");
  await assert(true, "play again returns to lobby");
  await assert(tv.states.some((st) => st.phase === "reveal" && st.turn?.result) && tv.states.some((st) => st.phase === "final") && tv.states.every((st) => !st.turn?.mine), "Presentation Mode followed the whole game (reveals, final) and never answered");
  players.forEach((p) => p.ws.close());
  tv.ws.close();
}

try {
  for (const n of COUNTS) await game(n);
  console.log("\nALL GOOD");
} catch (e) { console.error("FAIL:", e.message); await restore(); process.exit(1); }
await restore();
process.exit(0);

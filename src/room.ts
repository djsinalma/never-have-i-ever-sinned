// Game room: one Durable Object per room code.
// It is the single source of truth for a game: players, phases, timers, answers and sin points.
// Phases advance automatically on timers (DO alarms) or as soon as everyone is done.
//
// Round flow: intro -> for every statement: answer (everyone taps "I have" / "Never", visible to all)
// -> reveal (who drinks) -> results (Sin Meter) -> buddy (the round's Biggest Sinner picks a drinking
// buddy who drinks along every time they drink next round) -> next round ... -> final.
import { DurableObject } from "cloudflare:workers";
import type { GameContent } from "./content";
import type { Settings } from "./seed";
import type { Env } from "./worker";
import { AVATARS, AVATAR_IDS } from "./avatars";
import { BUILD } from "./build";

type Phase = "lobby" | "intro" | "answer" | "reveal" | "results" | "buddy" | "final";
type Answer = "guilty" | "innocent";

interface Player {
  id: string;
  name: string;
  token: string;
  score: number; // sin points
  sins: number; // how often guilty this game
  connected: boolean;
  joinedAt: number;
  color: number;
  avatar: string;
}

interface Turn {
  text: string;
  answers: Record<string, Answer>;
  guilty?: string[];
  lone?: string | null;
  sips?: Record<string, number>; // pid -> sips this statement (own sin + buddy duty)
}

interface RoundState {
  index: number;
  participants: string[];
  turns: Turn[];
  current: number;
  gained: Record<string, number>;
  buddies: Record<string, string>; // sinnerId -> buddyId, active during this round
  sinners?: string[]; // Biggest Sinner(s) of this round, set when the round ends
}

interface RoomState {
  build?: string;
  code: string;
  createdAt: number;
  lastActivity: number;
  phase: Phase;
  phaseEndsAt: number | null;
  hostId: string | null;
  players: Record<string, Player>;
  parked?: Record<string, Player>; // left the lobby before the first game; kept so a reload gets the same seat back
  roundIndex: number;
  round: RoundState | null;
  settings: Settings | null;
  content: GameContent | null;
  usedIds: number[];
  categoryIds: number[];
  gameNo: number;
  picks: Record<string, string | null>; // buddy phase: sinnerId -> chosen buddy, carried into the next round
}

const IDLE_TTL_MS = 3 * 60 * 60 * 1000; // rooms vanish 3 hours after the last activity
const PLAYER_COLORS = 8;

function clean(v: unknown, max: number): string {
  return String(v ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
}
export function rid(n = 8): string {
  const abc = "abcdefghijkmnpqrstuvwxyz23456789";
  return Array.from(crypto.getRandomValues(new Uint8Array(n)), (x) => abc[x % abc.length]).join("");
}
export function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export class Room extends DurableObject<Env> {
  state: RoomState | null = null;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      this.state = (await ctx.storage.get<RoomState>("state")) ?? null;
      const s = this.state;
      if (s && s.build !== BUILD) {
        // Room from an older version: keep the code and the players, drop any game in progress.
        s.build = BUILD;
        s.phase = "lobby"; s.phaseEndsAt = null; s.round = null; s.roundIndex = -1; s.settings = null; s.content = null; s.picks = {};
        const ids = AVATARS.map((a) => a.id);
        for (const p of Object.values(s.players ?? {})) { if (!p.avatar || !AVATAR_IDS.has(p.avatar)) p.avatar = shuffle(ids)[0]; p.score = 0; p.sins = 0; }
        s.categoryIds = s.categoryIds ?? [];
        await ctx.storage.put("state", s);
      }
    });
  }

  async save() {
    if (!this.state) return;
    await this.ctx.storage.put("state", this.state);
    await this.schedule();
  }

  async schedule() {
    if (!this.state) return;
    const idleAt = this.state.lastActivity + IDLE_TTL_MS;
    const at = this.state.phaseEndsAt ? Math.min(this.state.phaseEndsAt, idleAt) : idleAt;
    await this.ctx.storage.setAlarm(at);
  }

  // ---- RPC from the worker ---------------------------------------------------
  async create(code: string): Promise<boolean> {
    if (this.state && Date.now() - this.state.lastActivity < IDLE_TTL_MS) return false;
    const now = Date.now();
    this.state = {
      build: BUILD, code, createdAt: now, lastActivity: now, phase: "lobby", phaseEndsAt: null, hostId: null, players: {},
      roundIndex: -1, round: null, settings: null, content: null, usedIds: [], categoryIds: [], gameNo: 0, picks: {},
    };
    await this.save();
    return true;
  }

  async exists(): Promise<boolean> {
    return !!this.state && Date.now() - this.state.lastActivity < IDLE_TTL_MS;
  }

  async fetch(req: Request): Promise<Response> {
    if (req.headers.get("Upgrade") !== "websocket") return new Response("Expected websocket", { status: 426 });
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ pid: null });
    if (!(await this.exists())) {
      server.send(JSON.stringify({ t: "error", code: "no_room", message: "This room doesn't exist (anymore)." }));
      server.close(4404, "no room");
    }
    return new Response(null, { status: 101, webSocket: client });
  }

  // ---- WebSocket handlers (hibernation API) ---------------------------------
  async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer) {
    try { await this.handleMessage(ws, raw); }
    catch (e: any) { console.error("room message failed", this.state?.code, e?.stack || e); try { this.sendError(ws, "server", "Something glitched. Try again."); } catch {} }
  }

  async handleMessage(ws: WebSocket, raw: string | ArrayBuffer) {
    if (!this.state) return;
    let msg: any;
    try { msg = JSON.parse(typeof raw === "string" ? raw : new TextDecoder().decode(raw)); } catch { return; }
    const att = (ws.deserializeAttachment() ?? {}) as { pid: string | null };
    const s = this.state;

    if (msg.t === "ping") { ws.send(JSON.stringify({ t: "pong", serverNow: Date.now() })); return; }
    s.lastActivity = Date.now();
    if (msg.t === "join") return this.onJoin(ws, msg);
    if (msg.t === "present") return this.onPresent(ws);

    const pid = att.pid;
    if (!pid || !s.players[pid]) { this.sendError(ws, "not_joined", "Join the room first."); return; }
    const isHost = s.hostId === pid;

    switch (msg.t) {
      case "start":
        if (!isHost) return this.sendError(ws, "not_host", "Only the host can start.");
        return this.startGame(ws, Array.isArray(msg.categoryIds) ? msg.categoryIds.map(Number).filter(Boolean) : s.categoryIds);
      case "avatar":
        if (!AVATAR_IDS.has(msg.id)) return;
        s.players[pid].avatar = msg.id;
        await this.save(); this.broadcast();
        return;
      case "decks":
        if (!isHost || (s.phase !== "lobby" && s.phase !== "final")) return;
        s.categoryIds = Array.isArray(msg.ids) ? [...new Set(msg.ids.map(Number).filter(Boolean))].slice(0, 50) as number[] : [];
        await this.save(); this.broadcast();
        return;
      case "react":
        return this.onReact(pid, msg.e);
      case "answer":
        return this.onAnswer(ws, pid, msg.a);
      case "buddy":
        return this.onBuddy(ws, pid, String(msg.pid ?? ""));
      case "skip":
        if (!isHost || s.phase === "lobby" || s.phase === "final") return;
        await this.advance();
        return;
      case "again":
        if (!isHost || s.phase !== "final") return;
        s.phase = "lobby"; s.phaseEndsAt = null; s.round = null; s.roundIndex = -1; s.picks = {};
        await this.save(); this.broadcast();
        return;
      case "kick": {
        if (!isHost || msg.pid === pid || !s.players[msg.pid]) return;
        for (const other of this.ctx.getWebSockets()) {
          const a = other.deserializeAttachment() as { pid: string | null };
          if (a?.pid === msg.pid) { other.send(JSON.stringify({ t: "kicked" })); other.close(4000, "kicked"); }
        }
        delete s.players[msg.pid];
        await this.save(); this.broadcast();
        await this.checkAllDone();
        return;
      }
    }
  }

  async webSocketClose(ws: WebSocket) { try { if ((ws.deserializeAttachment() as any)?.screen) { this.broadcast(ws); return; } await this.onDisconnect(ws); } catch (e: any) { console.error("close failed", e?.stack || e); } }
  async webSocketError(ws: WebSocket) { try { await this.onDisconnect(ws); } catch (e: any) { console.error("error handler failed", e?.stack || e); } }

  async onDisconnect(ws: WebSocket) {
    const s = this.state;
    if (!s) return;
    const att = ws.deserializeAttachment() as { pid: string | null } | null;
    const pid = att?.pid;
    if (!pid || !s.players[pid]) return;
    const stillOpen = this.ctx.getWebSockets().some((o) => o !== ws && o.readyState === WebSocket.OPEN && (o.deserializeAttachment() as any)?.pid === pid);
    if (stillOpen) return;
    s.players[pid].connected = false;
    if (s.phase === "lobby" && !s.gameNo) { (s.parked ??= {})[pid] = s.players[pid]; delete s.players[pid]; }
    if (s.hostId === pid) s.hostId = this.connectedIds()[0] ?? s.hostId;
    await this.save();
    this.broadcast();
    await this.checkAllDone();
  }

  async alarm() {
    try { await this.onAlarm(); }
    catch (e: any) {
      console.error("room alarm failed", this.state?.code, e?.stack || e);
      if (this.state?.phaseEndsAt) { this.state.phaseEndsAt = Date.now() + 3000; await this.save(); }
    }
  }

  async onAlarm() {
    const s = this.state;
    if (!s) return;
    const now = Date.now();
    if (now - s.lastActivity >= IDLE_TTL_MS) {
      for (const ws of this.ctx.getWebSockets()) ws.close(4410, "expired");
      await this.ctx.storage.deleteAll();
      this.state = null;
      return;
    }
    if (s.phaseEndsAt && now >= s.phaseEndsAt - 250) await this.advance();
    else await this.schedule();
  }

  // ---- Actions ---------------------------------------------------------------
  async onJoin(ws: WebSocket, msg: any) {
    const s = this.state!;
    let player = msg.pid && s.players[msg.pid];
    // Back in the lobby after a reload, a wrong tap or an app switch: same name, avatar and seat as before.
    const back = msg.pid ? s.parked?.[msg.pid] : undefined;
    if (back) delete s.parked![msg.pid];
    const clash = (o: Player) => (["avatar", "color", "seat"] as const).some((k) => (back as any)?.[k] !== undefined && (o as any)[k] === (back as any)[k]);
    if (!player && back && back.token === msg.token && s.phase === "lobby" && !Object.values(s.players).some(clash)) player = s.players[back.id] = back;
    if (player && player.token === msg.token) {
      player.connected = true;
    } else {
      const max = s.settings?.game.maxPlayers ?? (await this.contentStub().publicSettings()).game.maxPlayers;
      if (Object.keys(s.players).length >= max) return this.sendError(ws, "full", "This room is full.");
      let name = clean(msg.name, 16) || "Player";
      const taken = new Set(Object.values(s.players).map((p) => p.name.toLowerCase()));
      let n = 2;
      const base = name;
      while (taken.has(name.toLowerCase())) name = `${base.slice(0, 14)}${n++}`;
      const used = new Set(Object.values(s.players).map((p) => p.color));
      let color = 0;
      while (used.has(color) && color < PLAYER_COLORS - 1) color++;
      const takenAv = new Set(Object.values(s.players).map((p) => p.avatar));
      const freeAv = AVATARS.map((a) => a.id).filter((a) => !takenAv.has(a));
      const avatar = shuffle(freeAv.length ? freeAv : AVATARS.map((a) => a.id))[0];
      player = { id: rid(10), name, token: rid(24), score: 0, sins: 0, connected: true, joinedAt: Date.now(), color, avatar };
      s.players[player.id] = player;
    }
    if (!s.hostId || !s.players[s.hostId] || !s.players[s.hostId].connected) s.hostId = player.id;
    ws.serializeAttachment({ pid: player.id });
    ws.send(JSON.stringify({ t: "welcome", pid: player.id, token: player.token, code: s.code, build: BUILD }));
    await this.save();
    this.broadcast();
  }

  // Live reactions: a phone throws an emoji onto the big screen. Not game state: nothing is saved,
  // only Presentation Mode screens get it. One per player every 400 ms.
  private reactAt = new Map<string, number>();
  onReact(pid: string, e: unknown) {
    const i = Number(e);
    if (!Number.isInteger(i) || i < 0 || i > 5) return;
    const now = Date.now();
    if (now - (this.reactAt.get(pid) ?? 0) < 400) return;
    this.reactAt.set(pid, now);
    const out = JSON.stringify({ t: "react", pid, e: i });
    for (const ws of this.ctx.getWebSockets()) {
      if (ws.readyState !== WebSocket.OPEN || !(ws.deserializeAttachment() as any)?.screen) continue;
      try { ws.send(out); } catch { /* closing */ }
    }
  }

  // Presentation Mode: a big screen (TV, beamer) that watches the room without playing.
  async onPresent(ws: WebSocket) {
    const s = this.state!;
    ws.serializeAttachment({ pid: null, screen: true });
    ws.send(JSON.stringify({ t: "welcome", screen: true, code: s.code, build: BUILD }));
    await this.save();
    this.broadcast();
  }

  async startGame(ws: WebSocket, categoryIds: number[]) {
    const s = this.state!;
    if (s.phase !== "lobby" && s.phase !== "final") return;
    const content = await this.contentStub().getGameContent(categoryIds);
    const connected = this.connectedIds();
    if (connected.length < content.settings.game.minPlayers) {
      return this.sendError(ws, "too_few", `You need at least ${content.settings.game.minPlayers} players.`);
    }
    if (!content.statements.length) return this.sendError(ws, "no_content", "These decks are empty.");
    for (const p of Object.values(s.players)) {
      if (!p.connected) delete s.players[p.id];
      else { p.score = 0; p.sins = 0; }
    }
    s.content = content;
    s.settings = content.settings;
    s.categoryIds = categoryIds;
    s.roundIndex = -1;
    s.picks = {};
    s.gameNo += 1;
    await this.nextRound();
  }

  async onAnswer(ws: WebSocket, pid: string, a: unknown) {
    const s = this.state!;
    const r = s.round;
    if (s.phase !== "answer" || !r) return;
    if (a !== "guilty" && a !== "innocent") return;
    const turn = r.turns[r.current];
    if (turn.answers[pid]) return this.sendError(ws, "answered", "You already answered. No take-backs.");
    turn.answers[pid] = a;
    if (!r.participants.includes(pid)) r.participants.push(pid); // joined mid-round: plays from now on
    await this.save();
    this.broadcast();
    await this.checkAllDone();
  }

  async onBuddy(ws: WebSocket, pid: string, buddy: string) {
    const s = this.state!;
    if (s.phase !== "buddy" || !(pid in s.picks)) return;
    if (s.picks[pid]) return this.sendError(ws, "picked", "You already picked your buddy.");
    if (buddy === pid || !s.players[buddy]) return this.sendError(ws, "bad_buddy", "Pick someone else.");
    s.picks[pid] = buddy;
    await this.save();
    this.broadcast();
    await this.checkAllDone();
  }

  // ---- Engine ----------------------------------------------------------------
  connectedIds(): string[] {
    const s = this.state!;
    return Object.values(s.players).filter((p) => p.connected).sort((a, b) => a.joinedAt - b.joinedAt).map((p) => p.id);
  }

  async checkAllDone() {
    const s = this.state!;
    const r = s.round;
    if (!r) return;
    const online = this.connectedIds();
    if (s.phase === "answer") {
      const turn = r.turns[r.current];
      if (online.length && online.every((id) => turn.answers[id])) await this.advance();
    } else if (s.phase === "buddy") {
      if (Object.entries(s.picks).every(([id, b]) => b || !s.players[id]?.connected)) await this.advance();
    }
  }

  setPhase(phase: Phase, seconds: number | null) {
    const s = this.state!;
    s.phase = phase;
    s.phaseEndsAt = seconds ? Date.now() + seconds * 1000 : null;
  }

  drawStatements(n: number): Turn[] {
    const s = this.state!;
    let pool = s.content!.statements.filter((x) => !s.usedIds.includes(x.id));
    if (pool.length < n) { s.usedIds = []; pool = s.content!.statements; } // deck played through: start over
    const picked = shuffle(pool).slice(0, n);
    s.usedIds.push(...picked.map((x) => x.id));
    return picked.map((x) => ({ text: x.text, answers: {} }));
  }

  async nextRound() {
    const s = this.state!;
    const g = s.settings!.game;
    s.roundIndex += 1;
    if (s.roundIndex >= Math.max(1, g.rounds)) {
      s.round = null;
      this.setPhase("final", null);
      await this.save();
      this.broadcast();
      return;
    }
    const buddies: Record<string, string> = {};
    for (const [sinner, buddy] of Object.entries(s.picks)) if (buddy && s.players[sinner] && s.players[buddy]) buddies[sinner] = buddy;
    s.picks = {};
    s.round = {
      index: s.roundIndex, participants: this.connectedIds(), turns: this.drawStatements(Math.max(1, g.statementsPerRound)),
      current: 0, gained: {}, buddies,
    };
    this.setPhase("intro", s.settings!.timers.introSeconds + (Object.keys(buddies).length ? 3 : 0));
    await this.save();
    this.broadcast();
  }

  async advance() {
    const s = this.state!;
    const r = s.round;
    const t = s.settings?.timers;
    switch (s.phase) {
      case "intro":
        this.setPhase("answer", t!.answerSeconds);
        break;
      case "answer":
        this.scoreTurn();
        this.setPhase("reveal", t!.revealSeconds);
        break;
      case "reveal":
        if (r!.current + 1 < r!.turns.length) {
          r!.current += 1;
          this.setPhase("answer", t!.answerSeconds);
        } else {
          this.enterResults();
        }
        break;
      case "results": {
        const more = s.roundIndex + 1 < Math.max(1, s.settings!.game.rounds);
        const sinners = (r!.sinners ?? []).filter((id) => s.players[id]?.connected);
        if (more && sinners.length && this.connectedIds().length >= 2) {
          s.picks = Object.fromEntries(sinners.map((id) => [id, null]));
          this.setPhase("buddy", t!.buddySeconds);
          break;
        }
        await this.nextRound();
        return;
      }
      case "buddy": {
        // Sinners who didn't pick in time get a random buddy.
        for (const [id, b] of Object.entries(s.picks)) {
          if (b) continue;
          const others = this.connectedIds().filter((x) => x !== id);
          s.picks[id] = others.length ? shuffle(others)[0] : null;
        }
        await this.nextRound();
        return;
      }
      default:
        return;
    }
    await this.save();
    this.broadcast();
  }

  // Server-side scoring for one statement. All values come from the configurable settings.
  scoreTurn() {
    const s = this.state!;
    const r = s.round!;
    const sc = s.settings!.scoring;
    const turn = r.turns[r.current];
    const guilty = Object.entries(turn.answers).filter(([id, a]) => a === "guilty" && s.players[id]).map(([id]) => id);
    const answered = Object.keys(turn.answers).filter((id) => s.players[id]).length;
    turn.guilty = guilty;
    turn.lone = guilty.length === 1 && answered >= 3 ? guilty[0] : null;
    const sips: Record<string, number> = {};
    for (const id of guilty) {
      const p = s.players[id];
      const pts = sc.pointsPerSin + (turn.lone === id ? sc.loneSinnerBonus : 0);
      p.score += pts;
      p.sins += 1;
      r.gained[id] = (r.gained[id] ?? 0) + pts;
      sips[id] = (sips[id] ?? 0) + 1;
      const buddy = r.buddies[id];
      if (buddy && s.players[buddy]) sips[buddy] = (sips[buddy] ?? 0) + 1;
    }
    turn.sips = sips;
  }

  enterResults() {
    const s = this.state!;
    const r = s.round!;
    const ids = Object.keys(r.gained).filter((id) => s.players[id]);
    const top = Math.max(0, ...ids.map((id) => r.gained[id]));
    r.sinners = top > 0 ? ids.filter((id) => r.gained[id] === top) : [];
    this.setPhase("results", s.settings!.timers.resultsSeconds);
  }

  // ---- Views -----------------------------------------------------------------
  contentStub() {
    return this.env.CONTENT.get(this.env.CONTENT.idFromName("global"));
  }

  sendError(ws: WebSocket, code: string, message: string) {
    ws.send(JSON.stringify({ t: "error", code, message }));
  }

  broadcast(closing?: WebSocket) {
    const sockets = this.ctx.getWebSockets().filter((w) => w !== closing);
    const screens = sockets.filter((w) => w.readyState === WebSocket.OPEN && (w.deserializeAttachment() as any)?.screen).length;
    let screenView: string | null = null;
    for (const ws of sockets) {
      const att = ws.deserializeAttachment() as { pid: string | null; screen?: boolean } | null;
      if (!att?.pid && !att?.screen) continue;
      try {
        if (att.screen) ws.send(screenView ??= JSON.stringify({ ...this.view(null), screen: true, screens }));
        else ws.send(JSON.stringify({ ...this.view(att.pid!), screens }));
      } catch { /* socket closing */ }
    }
  }

  // pid null = the Presentation Mode screen: sees what everyone sees.
  view(pid: string | null) {
    const s = this.state!;
    const r = s.round;
    const turn = r && (s.phase === "answer" || s.phase === "reveal") ? r.turns[r.current] : null;
    const buddyOf: Record<string, string> = {};
    for (const [sinner, b] of Object.entries(r?.buddies ?? {})) buddyOf[b] = sinner;

    const players = Object.values(s.players)
      .sort((a, b) => a.joinedAt - b.joinedAt)
      .map((p) => ({
        id: p.id, name: p.name, score: p.score, sins: p.sins, connected: p.connected, color: p.color, avatar: p.avatar,
        answer: turn?.answers[p.id] ?? null, // open voting: everyone sees everyone's answer
        gained: r?.gained[p.id] ?? 0,
        buddy: r?.buddies[p.id] ?? null, // the buddy this player drags along
        buddyOf: buddyOf[p.id] ?? null, // the sinner this player drinks with
      }));

    const g = s.settings?.game;
    const out: any = {
      t: "state",
      build: BUILD,
      serverNow: Date.now(),
      code: s.code,
      me: pid,
      hostId: s.hostId,
      phase: s.phase,
      phaseEndsAt: s.phaseEndsAt,
      gameNo: s.gameNo,
      players,
      totalRounds: g?.rounds ?? 3,
      perRound: g?.statementsPerRound ?? 6,
      scoring: s.settings?.scoring ?? null,
      categoryIds: s.categoryIds,
    };
    if (r) {
      out.round = { index: r.index, sinners: r.sinners ?? [], current: r.current, total: r.turns.length };
      if (turn) {
        out.turn = { number: r.current + 1, text: turn.text, mine: pid ? turn.answers[pid] ?? null : null };
        if (s.phase === "reveal") out.turn.result = { guilty: turn.guilty ?? [], lone: turn.lone ?? null, sips: turn.sips ?? {} };
      }
    }
    if (s.phase === "buddy") out.picks = s.picks;
    return out;
  }
}

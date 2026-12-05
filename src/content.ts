// Content database: decks (categories), statements and settings.
// One global Durable Object with SQLite storage. Edited through the admin dashboard.
import { DurableObject } from "cloudflare:workers";
import { DEFAULT_SETTINGS, SEED_DECKS, type Settings } from "./seed";
import type { Env } from "./worker";

export interface Category { id: number; slug: string; name: string; active: number; sort: number; description: string; art: string; color: string }
export interface Statement { id: number; category_id: number; text: string; active: number }

export const DECK_ARTS = ["discoball", "donut", "lips", "crown", "star", "cherry", "fire", "skull"];
export const DECK_COLORS = ["pink", "violet", "sunset", "red", "cyan", "acid"];

export interface GameContent {
  statements: Statement[];
  settings: Settings;
}

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });

function cleanText(v: unknown, max = 300): string {
  return String(v ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
}

// Admins may paste a full sentence: strip the opener so the app can add it consistently.
export function cleanStatement(v: unknown): string {
  return cleanText(v, 160).replace(/^never\s+have\s+i\s+ever\s*/i, "").replace(/^[,.:…-]+\s*/, "").replace(/[.!]+$/, "");
}

function deepMerge<T>(base: T, patch: any): T {
  if (typeof base !== "object" || base === null) return (patch ?? base) as T;
  const out: any = Array.isArray(base) ? [...(base as any)] : { ...base };
  for (const k of Object.keys(base as any)) {
    if (patch && k in patch) {
      const bv = (base as any)[k];
      out[k] = typeof bv === "number" ? (Number.isFinite(Number(patch[k])) ? Number(patch[k]) : bv) : deepMerge(bv, patch[k]);
    }
  }
  return out;
}

export class Content extends DurableObject<Env> {
  sql: SqlStorage;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    ctx.blockConcurrencyWhile(async () => this.migrate());
  }

  migrate() {
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS categories (id INTEGER PRIMARY KEY AUTOINCREMENT, slug TEXT UNIQUE, name TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1, sort INTEGER NOT NULL DEFAULT 0,
        description TEXT NOT NULL DEFAULT '', art TEXT NOT NULL DEFAULT 'star', color TEXT NOT NULL DEFAULT 'pink');
      CREATE TABLE IF NOT EXISTS statements (id INTEGER PRIMARY KEY AUTOINCREMENT, category_id INTEGER NOT NULL, text TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1);
      CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    `);
    const seeded = this.sql.exec("SELECT value FROM settings WHERE key = 'seeded'").toArray();
    if (!seeded.length) this.seed();
    this.contentUpdates();
  }

  // Versioned content updates for the live database (the seed only runs once).
  // Add a block `if (v < N) { ...; set content_v = N }` for every change that must reach the live game.
  contentUpdates() {
    const row = this.sql.exec("SELECT value FROM settings WHERE key = 'content_v'").toArray()[0];
    const v = row ? Number(row.value) : 1;
    void v;
  }

  seed() {
    this.ctx.storage.transactionSync(() => {
      SEED_DECKS.forEach((d, i) => {
        const id = this.sql.exec("INSERT INTO categories (slug, name, sort, description, art, color) VALUES (?, ?, ?, ?, ?, ?) RETURNING id",
          d.slug, d.name, i, d.description, d.art, d.color).one().id as number;
        for (const s of d.statements) this.sql.exec("INSERT INTO statements (category_id, text) VALUES (?, ?)", id, s);
      });
      this.sql.exec("INSERT INTO settings (key, value) VALUES ('game', ?), ('seeded', '1'), ('content_v', '1')", JSON.stringify(DEFAULT_SETTINGS));
    });
  }

  getSettings(): Settings {
    const row = this.sql.exec("SELECT value FROM settings WHERE key = 'game'").toArray()[0];
    return deepMerge(DEFAULT_SETTINGS, row ? JSON.parse(row.value as string) : {});
  }

  // ---- RPC used by game rooms ------------------------------------------------
  async getGameContent(categoryIds: number[] | null): Promise<GameContent> {
    const cats = (this.sql.exec("SELECT id FROM categories WHERE active = 1").toArray() as any[]).map((r) => r.id as number);
    const chosen = categoryIds?.length ? cats.filter((id) => categoryIds.includes(id)) : cats;
    const useIds = chosen.length ? chosen : cats;
    const statements = (this.sql.exec(
      `SELECT * FROM statements WHERE active = 1 AND category_id IN (${useIds.map(() => "?").join(",") || "NULL"})`,
      ...useIds,
    ).toArray() as unknown) as Statement[];
    return { statements, settings: this.getSettings() };
  }

  async publicCategories() {
    return this.sql.exec(`SELECT c.id, c.name, c.description, c.art, c.color,
      (SELECT COUNT(*) FROM statements s WHERE s.category_id = c.id AND s.active = 1) AS prompts
      FROM categories c WHERE c.active = 1 ORDER BY c.sort, c.id`).toArray();
  }

  async publicSettings() {
    return this.getSettings();
  }

  // ---- Admin HTTP API (auth is checked in the worker) ------------------------
  async fetch(req: Request): Promise<Response> {
    const url = new URL(req.url);
    const parts = url.pathname.replace(/^\/api\/admin\/?/, "").split("/").filter(Boolean);
    const [resource, idStr] = parts;
    const id = idStr ? Number(idStr) : null;
    const body: any = ["POST", "PUT", "PATCH"].includes(req.method) ? await req.json().catch(() => ({})) : {};

    try {
      if (resource === "content" && req.method === "GET") {
        return json({
          categories: this.sql.exec("SELECT * FROM categories ORDER BY sort, id").toArray(),
          arts: DECK_ARTS,
          colors: DECK_COLORS,
          statements: this.sql.exec("SELECT * FROM statements ORDER BY category_id, id").toArray(),
          settings: this.getSettings(),
        });
      }

      if (resource === "settings" && req.method === "PUT") {
        const merged = deepMerge(DEFAULT_SETTINGS, body);
        this.sql.exec("INSERT OR REPLACE INTO settings (key, value) VALUES ('game', ?)", JSON.stringify(merged));
        return json(merged);
      }

      if (resource === "settings" && req.method === "DELETE") {
        this.sql.exec("INSERT OR REPLACE INTO settings (key, value) VALUES ('game', ?)", JSON.stringify(DEFAULT_SETTINGS));
        return json(DEFAULT_SETTINGS);
      }

      if (resource === "categories") {
        if (req.method === "POST") {
          const name = cleanText(body.name, 60);
          if (!name) return json({ error: "Name is required" }, 400);
          const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") + "-" + Date.now().toString(36);
          const sort = (this.sql.exec("SELECT COALESCE(MAX(sort), 0) + 1 AS s FROM categories").one().s as number);
          return json(this.sql.exec("INSERT INTO categories (slug, name, sort) VALUES (?, ?, ?) RETURNING *", slug, name, sort).one());
        }
        if (req.method === "PUT" && id) {
          const cur = this.sql.exec("SELECT * FROM categories WHERE id = ?", id).toArray()[0] as any;
          if (!cur) return json({ error: "Not found" }, 404);
          const name = body.name !== undefined ? cleanText(body.name, 60) || cur.name : cur.name;
          const active = body.active !== undefined ? (body.active ? 1 : 0) : cur.active;
          const sort = body.sort !== undefined ? Number(body.sort) || 0 : cur.sort;
          const description = body.description !== undefined ? cleanText(body.description, 200) : cur.description;
          const art = DECK_ARTS.includes(body.art) ? body.art : cur.art;
          const color = DECK_COLORS.includes(body.color) ? body.color : cur.color;
          return json(this.sql.exec("UPDATE categories SET name = ?, active = ?, sort = ?, description = ?, art = ?, color = ? WHERE id = ? RETURNING *", name, active, sort, description, art, color, id).one());
        }
        if (req.method === "DELETE" && id) {
          this.sql.exec("DELETE FROM statements WHERE category_id = ?", id);
          this.sql.exec("DELETE FROM categories WHERE id = ?", id);
          return json({ ok: true });
        }
      }

      if (resource === "statements") {
        if (req.method === "POST") {
          const text = cleanStatement(body.text);
          if (!text) return json({ error: "Text is required" }, 400);
          const cat = Number(body.category_id) || null;
          if (!cat || !this.sql.exec("SELECT id FROM categories WHERE id = ?", cat).toArray().length) return json({ error: "Pick a deck" }, 400);
          return json(this.sql.exec("INSERT INTO statements (category_id, text) VALUES (?, ?) RETURNING *", cat, text).one());
        }
        if (req.method === "PUT" && id) {
          const cur = this.sql.exec("SELECT * FROM statements WHERE id = ?", id).toArray()[0] as any;
          if (!cur) return json({ error: "Not found" }, 404);
          const text = body.text !== undefined ? cleanStatement(body.text) || cur.text : cur.text;
          const active = body.active !== undefined ? (body.active ? 1 : 0) : cur.active;
          const cat = body.category_id !== undefined ? Number(body.category_id) || cur.category_id : cur.category_id;
          return json(this.sql.exec("UPDATE statements SET text = ?, active = ?, category_id = ? WHERE id = ? RETURNING *", text, active, cat, id).one());
        }
        if (req.method === "DELETE" && id) {
          this.sql.exec("DELETE FROM statements WHERE id = ?", id);
          return json({ ok: true });
        }
      }
      return json({ error: "Not found" }, 404);
    } catch (e: any) {
      return json({ error: String(e?.message || e) }, 500);
    }
  }
}

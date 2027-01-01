// A small layer over Postgres: env.DB.prepare(sql).bind(...).first() / .all() / .run(), and batch() for all-or-nothing.
import pg from 'pg';
pg.types.setTypeParser(20, Number); // counts arrive as numbers

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, name TEXT NOT NULL DEFAULT '', password TEXT, customer TEXT, created_by TEXT, adult_at INTEGER, adult_blocked INTEGER, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS sessions (hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);
CREATE TABLE IF NOT EXISTS links (hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS purchases (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), product TEXT NOT NULL, payment_intent TEXT, amount INTEGER, source TEXT, status TEXT NOT NULL DEFAULT 'paid', created_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS purchases_user ON purchases(user_id, product);
CREATE INDEX IF NOT EXISTS purchases_pi ON purchases(payment_intent);
CREATE TABLE IF NOT EXISTS subscriptions (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), customer TEXT NOT NULL, status TEXT NOT NULL, period_end INTEGER, ending INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS subscriptions_user ON subscriptions(user_id);
CREATE TABLE IF NOT EXISTS lessons (id TEXT PRIMARY KEY, product TEXT NOT NULL, module TEXT NOT NULL DEFAULT '', position INTEGER NOT NULL DEFAULT 0, title TEXT NOT NULL, notes TEXT NOT NULL DEFAULT '', video TEXT NOT NULL DEFAULT '', captions TEXT NOT NULL DEFAULT '', file TEXT NOT NULL DEFAULT '', sample INTEGER NOT NULL DEFAULT 0, published INTEGER NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS lessons_product ON lessons(product, position);
CREATE TABLE IF NOT EXISTS progress (user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, lesson_id TEXT NOT NULL REFERENCES lessons(id) ON DELETE CASCADE, seconds INTEGER NOT NULL DEFAULT 0, done INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (user_id, lesson_id));
CREATE TABLE IF NOT EXISTS plans (user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, body TEXT NOT NULL, updated_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS audit (id TEXT PRIMARY KEY, at INTEGER NOT NULL, who TEXT NOT NULL, what TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS done (id TEXT PRIMARY KEY, at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS attempts (key TEXT PRIMARY KEY, count INTEGER NOT NULL, resets_at INTEGER NOT NULL);`;

const numbered = (sql) => { let n = 0; return sql.replace(/\?(\d+)?/g, (_, d) => `$${d ?? ++n}`); };
class Statement {
  constructor(db, sql, args = []) { Object.assign(this, { db, sql, args }); }
  bind(...args) { return new Statement(this.db, this.sql, args.map((a) => a ?? null)); }
  async on(client) { await this.db.ready(); return (client ?? this.db.pool).query(numbered(this.sql), this.args); }
  async first() { return (await this.on()).rows[0] ?? null; }
  async all() { return { results: (await this.on()).rows }; }
  async run() { return { meta: { changes: (await this.on()).rowCount } }; }
}
export class DB {
  constructor(url) { this.pool = new pg.Pool({ connectionString: url, max: 5, idleTimeoutMillis: 10000, connectionTimeoutMillis: 8000 }); this.pool.on('error', () => {}); }
  /** Creates the tables the first time. The lock stops two servers doing it at once. */
  ready() {
    return this.made ??= (async () => {
      const c = await this.pool.connect();
      try { await c.query('BEGIN'); await c.query('SELECT pg_advisory_xact_lock(718281)'); await c.query(SCHEMA); await c.query('COMMIT'); } catch (e) { await c.query('ROLLBACK').catch(() => {}); this.made = null; throw e; } finally { c.release(); }
    })();
  }
  prepare(sql) { return new Statement(this, sql); }
  async batch(statements) {
    await this.ready(); const c = await this.pool.connect();
    try { await c.query('BEGIN'); const out = []; for (const s of statements) out.push({ results: (await s.on(c)).rows }); await c.query('COMMIT'); return out; } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); }
  }
}

// A thin layer over Cloudflare D1, so an empty value is always saved as NULL instead of failing
class Statement {
  constructor(db, sql, args = []) { Object.assign(this, { db, sql, args }); }
  bind(...args) { return new Statement(this.db, this.sql, args.map((a) => a ?? null)); }
  get ready() { const s = this.db.d1.prepare(this.sql); return this.args.length ? s.bind(...this.args) : s; }
  first() { return this.ready.first(); }
  all() { return this.ready.all(); }
  run() { return this.ready.run(); }
}
export class DB {
  constructor(d1) { this.d1 = d1; }
  prepare(sql) { return new Statement(this, sql); }
  /** All of them happen, or none do */
  batch(statements) { return this.d1.batch(statements.map((s) => s.ready)); }
}

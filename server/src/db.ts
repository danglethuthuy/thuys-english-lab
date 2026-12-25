import pg from 'pg'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { config } from './config.js';
pg.types.setTypeParser(1700, (v) => Number(v)); pg.types.setTypeParser(20, (v) => Number(v));
export let pool: pg.Pool;
export function connect(url = config.databaseUrl) { if (!url) throw new Error('Thiếu biến DATABASE_URL. Xem file .env.example.'); const ssl = /sslmode=(require|verify|prefer)/.test(url) || /\.(neon\.tech|render\.com|supabase\.co|aws[^/]*\.rds\.amazonaws\.com)/.test(url) ? { rejectUnauthorized: false } : undefined; pool = new pg.Pool({ connectionString: url, max: 10, ssl }); pool.on('error', (e) => console.error('Lỗi kết nối database:', e.message)); return pool; }
const camel = (s: string) => s.replace(/_([a-z])/g, (_m, c) => c.toUpperCase());
export type Row = Record<string, any>; export type Db = { query: (t: string, p?: any[]) => Promise<pg.QueryResult<any>> };
const conv = (rows: any[]): any[] => rows.map((r) => { const o: Row = {}; for (const k in r) o[camel(k)] = r[k]; return o; });
export async function q<T = Row>(text: string, params: any[] = [], db: Db = pool): Promise<T[]> { return conv((await db.query(text, params)).rows) as T[]; }
export async function one<T = any>(text: string, params: any[] = [], db: Db = pool): Promise<T | undefined> { return (await q<T>(text, params, db))[0]; }
export async function tx<T>(fn: (c: pg.PoolClient) => Promise<T>): Promise<T> { const c = await pool.connect(); try { await c.query('BEGIN'); const r = await fn(c); await c.query('COMMIT'); return r; } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); } }
function migrationsDir() { const here = path.dirname(fileURLToPath(import.meta.url)); for (const d of [path.join(here, 'migrations'), path.join(here, '../migrations'), path.resolve('server/migrations')]) if (fs.existsSync(d)) return d; throw new Error('Không tìm thấy thư mục migrations'); }
/** Chỉ thêm thay đổi mới, không bao giờ xoá dữ liệu cũ. Mỗi file chạy đúng một lần trong một giao dịch. */
export async function migrate(log = true) {
  const c = await pool.connect();
  try {
    await c.query('SELECT pg_advisory_lock(727001)'); await c.query('CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
    const done = new Set((await c.query('SELECT name FROM schema_migrations')).rows.map((r) => r.name)); const dir = migrationsDir();
    for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.sql')).sort()) if (!done.has(f)) { await c.query('BEGIN'); try { await c.query(fs.readFileSync(path.join(dir, f), 'utf8')); await c.query('INSERT INTO schema_migrations(name) VALUES ($1)', [f]); await c.query('COMMIT'); if (log) console.log('Đã áp dụng', f); } catch (e) { await c.query('ROLLBACK'); throw e; } }
  } finally { await c.query('SELECT pg_advisory_unlock(727001)').catch(() => {}); c.release(); }
}

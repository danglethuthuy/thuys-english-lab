/** Chạy PostgreSQL kèm sẵn (gói embedded-postgres) để dùng thử trên máy cá nhân, không cần cài PostgreSQL. */
import path from 'node:path'; import fs from 'node:fs'; import net from 'node:net'; import os from 'node:os';
const free = () => new Promise<number>((ok, no) => { const s = net.createServer(); s.once('error', no); s.listen(0, '127.0.0.1', () => { const p = (s.address() as net.AddressInfo).port; s.close(() => ok(p)); }); });
export async function startPostgres(dir: string, quiet = true) {
  let EP: any; try { EP = (await import('embedded-postgres')).default; } catch { throw new Error('Thiếu gói embedded-postgres cho hệ điều hành này. Hãy cài PostgreSQL và đặt DATABASE_URL (xem docs/TRIEN-KHAI-BAO-TRI.md).'); }
  const databaseDir = path.resolve(dir); const fresh = !fs.existsSync(path.join(databaseDir, 'PG_VERSION')); fs.mkdirSync(path.dirname(databaseDir), { recursive: true });
  const port = await free(); const err: string[] = [];
  const pg = new EP({ databaseDir, port, user: 'tel', password: 'tel', persistent: true, initdbFlags: ['--encoding=UTF8', '--locale=C', '--lc-messages=C'], postgresFlags: ['-c', 'listen_addresses=127.0.0.1'], createPostgresUser: os.userInfo().uid === 0, onLog: (m: any) => { if (!quiet) console.log(String(m)); }, onError: (m: any) => { err.push(String(m)); } });
  try { if (fresh) await pg.initialise(); await pg.start(); if (fresh) await pg.createDatabase('tel'); } catch (e: any) { throw new Error(`Không khởi động được PostgreSQL kèm sẵn: ${e?.message ?? e}\n${err.slice(-5).join('')}`); }
  return { url: `postgres://tel:tel@127.0.0.1:${port}/tel`, stop: () => pg.stop() as Promise<void> };
}

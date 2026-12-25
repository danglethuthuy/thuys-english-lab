import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import type { Server } from 'node:http'; import { startPostgres } from '../scripts/embedded.js';
export async function boot(port = 0) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tel-')); fs.chmodSync(tmp, 0o755); process.env.DATA_DIR = path.join(tmp, 'data'); process.env.COOKIE_SECURE = 'false'; const pg = process.env.TEST_DATABASE_URL ? { url: process.env.TEST_DATABASE_URL, stop: async () => {} } : await startPostgres(path.join(tmp, 'pg'));
  const db = await import('../server/src/db.js'); db.connect(pg.url); await db.migrate(false); const { setup } = await import('../server/src/auth.js'); setup.key = 'SETUP-TEST'; const { createApp } = await import('../server/src/app.js');
  const srv = await new Promise<Server>((ok) => { const s = createApp().listen(port, () => ok(s)); }); const base = `http://localhost:${(srv.address() as any).port}`;
  return { base, tmp, pgUrl: pg.url, stop: async () => { srv.closeAllConnections(); srv.close(); await db.pool.end().catch(() => {}); await pg.stop(); fs.rmSync(tmp, { recursive: true, force: true }); } };
}
export class Client {
  cookie = ''; constructor(public base: string) {}
  async raw(m: string, p: string, body?: any, headers: Record<string, string> = {}) { const f = body instanceof FormData; const r = await fetch(this.base + '/api' + p, { method: m, headers: { 'x-tel': '1', cookie: this.cookie, ...(body && !f ? { 'content-type': 'application/json' } : {}), ...headers }, body: body ? (f ? body : JSON.stringify(body)) : undefined }); const c = r.headers.get('set-cookie'); if (c) this.cookie = c.split(';')[0]; return r; }
  async call(m: string, p: string, body?: any): Promise<{ status: number; body: any }> { const r = await this.raw(m, p, body); const t = await r.text(); let b: any = t; try { b = JSON.parse(t); } catch { /* văn bản */ } return { status: r.status, body: b }; }
  async ok(m: string, p: string, body?: any) { const r = await this.call(m, p, body); if (r.status >= 300) throw new Error(`${m} ${p} → ${r.status} ${JSON.stringify(r.body)}`); return r.body; }
}
export const form = (buf: Buffer, name: string, extra: Record<string, string> = {}) => { const f = new FormData(); for (const k in extra) f.set(k, extra[k]); f.set('file', new Blob([new Uint8Array(buf)]), name); return f; };

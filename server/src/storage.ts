import fs from 'node:fs/promises'; import path from 'node:path'; import { config } from './config.js'; import { one, pool, type Db } from './db.js';
const file = (id: string) => { if (!/^[0-9a-f-]{36}$/.test(id)) throw new Error('bad id'); return path.join(config.dataDir, 'files', id.slice(0, 2), id); };
export async function putBlob(id: string, data: Buffer, db: Db = pool) { if (config.storage === 'db') await db.query('INSERT INTO file_blobs(file_id,data) VALUES ($1,$2) ON CONFLICT (file_id) DO UPDATE SET data=excluded.data', [id, data]); else { await fs.mkdir(path.dirname(file(id)), { recursive: true }); await fs.writeFile(file(id), data); } }
/** Cả lớp mở cùng một file nghe thì chỉ đọc một lần, tránh đầy bộ nhớ máy chủ. */
const CACHE_MAX = 64 * 1024 * 1024; const cache = new Map<string, Buffer>(); const loading = new Map<string, Promise<Buffer | undefined>>(); let cached = 0;
const forget = (id: string) => { const b = cache.get(id); if (b) { cached -= b.length; cache.delete(id); } };
export async function getBlobCached(id: string): Promise<Buffer | undefined> {
  const hit = cache.get(id); if (hit) { cache.delete(id); cache.set(id, hit); return hit; }
  let p = loading.get(id); if (!p) { p = getBlob(id).finally(() => loading.delete(id)); loading.set(id, p); }
  const b = await p; if (b && b.length <= CACHE_MAX / 2 && !cache.has(id)) { cache.set(id, b); cached += b.length; for (const k of cache.keys()) { if (cached <= CACHE_MAX) break; if (k !== id) forget(k); } }
  return b;
}
/** xoá hẳn một file không còn nơi nào dùng */
export async function dropFile(id: string) {
  const used = await one(`SELECT 1 AS x WHERE EXISTS (SELECT 1 FROM learning_materials WHERE file_id=$1) OR EXISTS (SELECT 1 FROM exam_audios WHERE file_id=$1) OR EXISTS (SELECT 1 FROM exam_images WHERE file_id=$1) OR EXISTS (SELECT 1 FROM exams WHERE source_file_id=$1) OR EXISTS (SELECT 1 FROM vocabulary WHERE image_file_id=$1 OR audio_file_id=$1)`, [id]); if (used) return;
  await pool.query('DELETE FROM files WHERE id=$1', [id]); forget(id); if (config.storage === 'local') await fs.unlink(file(id)).catch(() => {});
}
export async function getBlob(id: string): Promise<Buffer | undefined> { if (config.storage === 'db') return (await one('SELECT data FROM file_blobs WHERE file_id=$1', [id]))?.data; try { return await fs.readFile(file(id)); } catch { return undefined; } }
export async function saveFile(kind: string, name: string, mime: string, data: Buffer, db: Db = pool): Promise<string> { const r = await one('INSERT INTO files(kind,name,mime,size) VALUES ($1,$2,$3,$4) RETURNING id', [kind, name.slice(0, 200), mime, data.length], db); await putBlob(r.id, data, db); return r.id; }
const TYPES: Record<string, [string, (b: Buffer) => boolean]> = (() => {
  const zip = (b: Buffer) => b[0] === 0x50 && b[1] === 0x4b, ole = (b: Buffer) => b[0] === 0xd0 && b[1] === 0xcf, has = (s: string, at = 0) => (b: Buffer) => b.subarray(at, at + s.length).toString('latin1') === s;
  const mp3 = (b: Buffer) => has('ID3')(b) || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0);
  return { docx: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', zip], doc: ['application/msword', ole], pptx: ['application/vnd.openxmlformats-officedocument.presentationml.presentation', zip], ppt: ['application/vnd.ms-powerpoint', ole], xlsx: ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', zip], xls: ['application/vnd.ms-excel', ole], pdf: ['application/pdf', (b) => b.subarray(0, 1024).includes('%PDF')],
    png: ['image/png', has('\x89PNG')], jpg: ['image/jpeg', (b) => b[0] === 0xff && b[1] === 0xd8], jpeg: ['image/jpeg', (b) => b[0] === 0xff && b[1] === 0xd8], gif: ['image/gif', has('GIF8')], webp: ['image/webp', has('WEBP', 8)], mp3: ['audio/mpeg', mp3], wav: ['audio/wav', has('WAVE', 8)], m4a: ['audio/mp4', has('ftyp', 4)], ogg: ['audio/ogg', has('OggS')] };
})();
/** xác định loại file theo đuôi và kiểm tra chữ ký nội dung */
export function detectType(name: string, data: Buffer): { ext: string; mime: string } | null { const ext = name.split('.').pop()?.toLowerCase() ?? ''; const t = TYPES[ext]; return t && t[1](data) ? { ext, mime: t[0] } : null; }
export const ALLOWED = Object.keys(TYPES);

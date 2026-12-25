import { Router, type Request, type Response, type NextFunction } from 'express'; import crypto from 'node:crypto'; import { z } from 'zod'; import { config } from './config.js'; import { one, q, tx } from './db.js'; import { HttpError, bad, parse, logActivity } from './http.js';
const N = 32768, r = 8, p = 1; const scrypt = (pw: string, salt: Buffer) => new Promise<Buffer>((ok, no) => crypto.scrypt(pw.normalize('NFKC'), salt, 64, { N, r, p, maxmem: 128 * N * r * 2 }, (e, k) => (e ? no(e) : ok(k))));
export async function hashPassword(pw: string) { const s = crypto.randomBytes(16); return `scrypt$${s.toString('base64')}$${(await scrypt(pw, s)).toString('base64')}`; }
export async function verifyPassword(pw: string, h: string) { const [, s, k] = h.split('$'); const a = await scrypt(pw, Buffer.from(s, 'base64')), b = Buffer.from(k, 'base64'); return a.length === b.length && crypto.timingSafeEqual(a, b); }
const sha = (s: string) => crypto.createHash('sha256').update(s).digest('hex'); const COOKIE = 'tel_session'; const DAYS = 14;
export const randomPassword = () => { const c = 'abcdefghjkmnpqrstuvwxyz23456789'; return Array.from({ length: 8 }, () => c[crypto.randomInt(c.length)]).join(''); };
export const passwordRule = z.string().min(8, 'Mật khẩu cần ít nhất 8 ký tự.').max(128, 'Mật khẩu quá dài.');
export async function sessionUser(req: Request, _res: Response, next: NextFunction) {
  const m = /(?:^|;\s*)tel_session=([\w-]+)/.exec(req.headers.cookie ?? ''); if (m) { const u = await one(`SELECT u.id,u.role,u.username,u.full_name,u.must_change_password,s.token_hash FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=$1 AND s.expires_at>now() AND u.active`, [sha(m[1])]); if (u) req.user = u; } next();
}
/** chặn yêu cầu ghi dữ liệu gửi từ website khác */
export function sameOrigin(req: Request, _res: Response, next: NextFunction) { if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) { const o = req.headers.origin; const site = req.headers['sec-fetch-site']; if ((o && new URL(o === 'null' ? 'http://null' : o).host !== req.headers.host) || (site && site !== 'same-origin') || req.headers['x-tel'] !== '1') throw new HttpError(403, 'Yêu cầu bị từ chối vì không xuất phát từ website này.', 'ORIGIN'); } next(); }
async function open(res: Response, userId: string) { const t = crypto.randomBytes(32).toString('base64url'); await q(`INSERT INTO sessions(token_hash,user_id,expires_at) VALUES ($1,$2,now()+interval '${DAYS} days')`, [sha(t), userId]); res.cookie(COOKIE, t, { httpOnly: true, sameSite: 'lax', secure: config.secureCookie, maxAge: DAYS * 864e5, path: '/' }); }
const fails = new Map<string, { n: number; until: number }>(); const limit = (k: string, max: number) => { const f = fails.get(k); if (f && f.until > Date.now() && f.n >= max) throw new HttpError(429, 'Đăng nhập sai quá nhiều lần. Hãy đợi 10 phút rồi thử lại, hoặc nhờ giáo viên đặt lại mật khẩu.', 'LIMIT'); }; const fail = (k: string) => { const f = fails.get(k); if (!f || f.until < Date.now()) fails.set(k, { n: 1, until: Date.now() + 6e5 }); else f.n++; };
setInterval(() => { for (const [k, v] of fails) if (v.until < Date.now()) fails.delete(k); }, 6e4).unref();
let dummy: Promise<string> | undefined;
export const setup = { key: '' };
export const hasTeacher = async () => !!(await one(`SELECT 1 AS x FROM teachers LIMIT 1`));
export const newRecovery = () => crypto.randomBytes(10).toString('hex').toUpperCase().match(/.{4}/g)!.join('-');
const pub = (u: any) => u && { id: u.id, role: u.role, username: u.username, fullName: u.fullName, mustChangePassword: u.mustChangePassword };
export const authRouter = Router();
authRouter.get('/me', async (req, res) => { res.json({ user: pub(req.user) ?? null, needSetup: !req.user && !(await hasTeacher()) }); });
authRouter.post('/setup', async (req, res) => {
  const b = parse(z.object({ setupKey: z.string(), username: z.string().trim().regex(/^[\w.@-]{3,60}$/, 'Tên đăng nhập gồm 3–60 ký tự: chữ không dấu, số, dấu chấm, gạch.'), fullName: z.string().trim().min(2, 'Hãy nhập họ tên.').max(100), school: z.string().trim().max(150).default(''), password: passwordRule }), req.body);
  limit('setup' + req.ip, 10); if (await hasTeacher()) throw new HttpError(409, 'Website đã có tài khoản giáo viên. Hãy đăng nhập.'); if (!setup.key || sha(b.setupKey.trim()) !== sha(setup.key)) { fail('setup' + req.ip); throw new HttpError(403, 'Mã thiết lập không đúng. Mã này nằm trong cấu hình SETUP_KEY hoặc trong cửa sổ khởi động máy chủ.'); }
  const code = newRecovery(); const ph = await hashPassword(b.password), rh = await hashPassword(code);
  const u = await tx(async (c) => { await c.query('SELECT pg_advisory_xact_lock(727002)'); if ((await c.query('SELECT 1 FROM teachers')).rowCount) throw new HttpError(409, 'Website đã có tài khoản giáo viên.'); const x = await one(`INSERT INTO users(role,username,full_name,password_hash) VALUES ('teacher',$1,$2,$3) RETURNING id,role,username,full_name,must_change_password`, [b.username, b.fullName, ph], c); await c.query('INSERT INTO teachers(user_id,school,recovery_hash) VALUES ($1,$2,$3)', [x.id, b.school, rh]); return x; });
  await open(res, u.id); res.json({ user: pub(u), recoveryCode: code });
});
authRouter.post('/login', async (req, res) => {
  const b = parse(z.object({ username: z.string().trim().min(1, 'Hãy nhập mã học sinh hoặc tên đăng nhập.').max(100), password: z.string().min(1, 'Hãy nhập mật khẩu.').max(200) }), req.body); const k = `${req.ip}|${b.username.toLowerCase()}`; limit(k, 8); limit('ip' + req.ip, 100);
  const u = await one(`SELECT id,role,username,full_name,must_change_password,password_hash,active FROM users WHERE lower(username)=lower($1)`, [b.username]); const ok = await verifyPassword(b.password, u?.passwordHash ?? (await (dummy ??= hashPassword('x'))));
  if (!u || !ok) { fail(k); fail('ip' + req.ip); throw new HttpError(401, 'Mã đăng nhập hoặc mật khẩu chưa đúng.', 'BAD_LOGIN'); } if (!u.active) throw new HttpError(403, 'Tài khoản này đã bị khoá. Hãy liên hệ giáo viên.');
  fails.delete(k); await q('DELETE FROM sessions WHERE expires_at<now()'); await q('UPDATE users SET last_login_at=now() WHERE id=$1', [u.id]); await open(res, u.id); if (u.role === 'student') await logActivity(u.id, 'login', 'đã đăng nhập'); res.json({ user: pub(u) });
});
authRouter.post('/logout', async (req, res) => { if (req.user) await q('DELETE FROM sessions WHERE token_hash=$1', [req.user.tokenHash]); res.clearCookie(COOKIE, { path: '/' }); res.json({ ok: true }); });
authRouter.post('/password', async (req, res) => {
  if (!req.user) throw new HttpError(401, 'Hãy đăng nhập lại.', 'LOGIN'); const b = parse(z.object({ current: z.string().max(200), next: passwordRule }), req.body); limit('pw' + req.user.id, 10); const u = await one('SELECT password_hash FROM users WHERE id=$1', [req.user.id]);
  if (!(await verifyPassword(b.current, u.passwordHash))) { fail('pw' + req.user.id); throw bad('Mật khẩu hiện tại chưa đúng.'); } if (b.current === b.next) throw bad('Mật khẩu mới phải khác mật khẩu hiện tại.'); if (b.next.toLowerCase() === req.user.username.toLowerCase()) throw bad('Mật khẩu không được trùng với mã đăng nhập.');
  await q('UPDATE users SET password_hash=$2,must_change_password=false,updated_at=now() WHERE id=$1', [req.user.id, await hashPassword(b.next)]); await q('DELETE FROM sessions WHERE user_id=$1 AND token_hash<>$2', [req.user.id, req.user.tokenHash]); res.json({ ok: true });
});
/** giáo viên quên mật khẩu: dùng mã khôi phục được cấp lúc tạo tài khoản */
authRouter.post('/recover', async (req, res) => {
  const b = parse(z.object({ username: z.string().trim().max(100), code: z.string().trim().max(60), password: passwordRule }), req.body); limit('rc' + req.ip, 8);
  const u = await one(`SELECT u.id,u.role,u.username,u.full_name,u.must_change_password,t.recovery_hash FROM users u JOIN teachers t ON t.user_id=u.id WHERE lower(u.username)=lower($1)`, [b.username]); const ok = await verifyPassword(b.code.toUpperCase(), u?.recoveryHash ?? (await (dummy ??= hashPassword('x')))); if (!u || !ok) { fail('rc' + req.ip); throw bad('Tên đăng nhập hoặc mã khôi phục chưa đúng.'); }
  const code = newRecovery(); await q('UPDATE users SET password_hash=$2,must_change_password=false WHERE id=$1', [u.id, await hashPassword(b.password)]); await q('UPDATE teachers SET recovery_hash=$2 WHERE user_id=$1', [u.id, await hashPassword(code)]); await q('DELETE FROM sessions WHERE user_id=$1', [u.id]); await open(res, u.id); res.json({ user: pub(u), recoveryCode: code });
});

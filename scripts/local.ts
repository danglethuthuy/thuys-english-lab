/** npm run local: chạy toàn bộ website trên máy cá nhân, dữ liệu nằm trong thư mục data/ */
import fs from 'node:fs'; import { startPostgres } from './embedded.js';
if (!fs.existsSync('dist/web/index.html')) { console.error('Chưa có bản dựng giao diện. Hãy chạy "npm run build" trước.'); process.exit(1); }
process.env.COOKIE_SECURE ??= 'false';
if (!process.env.DATABASE_URL) { console.log('Đang khởi động database trên máy này…'); const pg = await startPostgres('data/postgres'); process.env.DATABASE_URL = pg.url; process.once('exit', () => { void pg.stop(); }); }
await import('../server/src/index.js');

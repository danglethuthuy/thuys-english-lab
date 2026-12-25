import { config } from './config.js'; import { connect, migrate, pool } from './db.js'; import { createApp } from './app.js'; import { hasTeacher, newRecovery, setup } from './auth.js'; import { sweepIfNeeded } from './grading.js'; import { dailyBackup } from './backup.js';
connect(); await migrate();
if (!(await hasTeacher())) { setup.key = config.setupKey || newRecovery(); console.log(`\nWebsite chưa có tài khoản giáo viên. Mở trang web và nhập MÃ THIẾT LẬP: ${config.setupKey ? '(giá trị SETUP_KEY bạn đã đặt)' : setup.key}\n`); }
const server = createApp().listen(config.port, () => console.log(`THUY'S ENGLISH LAB đang chạy tại http://localhost:${config.port}`));
const guard = (f: () => Promise<unknown>) => () => { f().catch((e) => console.error('Tác vụ nền lỗi:', e.message)); }; const t = [setInterval(guard(sweepIfNeeded), 15000)]; if (config.autoBackup) { setTimeout(guard(dailyBackup), 5000); t.push(setInterval(guard(dailyBackup), 36e5)); }
for (const s of ['SIGINT', 'SIGTERM'] as const) process.on(s, () => { t.forEach(clearInterval); server.close(async () => { await pool.end(); process.exit(0); }); setTimeout(() => process.exit(0), 5000).unref(); });

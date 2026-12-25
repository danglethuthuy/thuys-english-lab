import path from 'node:path'; import fs from 'node:fs';
try { if (fs.existsSync('.env')) process.loadEnvFile('.env'); } catch { /* bỏ qua .env lỗi */ }
const e = process.env;
export const config = {
  port: Number(e.PORT ?? 3000),
  production: e.NODE_ENV === 'production',
  databaseUrl: e.DATABASE_URL ?? '',
  dataDir: path.resolve(e.DATA_DIR ?? 'data'),
  storage: (e.STORAGE_DRIVER === 'db' ? 'db' : 'local') as 'db' | 'local',
  maxUploadMb: Number(e.MAX_UPLOAD_MB ?? 40),
  /** mã cần nhập khi tạo tài khoản giáo viên lần đầu */
  setupKey: e.SETUP_KEY ?? '',
  trustProxy: Number(e.TRUST_PROXY ?? 0),
  /** cookie chỉ gửi qua HTTPS; tắt khi chạy thử trên máy cá nhân */
  secureCookie: e.COOKIE_SECURE ? e.COOKIE_SECURE === 'true' : e.NODE_ENV === 'production',
  autoBackup: e.AUTO_BACKUP !== 'off' && e.STORAGE_DRIVER !== 'db',
  backupKeep: Number(e.BACKUP_KEEP ?? 14),
  timezone: e.APP_TIMEZONE ?? 'Asia/Ho_Chi_Minh',
};

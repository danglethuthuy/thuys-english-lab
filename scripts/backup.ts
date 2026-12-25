import { connect, pool } from '../server/src/db.js'; import { writeBackupFile } from '../server/src/backup.js';
connect(); console.log('Đã lưu bản sao lưu:', await writeBackupFile(process.argv[2])); await pool.end();

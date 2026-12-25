import { connect, migrate, pool } from './db.js';
connect(); await migrate(); await pool.end(); console.log('Database đã sẵn sàng.');

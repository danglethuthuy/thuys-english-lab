import { build } from 'esbuild'; import fs from 'node:fs';
await build({ entryPoints: { index: 'server/src/index.ts', migrate: 'server/src/migrate-cli.ts', backup: 'scripts/backup.ts', restore: 'scripts/restore.ts', 'reset-teacher': 'scripts/reset-teacher.ts' }, outdir: 'dist/server', bundle: true, splitting: true, platform: 'node', format: 'esm', target: 'node20', packages: 'external', chunkNames: 'chunk-[hash]' });
fs.cpSync('server/migrations', 'dist/server/migrations', { recursive: true }); console.log('Đã dựng máy chủ vào dist/server');

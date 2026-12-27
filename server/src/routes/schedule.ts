import { Router } from 'express'; import { z } from 'zod'; import { q, one, tx } from '../db.js'; import { need, parse } from '../http.js';
export const schedule = Router();

const genRows = (start: number, end: number, step: number): [number, number][] => { const r: [number, number][] = []; for (let t = start; t + step <= end && r.length < 50; t += step) r.push([t, t + step]); return r; };

const getConfig = async () => {
  const c = await one<{ rows: [number, number][]; startMin: number; endMin: number; intervalMin: number }>('SELECT rows, start_min, end_min, interval_min FROM schedule_config WHERE id=1');
  const cfg = c ?? { rows: [], startMin: 420, endMin: 720, intervalMin: 30 };
  let rows = Array.isArray(cfg.rows) ? cfg.rows : [];
  if (!rows.length) rows = genRows(cfg.startMin, cfg.endMin, cfg.intervalMin);
  return { rows, start: cfg.startMin, end: cfg.endMin, interval: cfg.intervalMin };
};

// Cấu hình khung giờ (dùng chung cho mọi tuần, mọi học sinh)
schedule.get('/schedule', need(), async (_req, res) => res.json(await getConfig()));

// Nội dung một tuần cụ thể (week = ngày Chủ Nhật, yyyy-mm-dd)
const weekQ = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Tuần không hợp lệ.');
schedule.get('/schedule/week', need(), async (req, res) => {
  const week = parse(weekQ, req.query.week);
  res.json({ week, cells: await q(`SELECT day, slot_start AS "slotStart", content FROM schedule_cells WHERE week=$1 ORDER BY day, slot_start`, [week]) });
});

const Config = z.object({
  rows: z.array(z.tuple([z.number().int().min(0).max(1440), z.number().int().min(0).max(1440)]).refine(([s, e]) => e > s, 'Giờ kết thúc phải sau giờ bắt đầu.')).max(50),
  start: z.number().int().min(0).max(1440), end: z.number().int().min(0).max(1440), interval: z.number().int().min(5).max(240),
});
schedule.put('/schedule/config', need('teacher'), async (req, res) => {
  const b = parse(Config, req.body);
  await q('UPDATE schedule_config SET rows=$1, start_min=$2, end_min=$3, interval_min=$4, updated_at=now() WHERE id=1', [JSON.stringify(b.rows), b.start, b.end, b.interval]);
  res.json(await getConfig());
});

const Week = z.object({
  week: weekQ,
  cells: z.array(z.object({ day: z.number().int().min(0).max(6), slotStart: z.number().int().min(0).max(1440), content: z.string().trim().max(600).default('') })).max(7 * 50),
});
schedule.put('/schedule/week', need('teacher'), async (req, res) => {
  const b = parse(Week, req.body);
  await tx(async (c) => { await c.query('DELETE FROM schedule_cells WHERE week=$1', [b.week]); for (const x of b.cells) { if (!x.content.trim()) continue; await c.query('INSERT INTO schedule_cells(week,day,slot_start,content) VALUES ($1,$2,$3,$4) ON CONFLICT (week,day,slot_start) DO UPDATE SET content=$4, updated_at=now()', [b.week, x.day, x.slotStart, x.content]); } });
  res.json({ week: b.week, cells: await q(`SELECT day, slot_start AS "slotStart", content FROM schedule_cells WHERE week=$1 ORDER BY day, slot_start`, [b.week]) });
});

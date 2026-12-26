import { Router } from 'express'; import { z } from 'zod'; import { q, tx } from '../db.js'; import { need, parse } from '../http.js';
export const schedule = Router();
const list = () => q(`SELECT id::text, day, time, content FROM schedule_rows ORDER BY position, id`);
schedule.get('/schedule', need(), async (_req, res) => res.json(await list()));
const Body = z.object({ rows: z.array(z.object({ day: z.string().trim().max(80).default(''), time: z.string().trim().max(80).default(''), content: z.string().trim().max(600).default('') })).max(300) });
schedule.put('/schedule', need('teacher'), async (req, res) => {
  const b = parse(Body, req.body);
  await tx(async (c) => { await c.query('DELETE FROM schedule_rows'); let i = 0; for (const r of b.rows) { if (!r.day && !r.time && !r.content) continue; await c.query('INSERT INTO schedule_rows(position,day,time,content) VALUES ($1,$2,$3,$4)', [i++, r.day, r.time, r.content]); } });
  res.json(await list());
});

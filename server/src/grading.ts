import { q, one, pool, type Db } from './db.js'; import { notify } from './http.js';
const CHOICE = new Set(['multiple_choice', 'true_false', 'matching', 'error_identification']);
/** chuẩn hoá câu trả lời tự luận ngắn: bỏ khác biệt về hoa/thường, khoảng trắng, kiểu dấu nháy, dấu câu cuối */
export const normAnswer = (s: string) => s.normalize('NFKC').toLowerCase().replace(/[‘’`´]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/\s+/g, ' ').replace(/\s+([,.;:!?])/g, '$1').trim().replace(/[\s.!?;,]+$/, '');
export interface GQ { id: string; type: string; points: number; acceptedAnswers: string[]; correct: string[] }
/** null = cần giáo viên chấm */
export function gradeOne(x: GQ, a: { optionIds: string[]; textAnswer: string } | undefined): boolean | null {
  if (CHOICE.has(x.type)) { const s = new Set(a?.optionIds ?? []); return x.correct.length > 0 && s.size === x.correct.length && x.correct.every((c) => s.has(c)); }
  const t = normAnswer(a?.textAnswer ?? ''); if (!t) return false; if (x.type !== 'essay' && x.acceptedAnswers.some((v) => normAnswer(v) === t)) return true; return x.type === 'fill_blank' || x.type === 'word_order' || x.type === 'picture_word' ? false : null;
}
export const examKey = (examId: string, db: Db) => q<GQ>(`SELECT q.id,q.type,q.points,q.accepted_answers,COALESCE((SELECT array_agg(o.id) FROM answer_options o WHERE o.question_id=q.id AND o.is_correct),'{}') AS correct FROM questions q WHERE q.exam_id=$1`, [examId], db);
/** chấm (hoặc chấm lại) một bài; điểm giáo viên đã chấm tay được giữ nguyên */
export async function gradeSubmission(sid: string, db: Db, key?: GQ[]) {
  const s = await one('SELECT s.id,a.exam_id,e.max_score FROM submissions s JOIN assignments a ON a.id=s.assignment_id JOIN exams e ON e.id=a.exam_id WHERE s.id=$1', [sid], db); key ??= await examKey(s.examId, db); const ans = new Map((await q('SELECT * FROM student_answers WHERE submission_id=$1', [sid], db)).map((a) => [a.questionId, a]));
  let earned = 0, total = 0, correct = 0, pending = 0;
  for (const x of key) { total += x.points; const a: any = ans.get(x.id); if (a?.manual) { earned += a.points ?? 0; if (a.isCorrect) correct++; continue; } const r = gradeOne(x, a); if (r === null) pending++; if (r) { earned += x.points; correct++; }
    await db.query(`INSERT INTO student_answers(submission_id,question_id,is_correct,points) VALUES ($1,$2,$3,$4) ON CONFLICT (submission_id,question_id) DO UPDATE SET is_correct=$3,points=$4`, [sid, x.id, r, r === null ? null : r ? x.points : 0]); }
  const score = total ? Math.round((earned / total) * s.maxScore * 100) / 100 : 0;
  await db.query(`INSERT INTO grades(submission_id,score,max_score,earned_points,total_points,correct_count,question_count,pending_count) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT (submission_id) DO UPDATE SET score=$2,max_score=$3,earned_points=$4,total_points=$5,correct_count=$6,question_count=$7,pending_count=$8,graded_at=now()`, [sid, score, s.maxScore, earned, total, correct, key.length, pending]);
  await db.query(`UPDATE submissions SET status=$2 WHERE id=$1 AND status<>'in_progress'`, [sid, pending ? 'submitted' : 'graded']); return { score, pending };
}
export async function regradeExam(examId: string, db: Db) { const key = await examKey(examId, db); for (const s of await q(`SELECT s.id FROM submissions s JOIN assignments a ON a.id=s.assignment_id WHERE a.exam_id=$1 AND s.status<>'in_progress'`, [examId], db)) await gradeSubmission(s.id, db, key); }
/** chốt bài: gọi trong giao dịch đã khoá hàng submissions. Gọi nhiều lần vẫn an toàn. */
export async function finalize(sid: string, auto: boolean, db: Db) {
  const r = await one(`UPDATE submissions s SET status='submitted',submitted_at=CASE WHEN $2 AND deadline_at IS NOT NULL THEN LEAST(now(),deadline_at) ELSE now() END,auto_submitted=$2 FROM assignments a WHERE a.id=s.assignment_id AND s.id=$1 AND s.status='in_progress' RETURNING s.id,s.student_id,s.submitted_at,a.due_at,a.title,a.teacher_id,a.id AS assignment_id`, [sid, auto], db); if (!r) return false;
  if (r.dueAt && r.submittedAt > r.dueAt) await db.query('UPDATE submissions SET is_late=true WHERE id=$1', [sid]); const g = await gradeSubmission(sid, db); const u = await one('SELECT full_name FROM users WHERE id=$1', [r.studentId], db);
  await db.query('INSERT INTO activity_log(user_id,type,detail,link) VALUES ($1,$2,$3,$4)', [r.studentId, 'submit', `đã nộp bài “${r.title}”${auto ? ' (tự động khi hết giờ)' : ''}`, `/submissions/${sid}`]); if (g.pending) await notify([r.teacherId], { title: 'Có bài cần chấm', body: `${u.fullName} đã nộp “${r.title}”, có ${g.pending} câu tự luận cần chấm.`, link: `/submissions/${sid}` }, db); return true;
}
/** thời điểm gần nhất cần kiểm tra bài hết giờ; giúp database được nghỉ khi không ai làm bài */
export const watch = { next: 0 }; export const watchDeadline = (d: Date | null) => { if (d) watch.next = Math.min(watch.next, +d); };
export async function sweepIfNeeded() { if (Date.now() < watch.next + 20000) return; watch.next = Infinity; try { await sweepExpired(); const r = await one(`SELECT min(deadline_at) AS d FROM submissions WHERE status='in_progress'`); watchDeadline(r?.d ?? null); } catch (e) { watch.next = 0; throw e; } }
/** tự nộp các bài đã hết giờ, kể cả khi học sinh đã tắt máy */
export async function sweepExpired(grace = 20) {
  const list = await q(`SELECT id FROM submissions WHERE status='in_progress' AND deadline_at < now()-make_interval(secs=>$1) LIMIT 200`, [grace]);
  for (const { id } of list) { const c = await pool.connect(); try { await c.query('BEGIN'); await c.query('SELECT 1 FROM submissions WHERE id=$1 FOR UPDATE', [id]); await finalize(id, true, c); await c.query('COMMIT'); } catch (e) { await c.query('ROLLBACK'); console.error('Tự nộp bài lỗi', id, e); } finally { c.release(); } } return list.length;
}

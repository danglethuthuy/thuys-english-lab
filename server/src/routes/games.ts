import { Router } from 'express'; import { z } from 'zod'; import { q, one, tx } from '../db.js'; import { need, parse, upload, bad } from '../http.js'; import { canSee, inMyGrades } from '../access.js'; import { importDocx } from '../exam-import/parser.js'; import { DocxError } from '../exam-import/docx.js'; import { buildImported } from './exams.js';
export const games = Router(); const S = need('student'); const GRADES = [9, 10, 11, 12];
const seen = canSee('s', 'vocab_set_classes', 'set_id', '$1');
/** câu hỏi ngữ pháp đủ điều kiện làm trò chơi: trắc nghiệm một đáp án, không thuộc đoạn đọc, từ đề đã bật "trò chơi" */
const MCOK = `q.type='multiple_choice' AND q.passage_id IS NULL AND (SELECT count(*) FROM answer_options o WHERE o.question_id=q.id AND o.is_correct)=1`;
const GWHERE = `e.is_game AND e.status='ready' AND e.archived_at IS NULL AND coalesce(e.game_kind,'')<>'synant' AND ${MCOK}`;
/** câu đồng nghĩa/trái nghĩa: trắc nghiệm một đáp án, từ đề đã đánh dấu game_kind='synant' */
const SYNW = `e.is_game AND e.status='ready' AND e.archived_at IS NULL AND coalesce(e.game_kind,'')='synant' AND ${MCOK}`;
/** câu sắp xếp đủ điều kiện làm trò chơi: dạng word_order, có ít nhất một câu đúng, từ đề đã bật "trò chơi" */
const SWHERE = `e.is_game AND e.status='ready' AND e.archived_at IS NULL AND q.type='word_order' AND coalesce(array_length(q.accepted_answers,1),0)>=1`;
games.get('/my/games', S, async (req, res) => {
  const me = req.user!.id;
  const v = await q<{ grade: number; n: number }>(`SELECT s.grade AS grade, count(v.id)::int AS n FROM vocabulary v JOIN vocab_sets s ON s.id=v.set_id WHERE s.grade IS NOT NULL AND ${seen} AND ${inMyGrades('s', '$1')} GROUP BY s.grade`, [me]);
  const g = await q<{ grade: number; n: number }>(`SELECT e.grade AS grade, count(q.id)::int AS n FROM questions q JOIN exams e ON e.id=q.exam_id WHERE e.grade IS NOT NULL AND ${GWHERE} AND ${inMyGrades('e', '$1')} GROUP BY e.grade`, [me]);
  const sq = await q<{ grade: number; n: number }>(`SELECT e.grade AS grade, count(q.id)::int AS n FROM questions q JOIN exams e ON e.id=q.exam_id WHERE e.grade IS NOT NULL AND ${SWHERE} AND ${inMyGrades('e', '$1')} GROUP BY e.grade`, [me]);
  const sa = await q<{ grade: number; n: number }>(`SELECT e.grade AS grade, count(q.id)::int AS n FROM questions q JOIN exams e ON e.id=q.exam_id WHERE e.grade IS NOT NULL AND ${SYNW} AND ${inMyGrades('e', '$1')} GROUP BY e.grade`, [me]);
  const vm = new Map(v.map((x) => [x.grade, x.n])), gm = new Map(g.map((x) => [x.grade, x.n])), sm = new Map(sq.map((x) => [x.grade, x.n])), am = new Map(sa.map((x) => [x.grade, x.n]));
  res.json(GRADES.map((grade) => ({ grade, vocab: vm.get(grade) ?? 0, grammar: gm.get(grade) ?? 0, sentence: sm.get(grade) ?? 0, synant: am.get(grade) ?? 0 })).filter((x) => x.vocab >= 4 || x.grammar >= 1 || x.sentence >= 1 || x.synant >= 1));
});
const grade = z.coerce.number().int().min(0).max(12);
games.get('/my/games/sentence', S, async (req, res) => { const gr = parse(grade, req.query.grade); res.json({ questions: await q(`SELECT q.id, q.accepted_answers[1] AS sentence, q.stem, q.explanation FROM questions q JOIN exams e ON e.id=q.exam_id WHERE e.grade=$1 AND ${SWHERE} AND ${inMyGrades('e', '$2')} ORDER BY random() LIMIT 30`, [gr, req.user!.id]) }); });
const DEF_STEM = 'Sắp xếp các từ thành câu đúng.';
const sentenceBody = z.object({ grade: z.coerce.number().int().min(0).max(12).nullable().default(null), title: z.string().trim().max(200).default(''), items: z.array(z.object({ prompt: z.string().trim().max(300).default(''), answer: z.string().trim().min(1).max(300) })).min(1, 'Hãy nhập ít nhất một câu.').max(60) });
games.post('/games/sentence', need('teacher'), async (req, res) => {
  const b = parse(sentenceBody, req.body);
  const eid = await tx(async (c) => { const e = await one(`INSERT INTO exams(teacher_id,title,grade,is_game,status,max_score) VALUES ($1,$2,$3,true,'ready',$4) RETURNING id`, [req.user!.id, (b.title || 'Trò chơi sắp xếp câu').slice(0, 200), b.grade, b.items.length], c); for (const [i, s] of b.items.entries()) await c.query(`INSERT INTO questions(exam_id,position,label,type,stem,accepted_answers,confirmed) VALUES ($1,$2,$3,'word_order',$4,$5,true)`, [e.id, i, String(i + 1), s.prompt ? `Dịch sang tiếng Anh: ${s.prompt}` : DEF_STEM, [s.answer]]); return e.id; });
  res.json({ id: eid });
});
games.get('/my/games/vocab', S, async (req, res) => { const gr = parse(grade, req.query.grade); res.json({ words: await q(`SELECT v.word, v.meaning, v.image_file_id FROM vocabulary v JOIN vocab_sets s ON s.id=v.set_id WHERE s.grade=$2 AND ${seen} AND ${inMyGrades('s', '$1')} AND v.word<>'' AND v.meaning<>'' ORDER BY random() LIMIT 90`, [req.user!.id, gr]) }); });
games.get('/my/games/grammar', S, async (req, res) => { const gr = parse(grade, req.query.grade); res.json({ questions: await q(`SELECT q.id, q.stem, q.explanation, (SELECT json_agg(json_build_object('content',o.content,'correct',o.is_correct) ORDER BY o.position) FROM answer_options o WHERE o.question_id=q.id) AS options FROM questions q JOIN exams e ON e.id=q.exam_id WHERE e.grade=$1 AND ${GWHERE} AND ${inMyGrades('e', '$2')} ORDER BY random() LIMIT 40`, [gr, req.user!.id]) }); });
// Trò Đồng nghĩa / Trái nghĩa: giữ đúng thứ tự cô nhập (đồng nghĩa trước, trái nghĩa sau)
games.get('/my/games/synant', S, async (req, res) => { const gr = parse(grade, req.query.grade); res.json({ questions: await q(`SELECT q.id, q.stem, q.explanation, (SELECT json_agg(json_build_object('content',o.content,'correct',o.is_correct) ORDER BY o.position) FROM answer_options o WHERE o.question_id=q.id) AS options FROM questions q JOIN exams e ON e.id=q.exam_id WHERE e.grade=$1 AND ${SYNW} AND ${inMyGrades('e', '$2')} ORDER BY e.created_at, q.position LIMIT 60`, [gr, req.user!.id]) }); });
// Tạo trò Đồng nghĩa / Trái nghĩa từ file Word (đáp án đúng được tô đậm/gạch chân/tô màu trong tài liệu)
games.post('/games/synant', need('teacher'), upload('file'), async (req, res) => {
  if (!req.file) throw bad('Hãy chọn file Word (.docx).');
  const m = parse(z.object({ grade: z.coerce.number().int().min(0).max(12).nullable().default(null), title: z.string().trim().max(200).default('') }), req.body);
  let r; try { r = await importDocx(req.file.buffer); } catch (e) { if (e instanceof DocxError) throw bad(e.message, 'BAD_DOCX'); throw e; }
  const mc = (r.questions as any[]).filter((x) => x.type === 'multiple_choice' && (x.options as any[]).some((o) => o.correct));
  if (!mc.length) throw bad('Không nhận ra câu trắc nghiệm nào có đáp án. Hãy đánh số câu và tô đậm (hoặc gạch chân, tô màu) đáp án đúng.', 'NO_QUESTIONS');
  const eid = await tx(async (c) => { const id2 = await buildImported(c, req.user!.id, { ...r, questions: mc }, (m.title || r.title || 'Đồng nghĩa / Trái nghĩa').slice(0, 200), null, 'đã tạo trò Đồng nghĩa / Trái nghĩa'); await c.query(`UPDATE exams SET grade=$1, is_game=true, status='ready', game_kind='synant' WHERE id=$2`, [m.grade, id2]); return id2; });
  res.json({ id: eid });
});

// ----- Giáo viên xem thử trò chơi (đúng như học sinh thấy) -----
const Tr = need('teacher');
games.get('/preview/games', Tr, async (req, res) => {
  const me = req.user!.id;
  const v = await q<{ grade: number; n: number }>(`SELECT s.grade AS grade, count(v.id)::int AS n FROM vocabulary v JOIN vocab_sets s ON s.id=v.set_id WHERE s.grade IS NOT NULL AND s.archived_at IS NULL AND v.word<>'' AND v.meaning<>'' GROUP BY s.grade`);
  const g = await q<{ grade: number; n: number }>(`SELECT e.grade AS grade, count(q.id)::int AS n FROM questions q JOIN exams e ON e.id=q.exam_id WHERE e.grade IS NOT NULL AND e.teacher_id=$1 AND ${GWHERE} GROUP BY e.grade`, [me]);
  const sq = await q<{ grade: number; n: number }>(`SELECT e.grade AS grade, count(q.id)::int AS n FROM questions q JOIN exams e ON e.id=q.exam_id WHERE e.grade IS NOT NULL AND e.teacher_id=$1 AND ${SWHERE} GROUP BY e.grade`, [me]);
  const sa = await q<{ grade: number; n: number }>(`SELECT e.grade AS grade, count(q.id)::int AS n FROM questions q JOIN exams e ON e.id=q.exam_id WHERE e.grade IS NOT NULL AND e.teacher_id=$1 AND ${SYNW} GROUP BY e.grade`, [me]);
  const vm = new Map(v.map((x) => [x.grade, x.n])), gm = new Map(g.map((x) => [x.grade, x.n])), sm = new Map(sq.map((x) => [x.grade, x.n])), am = new Map(sa.map((x) => [x.grade, x.n]));
  res.json(GRADES.map((grade) => ({ grade, vocab: vm.get(grade) ?? 0, grammar: gm.get(grade) ?? 0, sentence: sm.get(grade) ?? 0, synant: am.get(grade) ?? 0 })).filter((x) => x.vocab >= 4 || x.grammar >= 1 || x.sentence >= 1 || x.synant >= 1));
});
games.get('/preview/games/vocab', Tr, async (req, res) => { const gr = parse(grade, req.query.grade); res.json({ words: await q(`SELECT v.word, v.meaning, v.image_file_id FROM vocabulary v JOIN vocab_sets s ON s.id=v.set_id WHERE s.grade=$1 AND s.archived_at IS NULL AND v.word<>'' AND v.meaning<>'' ORDER BY random() LIMIT 90`, [gr]) }); });
games.get('/preview/games/grammar', Tr, async (req, res) => { const gr = parse(grade, req.query.grade); res.json({ questions: await q(`SELECT q.id, q.stem, q.explanation, (SELECT json_agg(json_build_object('content',o.content,'correct',o.is_correct) ORDER BY o.position) FROM answer_options o WHERE o.question_id=q.id) AS options FROM questions q JOIN exams e ON e.id=q.exam_id WHERE e.grade=$1 AND e.teacher_id=$2 AND ${GWHERE} ORDER BY random() LIMIT 40`, [gr, req.user!.id]) }); });
games.get('/preview/games/synant', Tr, async (req, res) => { const gr = parse(grade, req.query.grade); res.json({ questions: await q(`SELECT q.id, q.stem, q.explanation, (SELECT json_agg(json_build_object('content',o.content,'correct',o.is_correct) ORDER BY o.position) FROM answer_options o WHERE o.question_id=q.id) AS options FROM questions q JOIN exams e ON e.id=q.exam_id WHERE e.grade=$1 AND e.teacher_id=$2 AND ${SYNW} ORDER BY e.created_at, q.position LIMIT 60`, [gr, req.user!.id]) }); });
games.get('/preview/games/sentence', Tr, async (req, res) => { const gr = parse(grade, req.query.grade); res.json({ questions: await q(`SELECT q.id, q.accepted_answers[1] AS sentence, q.stem, q.explanation FROM questions q JOIN exams e ON e.id=q.exam_id WHERE e.grade=$1 AND e.teacher_id=$2 AND ${SWHERE} ORDER BY random() LIMIT 30`, [gr, req.user!.id]) }); });

import { Router } from 'express'; import { z } from 'zod'; import { q } from '../db.js'; import { need, parse } from '../http.js'; import { canSee, inMyGrades } from '../access.js';
export const games = Router(); const S = need('student'); const GRADES = [9, 10, 11, 12];
const seen = canSee('s', 'vocab_set_classes', 'set_id', '$1');
/** câu hỏi ngữ pháp đủ điều kiện làm trò chơi: trắc nghiệm một đáp án, không thuộc đoạn đọc, từ đề đã bật "trò chơi" */
const GWHERE = `e.is_game AND e.status='ready' AND e.archived_at IS NULL AND q.type='multiple_choice' AND q.passage_id IS NULL AND (SELECT count(*) FROM answer_options o WHERE o.question_id=q.id AND o.is_correct)=1`;
games.get('/my/games', S, async (req, res) => {
  const me = req.user!.id;
  const v = await q<{ grade: number; n: number }>(`SELECT s.grade AS grade, count(v.id)::int AS n FROM vocabulary v JOIN vocab_sets s ON s.id=v.set_id WHERE s.grade IS NOT NULL AND ${seen} AND ${inMyGrades('s', '$1')} GROUP BY s.grade`, [me]);
  const g = await q<{ grade: number; n: number }>(`SELECT e.grade AS grade, count(q.id)::int AS n FROM questions q JOIN exams e ON e.id=q.exam_id WHERE e.grade IS NOT NULL AND ${GWHERE} AND ${inMyGrades('e', '$1')} GROUP BY e.grade`, [me]);
  const vm = new Map(v.map((x) => [x.grade, x.n])), gm = new Map(g.map((x) => [x.grade, x.n]));
  res.json(GRADES.map((grade) => ({ grade, vocab: vm.get(grade) ?? 0, grammar: gm.get(grade) ?? 0 })).filter((x) => x.vocab >= 4 || x.grammar >= 1));
});
const grade = z.coerce.number().int().min(0).max(12);
games.get('/my/games/vocab', S, async (req, res) => { const gr = parse(grade, req.query.grade); res.json({ words: await q(`SELECT v.word, v.meaning, v.image_file_id FROM vocabulary v JOIN vocab_sets s ON s.id=v.set_id WHERE s.grade=$2 AND ${seen} AND ${inMyGrades('s', '$1')} AND v.word<>'' AND v.meaning<>'' ORDER BY random() LIMIT 90`, [req.user!.id, gr]) }); });
games.get('/my/games/grammar', S, async (req, res) => { const gr = parse(grade, req.query.grade); res.json({ questions: await q(`SELECT q.id, q.stem, q.explanation, (SELECT json_agg(json_build_object('content',o.content,'correct',o.is_correct) ORDER BY o.position) FROM answer_options o WHERE o.question_id=q.id) AS options FROM questions q JOIN exams e ON e.id=q.exam_id WHERE e.grade=$1 AND ${GWHERE} AND ${inMyGrades('e', '$2')} ORDER BY random() LIMIT 40`, [gr, req.user!.id]) }); });

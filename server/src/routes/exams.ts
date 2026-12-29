import { Router } from 'express'; import { z } from 'zod'; import { q, one, tx, type Db, pool } from '../db.js'; import { need, parse, id, notFound, bad, uuid, upload, HttpError, clean, plainText, logActivity } from '../http.js'; import { saveFile, detectType, dropFile } from '../storage.js'; import { importDocx, parseBlocks } from '../exam-import/parser.js'; import { DocxError, readDocx, blocksHtml } from '../exam-import/docx.js';
const SKILL_SET = new Set(['vocabulary', 'grammar', 'reading', 'speaking', 'listening', 'writing', 'review', 'test']); import { regradeExam } from '../grading.js';
export const exams = Router(); exams.use('/exams', need('teacher'));
export const TYPES = ['multiple_choice', 'true_false', 'matching', 'fill_blank', 'error_identification', 'sentence_transformation', 'short_answer', 'essay', 'word_order', 'picture_word'] as const;
const CHOICE = new Set(['multiple_choice', 'true_false', 'matching', 'error_identification']);
export async function loadExam(eid: string, db: Db = pool, archivedToo = false) {
  const e = await one('SELECT e.*, f.name AS source_name, (SELECT count(*) FROM submissions s JOIN assignments a ON a.id=s.assignment_id WHERE a.exam_id=e.id) AS submission_count FROM exams e LEFT JOIN files f ON f.id=e.source_file_id WHERE e.id=$1' + (archivedToo ? '' : ' AND e.archived_at IS NULL'), [eid], db); if (!e) throw notFound('Không tìm thấy đề này.');
  e.sections = await q('SELECT id,title,instruction FROM exam_sections WHERE exam_id=$1 ORDER BY position', [eid], db); e.passages = await q('SELECT id,title,content FROM reading_passages WHERE exam_id=$1 ORDER BY position', [eid], db);
  e.audios = await q('SELECT a.id,a.title,a.section_id,a.file_id,f.name AS file_name,f.size FROM exam_audios a JOIN files f ON f.id=a.file_id WHERE a.exam_id=$1 ORDER BY a.created_at,a.id', [eid], db);
  e.questions = await q(`SELECT q.*, COALESCE((SELECT json_agg(json_build_object('id',o.id,'label',o.label,'content',o.content,'isCorrect',o.is_correct) ORDER BY o.position) FROM answer_options o WHERE o.question_id=q.id),'[]') AS options FROM questions q WHERE exam_id=$1 ORDER BY position`, [eid], db); return e;
}
/** lý do một câu chưa thể dùng để giao bài */
export function blockers(x: any): string[] { const o: string[] = []; if (CHOICE.has(x.type)) { if (x.options.length < 2) o.push('thiếu phương án'); if (!x.options.some((k: any) => k.isCorrect)) o.push('chưa có đáp án'); } else if ((x.type === 'fill_blank' || x.type === 'word_order' || x.type === 'picture_word') && !x.acceptedAnswers.length) o.push('chưa có đáp án'); if (!x.confirmed) o.push('chưa được xác nhận'); return o; }
exams.get('/exams', async (_r, res) => { res.json(await q(`SELECT e.id,e.title,e.grade,e.unit_no,e.skill,e.section,e.status,e.max_score,e.created_at,e.updated_at,e.source_file_id IS NOT NULL AS from_word,(SELECT count(*) FROM questions WHERE exam_id=e.id) AS question_count,(SELECT count(*) FROM exam_audios WHERE exam_id=e.id) AS audio_count,(SELECT count(*) FROM questions WHERE exam_id=e.id AND NOT confirmed) AS review_count,(SELECT count(*) FROM assignments a WHERE a.exam_id=e.id AND a.archived_at IS NULL) AS assignment_count FROM exams e WHERE e.archived_at IS NULL ORDER BY e.updated_at DESC`)); });
exams.get('/exams/:id', async (req, res) => { res.json(await loadExam(id(req))); });
exams.post('/exams', async (req, res) => { const b = parse(z.object({ title: z.string().trim().min(1, 'Hãy nhập tên đề.').max(200), grade: z.number().int().min(0).max(12).nullable().default(null) }), req.body); res.json(await one('INSERT INTO exams(teacher_id,title,grade) VALUES ($1,$2,$3) RETURNING id', [req.user!.id, b.title, b.grade])); });
export async function buildImported(c: Db, teacherId: string, r: any, title: string, srcId: string | null, how: string) {
  const e = await one('INSERT INTO exams(teacher_id,title,source_file_id,import_report) VALUES ($1,$2,$3,$4) RETURNING id', [teacherId, title, srcId, JSON.stringify(r.report)], c);
  const url = new Map<string, string>(); const all = JSON.stringify([r.passages, r.questions, r.sections]);
  for (const [k, im] of (r.images ?? new Map())) { if (!all.includes('docimg:' + k)) continue; if (!im.displayable) continue; const f = await saveFile('exam_image', im.name, im.mime, im.data, c); await c.query('INSERT INTO exam_images VALUES ($1,$2)', [e.id, f]); url.set(k, '/api/files/' + f); }
  const lost = new Set<string>(); const fix = (h: string, mark?: () => void) => clean(h.replace(/<img src="docimg:([^"]+)" alt="">/g, (_m, k) => { const u = url.get(k); if (u) return `<img src="${u}" alt="">`; lost.add(k); mark?.(); return '<i>[hình không hiển thị được]</i>'; }));
  const sid: string[] = [], pid: string[] = []; for (const [i, s] of r.sections.entries()) sid.push((await one('INSERT INTO exam_sections(exam_id,position,title,instruction) VALUES ($1,$2,$3,$4) RETURNING id', [e.id, i, s.title, fix(s.instruction)], c)).id);
  for (const [i, p] of r.passages.entries()) pid.push((await one('INSERT INTO reading_passages(exam_id,position,title,content) VALUES ($1,$2,$3,$4) RETURNING id', [e.id, i, p.title, fix(p.content)], c)).id);
  for (const [i, x] of r.questions.entries()) {
    const rev = [...x.review]; const mark = () => { if (!rev.some((t: string) => t.includes('định dạng ảnh'))) rev.push('Có hình ở định dạng ảnh cũ (EMF/WMF) không hiển thị được trên web; hãy chèn lại ảnh PNG/JPG.'); }; const stem = fix(x.stem, mark); const opts = x.options.map((o: any) => ({ ...o, content: fix(o.content, mark) }));
    const has = opts.some((o: any) => o.correct) || x.accepted.length > 0; const auto = !rev.length && (has || !(CHOICE.has(x.type) || x.type === 'fill_blank'));
    const y = await one('INSERT INTO questions(exam_id,section_id,passage_id,position,label,type,skill,stem,accepted_answers,explanation,answer_source,review,confirmed) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING id', [e.id, sid[x.section], x.passage === null ? null : pid[x.passage], i, x.number, x.type, x.skill, stem, x.accepted, fix(x.explanation), x.answerSource, JSON.stringify(rev), auto], c);
    for (const [j, o] of opts.entries()) await c.query('INSERT INTO answer_options(question_id,position,label,content,is_correct) VALUES ($1,$2,$3,$4,$5)', [y.id, j, o.label, o.content, o.correct]);
  }
  await logActivity(teacherId, 'import', `${how} “${title}” (${r.questions.length} câu)`, `/exams/${e.id}`, c); return e.id;
}
exams.post('/exams/import', upload('file'), async (req, res) => {
  if (!req.file) throw bad('Hãy chọn file Word (.docx).'); let r; try { r = await importDocx(req.file.buffer); } catch (e) { if (e instanceof DocxError) throw bad(e.message, 'BAD_DOCX'); throw e; }
  if (!r.questions.length) throw bad('Đã đọc được file nhưng không nhận diện được câu hỏi nào. Hãy kiểm tra file có câu hỏi đánh số (1., Question 1, Câu 1…) hoặc tạo đề thủ công.', 'NO_QUESTIONS');
  const eid = await tx(async (c) => { const src = await saveFile('exam_source', req.file!.originalname, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', req.file!.buffer, c); const title = (r.title || req.file!.originalname.replace(/\.docx$/i, '')).slice(0, 200); return buildImported(c, req.user!.id, r, title, src, 'đã nhận diện đề Word'); });
  res.json({ id: eid });
});
exams.post('/exams/import-text', async (req, res) => {
  const b = parse(z.object({ text: z.string().min(1, 'Hãy dán nội dung đề vào.').max(500000), title: z.string().trim().max(200).default('') }), req.body);
  const blocks = b.text.replace(/\r\n?/g, '\n').split('\n').map((line) => ({ kind: 'p' as const, runs: [{ t: line }] }));
  const r: any = parseBlocks(blocks as any);
  if (!r.questions.length) throw bad('Đã đọc được nội dung nhưng không nhận diện được câu hỏi nào. Hãy đánh số câu (1., Question 1, Câu 1…) và ghi rõ đáp án, hoặc tạo đề thủ công.', 'NO_QUESTIONS');
  const eid = await tx(async (c) => buildImported(c, req.user!.id, r, (b.title || r.title || 'Đề dán từ văn bản').slice(0, 200), null, 'đã nhận diện đề dán văn bản'));
  res.json({ id: eid });
});
// Tách một file Word thành nhiều ĐỀ theo kỹ năng; tự bỏ phần chỉ có lý thuyết (phần không có câu hỏi).
exams.post('/exams/split', upload('file'), async (req, res) => {
  if (!req.file) throw bad('Hãy chọn file Word (.docx).');
  const m = parse(z.object({ grade: z.number().int().min(0).max(12).nullable().default(null), unitNo: z.number().int().min(1).max(10).nullable().default(null), cuts: z.array(z.number().int().min(0)).min(1), dropped: z.array(z.number().int().min(0)).default([]), sections: z.array(z.object({ start: z.number().int().min(0), skill: z.string().nullable().default(null), title: z.string().trim().max(190).default('') })).default([]) }), JSON.parse(req.body.meta ?? '{}'));
  let d; try { d = await readDocx(req.file.buffer); } catch { throw bad('Không đọc được file Word này.'); }
  const filtered = d.blocks.filter((bl) => { const h = blocksHtml([bl]); return h.replace(/<[^>]+>/g, '').trim().length > 0 || /docimg:/.test(h); });
  const dropped = new Set(m.dropped); const cuts = [...new Set(m.cuts)].sort((a, b) => a - b); const metaByStart = new Map(m.sections.map((s) => [s.start, s]));
  const created: { id: string; title: string; skill: string | null; count: number }[] = []; const skipped: string[] = [];
  await tx(async (c) => {
    for (let k = 0; k < cuts.length; k++) {
      const start = cuts[k], end = cuts[k + 1] ?? filtered.length; const sm = metaByStart.get(start);
      const blocks = filtered.slice(start, end).filter((_, j) => !dropped.has(start + j)); if (!blocks.length) continue;
      const parsed: any = parseBlocks(blocks);
      if (!parsed.questions.length) { skipped.push(sm?.title || `Phần ${k + 1}`); continue; }
      const skill = sm?.skill && SKILL_SET.has(sm.skill) ? sm.skill : null;
      const title = (sm?.title || parsed.title || `Phần ${k + 1}`).slice(0, 190);
      const eid = await buildImported(c, req.user!.id, { ...parsed, images: d.images }, title, null, 'đã tách thành đề theo kỹ năng');
      await c.query('UPDATE exams SET grade=$1, unit_no=$2, skill=$3 WHERE id=$4', [m.grade, m.unitNo, skill, eid]);
      created.push({ id: eid, title, skill, count: parsed.questions.length });
    }
  });
  if (!created.length) throw bad('Không tìm thấy phần bài tập nào có câu hỏi để tạo đề. Có thể file chỉ có lý thuyết, hoặc hãy tự cắt lại các phần bài tập.', 'NO_QUESTIONS');
  res.json({ created, skipped });
});
const h = (n: number) => z.string().max(n); const save = z.object({
  title: z.string().trim().min(1, 'Hãy nhập tên đề.').max(200), description: h(2000).default(''), grade: z.number().int().min(0).max(12).nullable(), maxScore: z.number().positive('Thang điểm phải lớn hơn 0.').max(1000), status: z.enum(['draft', 'ready']), isGame: z.boolean().default(false), unitNo: z.number().int().min(1).max(10).nullable().default(null), skill: z.enum(['vocabulary','grammar','reading','speaking','listening','writing','review','test']).nullable().default(null), section: z.enum(['grammar','exams','mid1','mid2','final1','final2']).nullable().default(null), version: z.number().int(),
  sections: z.array(z.object({ id: uuid, title: h(1000), instruction: h(50000) })).max(200), passages: z.array(z.object({ id: uuid, title: h(500), content: h(200000) })).max(100),
  questions: z.array(z.object({ id: uuid, sectionId: uuid.nullable(), passageId: uuid.nullable(), label: h(20), type: z.enum(TYPES), skill: h(30), stem: h(50000), acceptedAnswers: z.array(z.string().trim().max(2000)).max(50).transform((a) => a.filter(Boolean)), explanation: h(50000), points: z.number().min(0).max(1000), confirmed: z.boolean(), options: z.array(z.object({ id: uuid, label: h(10), content: h(20000), isCorrect: z.boolean() })).max(30) })).max(500),
});
/** Lưu toàn bộ đề. ID do trình duyệt tạo để giữ nguyên liên kết với bài làm đã có. */
exams.put('/exams/:id', async (req, res) => {
  const b = parse(save, req.body); const eid = id(req);
  const ver = await tx(async (c) => {
    const e = await one('SELECT version FROM exams WHERE id=$1 AND archived_at IS NULL FOR UPDATE', [eid], c); if (!e) throw notFound('Không tìm thấy đề này.'); if (e.version !== b.version) throw new HttpError(409, 'Đề này vừa được sửa ở cửa sổ khác. Hãy tải lại trang để lấy bản mới nhất.', 'STALE');
    if (b.status === 'ready') { if (!b.questions.length) throw bad('Đề chưa có câu hỏi nào.'); const bads = b.questions.map((x, i) => ({ i, id: x.id, why: blockers(x) })).filter((x) => x.why.length); if (bads.length) throw bad(`Còn ${bads.length} câu chưa hoàn chỉnh (câu ${bads.slice(0, 8).map((x) => b.questions[x.i].label || x.i + 1).join(', ')}${bads.length > 8 ? '…' : ''}): ${bads[0].why.join(', ')}.`, 'INCOMPLETE', { ids: bads.map((x) => x.id) }); }
    const used = (await one('SELECT count(*) AS n FROM submissions s JOIN assignments a ON a.id=s.assignment_id WHERE a.exam_id=$1', [eid], c)).n > 0; const old = await q('SELECT id,type FROM questions WHERE exam_id=$1', [eid], c);
    const assigned = (await one('SELECT count(*) AS n FROM assignments WHERE exam_id=$1 AND archived_at IS NULL', [eid], c)).n > 0; if (assigned && b.status === 'draft') throw bad('Đề đã được giao nên không thể chuyển về bản nháp. Mọi câu cần đủ đáp án trước khi lưu.');
    if (used) { const ids = new Map(old.map((o) => [o.id, o.type])); if (b.questions.length !== old.length || b.questions.some((x) => ids.get(x.id) !== x.type)) throw new HttpError(409, 'Đã có học sinh làm đề này nên không thể thêm, xoá hay đổi dạng câu hỏi. Bạn vẫn sửa được nội dung và đáp án; điểm sẽ được tính lại.', 'IN_USE'); }
    // không cho mượn id của đề khác
    const own = async (t: string, ids: string[]) => { if (ids.length && (await c.query(`SELECT 1 FROM ${t} WHERE id=ANY($1) AND exam_id<>$2 LIMIT 1`, [ids, eid])).rowCount) throw bad('Dữ liệu đề không hợp lệ.'); }; await own('questions', b.questions.map((x) => x.id)); await own('exam_sections', b.sections.map((x) => x.id)); await own('reading_passages', b.passages.map((x) => x.id));
    const sIds = b.sections.map((s) => s.id), pIds = b.passages.map((p) => p.id), qIds = b.questions.map((x) => x.id), oIds = b.questions.flatMap((x) => x.options.map((o) => o.id));
    for (const [i, s] of b.sections.entries()) await c.query('INSERT INTO exam_sections(id,exam_id,position,title,instruction) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (id) DO UPDATE SET position=$3,title=$4,instruction=$5', [s.id, eid, i, plainText(s.title), clean(s.instruction)]);
    for (const [i, p] of b.passages.entries()) await c.query('INSERT INTO reading_passages(id,exam_id,position,title,content) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (id) DO UPDATE SET position=$3,title=$4,content=$5', [p.id, eid, i, plainText(p.title), clean(p.content)]);
    await c.query('DELETE FROM questions WHERE exam_id=$1 AND NOT id=ANY($2)', [eid, qIds]);
    for (const [i, x] of b.questions.entries()) await c.query(`INSERT INTO questions(id,exam_id,section_id,passage_id,position,label,type,skill,stem,accepted_answers,explanation,points,confirmed) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) ON CONFLICT (id) DO UPDATE SET section_id=$3,passage_id=$4,position=$5,label=$6,type=$7,skill=$8,stem=$9,accepted_answers=$10,explanation=$11,points=$12,confirmed=$13`, [x.id, eid, x.sectionId && sIds.includes(x.sectionId) ? x.sectionId : null, x.passageId && pIds.includes(x.passageId) ? x.passageId : null, i, x.label, x.type, x.skill, clean(x.stem), x.acceptedAnswers, clean(x.explanation), x.points, x.confirmed]);
    if (oIds.length && (await c.query('SELECT 1 FROM answer_options o WHERE o.id=ANY($1) AND NOT o.question_id=ANY($2) LIMIT 1', [oIds, qIds])).rowCount) throw bad('Dữ liệu phương án không hợp lệ.');
    await c.query('DELETE FROM answer_options WHERE question_id=ANY($1) AND NOT id=ANY($2)', [qIds, oIds]);
    for (const x of b.questions) for (const [j, o] of x.options.entries()) await c.query('INSERT INTO answer_options(id,question_id,position,label,content,is_correct) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (id) DO UPDATE SET position=$3,label=$4,content=$5,is_correct=$6', [o.id, x.id, j, o.label, clean(o.content), o.isCorrect]);
    await c.query('DELETE FROM exam_sections WHERE exam_id=$1 AND NOT id=ANY($2)', [eid, sIds]); await c.query('DELETE FROM reading_passages WHERE exam_id=$1 AND NOT id=ANY($2)', [eid, pIds]);
    await c.query('UPDATE exams SET title=$2,description=$3,grade=$4,max_score=$5,status=$6,is_game=$7,unit_no=$8,skill=$9,section=$10,version=version+1,updated_at=now() WHERE id=$1', [eid, b.title, b.description, b.grade, b.maxScore, b.status, b.isGame && b.status === 'ready', b.unitNo, b.skill, b.section]); if (used) await regradeExam(eid, c); return b.version + 1;
  }); res.json({ version: ver });
});
// ---- file nghe: lưu ngay khi tải lên, thêm hoặc thay được cả khi đề đã giao
const audioMeta = z.object({ title: z.string().trim().max(200).default(''), sectionId: uuid.nullable().default(null) });
async function ownSection(eid: string, sid: string | null, db: Db) { if (!(await one('SELECT 1 AS x FROM exams WHERE id=$1 AND archived_at IS NULL', [eid], db))) throw notFound('Không tìm thấy đề này.'); if (sid && !(await one('SELECT 1 AS x FROM exam_sections WHERE id=$1 AND exam_id=$2', [sid, eid], db))) throw bad('Phần này chưa được lưu. Hãy lưu đề rồi thử lại.'); }
function audioFile(f: Express.Multer.File | undefined) { if (!f) throw bad('Hãy chọn file nghe.'); const t = detectType(f.originalname, f.buffer); if (!t?.mime.startsWith('audio/')) throw bad('Không đọc được file nghe. Hãy dùng file MP3, M4A, WAV hoặc OGG.'); return t.mime; }
exams.post('/exams/:id/audios', upload('file'), async (req, res) => {
  const b = parse(audioMeta, { title: req.body.title, sectionId: req.body.sectionId || null }); const mime = audioFile(req.file); const f = req.file!;
  res.json(await tx(async (c) => { await ownSection(id(req), b.sectionId, c); const fid = await saveFile('exam_audio', f.originalname, mime, f.buffer, c); return one('INSERT INTO exam_audios(exam_id,section_id,file_id,title) VALUES ($1,$2,$3,$4) RETURNING id', [id(req), b.sectionId, fid, b.title || f.originalname.replace(/\.[^.]+$/, '')], c); }));
});
exams.put('/exams/:id/audios/:aid', upload('file'), async (req, res) => {
  const b = parse(audioMeta.extend({ title: z.string().trim().min(1, 'Hãy đặt tên cho file nghe.').max(200) }), { title: req.body.title, sectionId: req.body.sectionId || null }); const mime = req.file ? audioFile(req.file) : null;
  const old = await tx(async (c) => { await ownSection(id(req), b.sectionId, c); const a = await one('SELECT file_id FROM exam_audios WHERE id=$1 AND exam_id=$2 FOR UPDATE', [id(req, 'aid'), id(req)], c); if (!a) throw notFound('Không tìm thấy file nghe.'); const fid = req.file ? await saveFile('exam_audio', req.file.originalname, mime!, req.file.buffer, c) : a.fileId; await c.query('UPDATE exam_audios SET title=$2,section_id=$3,file_id=$4 WHERE id=$1', [id(req, 'aid'), b.title, b.sectionId, fid]); return fid === a.fileId ? null : a.fileId; });
  if (old) await dropFile(old); res.json({ ok: true });
});
exams.delete('/exams/:id/audios/:aid', async (req, res) => { const a = await one('DELETE FROM exam_audios WHERE id=$1 AND exam_id=$2 RETURNING file_id', [id(req, 'aid'), id(req)]); if (!a) throw notFound('Không tìm thấy file nghe.'); await dropFile(a.fileId); res.json({ ok: true }); });
exams.post('/exams/:id/duplicate', async (req, res) => {
  const e = await loadExam(id(req)); const nid = await tx(async (c) => {
    const n = await one(`INSERT INTO exams(teacher_id,title,description,grade,max_score,status) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`, [req.user!.id, `${e.title} (bản sao)`.slice(0, 200), e.description, e.grade, e.maxScore, e.status], c); const m = new Map<string, string>(); await c.query('INSERT INTO exam_images SELECT $1,file_id FROM exam_images WHERE exam_id=$2', [n.id, e.id]);
    for (const [i, s] of e.sections.entries()) m.set(s.id, (await one('INSERT INTO exam_sections(exam_id,position,title,instruction) VALUES ($1,$2,$3,$4) RETURNING id', [n.id, i, s.title, s.instruction], c)).id); for (const [i, p] of e.passages.entries()) m.set(p.id, (await one('INSERT INTO reading_passages(exam_id,position,title,content) VALUES ($1,$2,$3,$4) RETURNING id', [n.id, i, p.title, p.content], c)).id);
    for (const a of e.audios) await c.query('INSERT INTO exam_audios(exam_id,section_id,file_id,title) VALUES ($1,$2,$3,$4)', [n.id, m.get(a.sectionId) ?? null, a.fileId, a.title]);
    for (const [i, x] of e.questions.entries()) { const y = await one('INSERT INTO questions(exam_id,section_id,passage_id,position,label,type,skill,stem,accepted_answers,explanation,points,answer_source,review,confirmed) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING id', [n.id, m.get(x.sectionId) ?? null, m.get(x.passageId) ?? null, i, x.label, x.type, x.skill, x.stem, x.acceptedAnswers, x.explanation, x.points, x.answerSource, JSON.stringify(x.review), x.confirmed], c); for (const [j, o] of x.options.entries()) await c.query('INSERT INTO answer_options(question_id,position,label,content,is_correct) VALUES ($1,$2,$3,$4,$5)', [y.id, j, o.label, o.content, o.isCorrect]); } return n.id;
  }); res.json({ id: nid });
});

exams.post('/exams/:id/split', async (req, res) => {
  const groups = parse(z.object({ groups: z.array(z.object({ title: z.string().trim().min(1, 'Hãy đặt tên đề.').max(200), sectionIds: z.array(uuid).min(1).max(300) })).min(1).max(50) }), req.body).groups;
  const e = await loadExam(id(req)); if (!e) throw notFound('Không tìm thấy đề này.');
  const created = await tx(async (c) => {
    const out: any[] = [];
    for (const g of groups) {
      const secIds = new Set(g.sectionIds.filter((s) => e.sections.some((x: any) => x.id === s)));
      const qs = e.questions.filter((x: any) => x.sectionId && secIds.has(x.sectionId));
      if (!qs.length) continue;
      const n = await one(`INSERT INTO exams(teacher_id,title,description,grade,max_score,status) VALUES ($1,$2,$3,$4,$5,'draft') RETURNING id`, [req.user!.id, g.title.slice(0, 200), e.description, e.grade, qs.length], c);
      await c.query('INSERT INTO exam_images SELECT $1,file_id FROM exam_images WHERE exam_id=$2', [n.id, e.id]);
      const m = new Map<string, string>();
      for (const [i, s] of e.sections.filter((s: any) => secIds.has(s.id)).entries()) m.set(s.id, (await one('INSERT INTO exam_sections(exam_id,position,title,instruction) VALUES ($1,$2,$3,$4) RETURNING id', [n.id, i, s.title, s.instruction], c)).id);
      const pIds = new Set(qs.map((x: any) => x.passageId).filter(Boolean));
      for (const [i, p] of e.passages.filter((p: any) => pIds.has(p.id)).entries()) m.set(p.id, (await one('INSERT INTO reading_passages(exam_id,position,title,content) VALUES ($1,$2,$3,$4) RETURNING id', [n.id, i, p.title, p.content], c)).id);
      for (const a of e.audios.filter((a: any) => !a.sectionId || secIds.has(a.sectionId))) await c.query('INSERT INTO exam_audios(exam_id,section_id,file_id,title) VALUES ($1,$2,$3,$4)', [n.id, a.sectionId ? m.get(a.sectionId) ?? null : null, a.fileId, a.title]);
      for (const [i, x] of qs.entries()) { const y = await one('INSERT INTO questions(exam_id,section_id,passage_id,position,label,type,skill,stem,accepted_answers,explanation,points,answer_source,review,confirmed) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING id', [n.id, m.get(x.sectionId) ?? null, m.get(x.passageId) ?? null, i, x.label, x.type, x.skill, x.stem, x.acceptedAnswers, x.explanation, x.points ?? 1, x.answerSource, JSON.stringify(x.review ?? []), x.confirmed], c); for (const [j, o] of x.options.entries()) await c.query('INSERT INTO answer_options(question_id,position,label,content,is_correct) VALUES ($1,$2,$3,$4,$5)', [y.id, j, o.label, o.content, o.isCorrect]); }
      out.push({ id: n.id, title: g.title, questions: qs.length });
    }
    if (!out.length) throw bad('Các phần đã chọn không có câu hỏi nào.');
    return out;
  });
  res.json({ created });
});
exams.delete('/exams/:id', async (req, res) => { await tx(async (c) => { await c.query('UPDATE assignments SET archived_at=now() WHERE exam_id=$1 AND archived_at IS NULL', [id(req)]); await c.query('UPDATE exams SET archived_at=now() WHERE id=$1', [id(req)]); }); res.json({ ok: true }); });

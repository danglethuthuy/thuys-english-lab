import test, { before, after } from 'node:test'; import assert from 'node:assert/strict'; import crypto from 'node:crypto'; import ExcelJS from 'exceljs'; import { boot, Client, form } from './harness.js'; import * as F from './fixtures.js';
let h: Awaited<ReturnType<typeof boot>>, T: Client, A: Client, B: Client; const st: any = {}; const iso = (min: number) => new Date(Date.now() + min * 60000).toISOString();
before(async () => { h = await boot(); T = new Client(h.base); A = new Client(h.base); B = new Client(h.base); }); after(async () => { await h.stop(); });
const base = (x: any) => ({ kind: 'homework', instructions: '', startAt: iso(-1), dueAt: iso(60), allowLate: false, timeLimitMin: 30, maxAttempts: 1, showScore: 'immediate', showAnswers: 'never', shuffleQuestions: false, shuffleOptions: false, classIds: [], studentIds: [], ...x });
const sql = async (s: string, p: any[] = []) => (await import('../server/src/db.js')).q(s, p);

test('1. Thiết lập và đăng nhập giáo viên', async () => {
  assert.equal((await A.call('GET', '/auth/me')).body.needSetup, true); const d = { username: 'cothuy', fullName: 'Cô Thủy', school: 'THPT', password: 'mat-khau-dai-1' };
  assert.equal((await T.call('POST', '/auth/setup', { ...d, setupKey: 'sai' })).status, 403); const r = await T.ok('POST', '/auth/setup', { ...d, setupKey: 'SETUP-TEST' }); st.recovery = r.recoveryCode; assert.match(st.recovery, /^[0-9A-F-]{24}$/); assert.equal((await new Client(h.base).call('POST', '/auth/setup', { ...d, setupKey: 'SETUP-TEST' })).status, 409);
  await T.ok('POST', '/auth/logout', {}); assert.equal((await T.call('GET', '/classes')).status, 401); assert.equal((await T.call('POST', '/auth/login', { username: 'cothuy', password: 'sai' })).status, 401); await T.ok('POST', '/auth/login', { username: 'COTHUY', password: 'mat-khau-dai-1' });
  const u = (await sql('SELECT password_hash FROM users'))[0]; assert.match(u.passwordHash, /^scrypt\$/); assert.ok(!u.passwordHash.includes('mat-khau'));
});
test('Khối 0-12 được hỗ trợ, khối 13 bị từ chối', async () => {
  const c = await T.ok('POST', '/classes', { name: '9A1', grade: 9, schoolYear: '2026-2027' }); assert.equal(c.grade, 9); st.cls9 = c.id;
  assert.equal((await T.call('POST', '/classes', { name: '13A1', grade: 13, schoolYear: '2026-2027' })).status, 400);
  const e = await T.ok('POST', '/exams', { title: 'Đề khối 9', grade: 9 }); assert.equal(e.grade ?? (await T.ok('GET', '/exams/' + e.id)).grade, 9);
  const v = await T.ok('POST', '/vocab', { title: 'Từ khối 9', grade: 9, visibility: 'hidden', classIds: [] }); assert.ok(v.id);
  await T.ok('DELETE', '/classes/' + c.id); await T.ok('DELETE', '/exams/' + e.id); await T.ok('DELETE', '/vocab/' + v.id);
});
test('2–3. Tạo lớp, thêm học sinh, buộc đổi mật khẩu lần đầu', async () => {
  st.cls = (await T.ok('POST', '/classes', { name: '10A1', grade: 10, schoolYear: '2026-2027' })).id; st.cls2 = (await T.ok('POST', '/classes', { name: '11B2', grade: 11, schoolYear: '2026-2027' })).id; assert.equal((await T.call('POST', '/classes', { name: '10a1', grade: 10, schoolYear: '2026-2027' })).status, 409);
  const r = await T.ok('POST', '/students', { classIds: [st.cls], students: [{ code: 'HS001', fullName: 'Nguyễn Văn An' }, { code: 'HS002', fullName: 'Trần Thị Bình' }, { code: 'HS003', fullName: 'Lê Chi' }] }); assert.equal(r.created.length, 3); st.a = r.created[0]; st.b = r.created[1]; st.c = r.created[2];
  assert.equal((await T.call('POST', '/students', { classIds: [], students: [{ code: 'hs001', fullName: 'Trùng Mã' }] })).status, 409);
  await A.ok('POST', '/auth/login', { username: 'hs001', password: st.a.password }); assert.equal((await A.call('GET', '/my/assignments')).body.code, 'CHANGE_PASSWORD'); await A.ok('POST', '/auth/password', { current: st.a.password, next: 'hoc-sinh-an-1' }); await A.ok('GET', '/my/assignments');
  await B.ok('POST', '/auth/login', { username: 'HS002', password: st.b.password }); await B.ok('POST', '/auth/password', { current: st.b.password, next: 'hoc-sinh-binh-1' });
});
test('4–6. Tải đề Word, nhận diện, sửa và lưu', async () => {
  for (const [buf, name] of [[Buffer.from('xin chao'), 'hong.docx'], [await F.make([F.P('Không có câu hỏi')]), 'trong.docx']] as [Buffer, string][]) { const r = await T.call('POST', '/exams/import', form(buf, name)); assert.equal(r.status, 400); assert.ok(r.body.error.length > 20); }
  const { id } = await T.ok('POST', '/exams/import', form(await F.examKeywordWithKey(), 'Đề cuối kỳ.docx')); const e = await T.ok('GET', '/exams/' + id); assert.equal(e.questions.length, 10); assert.equal(e.status, 'draft'); assert.equal(e.importReport.missingAnswer, 0); assert.ok(e.questions.every((q: any) => q.confirmed));
  assert.equal((await T.call('POST', '/assignments', base({ examId: id, title: 'Nháp', classIds: [st.cls] }))).status, 400);
  e.title = 'Đề cuối kỳ I'; e.questions[2].explanation = '<p>Chủ ngữ số ít<script>alert(1)</script></p>'; const v = await T.ok('PUT', '/exams/' + id, { ...e, status: 'ready' }); assert.equal(v.version, 2); assert.equal((await T.call('PUT', '/exams/' + id, { ...e, status: 'ready' })).body.code, 'STALE'); const e2 = await T.ok('GET', '/exams/' + id); assert.doesNotMatch(e2.questions[2].explanation, /script/); st.exam = id; st.e = e2;
});
test('Đề thiếu đáp án: không cho lưu thành bài kiểm tra', async () => {
  const { id } = await T.ok('POST', '/exams/import', form(await F.noAnswers(), 'thieu.docx')); const e = await T.ok('GET', '/exams/' + id); assert.ok(e.questions.every((q: any) => !q.confirmed && !q.options.some((o: any) => o.isCorrect))); const r = await T.call('PUT', '/exams/' + id, { ...e, status: 'ready' }); assert.equal(r.body.code, 'INCOMPLETE'); assert.equal(r.body.data.ids.length, 3); await T.ok('PUT', '/exams/' + id, { ...e, status: 'draft' });
});
test('Ảnh trong đề: lưu riêng, học sinh chỉ xem được khi đang/đã làm bài', async () => {
  const { id } = await T.ok('POST', '/exams/import', form(await F.withImagesAndTables(), 'anh.docx')); const e = await T.ok('GET', '/exams/' + id); const url = /\/api(\/files\/[0-9a-f-]+)/.exec(e.questions[2].stem)![1]; assert.equal((await T.raw('GET', url)).headers.get('content-type'), 'image/png'); assert.equal((await A.raw('GET', url)).status, 404); assert.equal((await A.raw('GET', '/files/' + e.sourceFileId)).status, 404);
  await T.ok('PUT', '/exams/' + id, { ...e, questions: e.questions.map((q: any) => ({ ...q, confirmed: true })), status: 'ready' }); const a = await T.ok('POST', '/assignments', base({ examId: id, title: 'Có ảnh', studentIds: [st.a.id] })); await A.ok('POST', `/my/assignments/${a.id}/start`, {}); assert.equal((await A.raw('GET', url)).status, 200); assert.equal((await B.raw('GET', url)).status, 404); assert.equal((await A.raw('GET', '/files/' + e.sourceFileId)).status, 404); await T.ok('DELETE', '/assignments/' + a.id);
});
const pick = (e: any, right: number) => e.questions.map((q: any, i: number) => { const key = st.e.questions.find((x: any) => x.id === q.id).options.find((o: any) => o.isCorrect).id; return { questionId: q.id, optionIds: [i < right ? key : q.options.find((o: any) => o.id !== key).id] }; });
test('7–12. Giao bài, làm bài, tự lưu, nộp, chấm, giáo viên xem kết quả', async () => {
  const a = await T.ok('POST', '/assignments', base({ examId: st.exam, title: 'Kiểm tra cuối kỳ', classIds: [st.cls], shuffleQuestions: true, shuffleOptions: true })); assert.equal(a.recipients, 3); st.asg = a.id;
  const m = await A.ok('GET', '/my/assignments'); assert.equal(m[0].status, 'not_started'); assert.equal((await A.ok('GET', '/notifications')).items[0].body.includes('Kiểm tra cuối kỳ'), true); const [s1, s2] = await Promise.all([A.ok('POST', `/my/assignments/${a.id}/start`, {}), A.ok('POST', `/my/assignments/${a.id}/start`, {})]); assert.equal(s1.id, s2.id); st.sub = s1.id;
  const s = await A.ok('GET', '/my/submissions/' + st.sub); assert.equal(s.exam.questions.length, 10); assert.doesNotMatch(JSON.stringify(s), /isCorrect|acceptedAnswers|explanation|answerSource/, 'không được lộ đáp án'); assert.equal((await T.ok('GET', '/assignments/' + a.id)).students.find((x: any) => x.username === 'HS001').attempts[0].status, 'in_progress');
  const ans = pick(s.exam, 7); await A.ok('PUT', `/my/submissions/${st.sub}/answers`, { answers: ans.slice(0, 4) }); assert.equal((await A.ok('GET', '/my/submissions/' + st.sub)).answers.length, 4);
  await A.ok('POST', `/my/submissions/${st.sub}/submit`, { answers: ans }); const again = await A.ok('POST', `/my/submissions/${st.sub}/submit`, { answers: pick(s.exam, 10) }); assert.equal(again.already, true); const r = await A.ok('GET', '/my/submissions/' + st.sub); assert.equal(r.grade.score, 7); assert.equal(r.exam, undefined); assert.equal(r.showKey, false); assert.equal((await A.call('PUT', `/my/submissions/${st.sub}/answers`, { answers: pick(s.exam, 10) })).status, 409);
  assert.equal((await A.call('POST', `/my/assignments/${a.id}/start`, {})).body.code, 'NO_ATTEMPTS'); const rep = await T.ok('GET', '/reports?classId=' + st.cls); const row = rep.rows.find((x: any) => x.username === 'HS001' && x.assignmentId === a.id); assert.equal(row.score, 7); assert.equal(row.status, 'graded'); assert.equal(rep.rows.find((x: any) => x.username === 'HS003').status, 'not_started'); const t = await T.ok('GET', '/submissions/' + st.sub); assert.equal(t.grade.correctCount, 7);
});
test('Bài tập instant: hiện đáp án ngay dù showAnswers=never', async () => {
  const a = await T.ok('POST', '/assignments', base({ examId: st.exam, title: 'Ôn tập (instant)', kind: 'homework', instant: true, studentIds: [st.a.id], showScore: 'never', showAnswers: 'never' }));
  const mine = await A.ok('GET', '/my/assignments'); const row = mine.find((x: any) => x.id === a.id); assert.ok(row, 'học sinh thấy bài'); assert.equal(row.instant, true);
  const s = await A.ok('POST', `/my/assignments/${a.id}/start`, {}); const d = await A.ok('GET', `/my/submissions/${s.id}`);
  assert.equal(d.showKey, true, 'instant mở đáp án ngay'); assert.equal(d.showScore, true);
  await T.ok('DELETE', '/assignments/' + a.id);
});
test('Tách đề theo phần thành đề nhỏ', async () => {
  const { id } = await T.ok('POST', '/exams/import', form(await F.listening(), 'de nghe tach.docx'));
  const e = await T.ok('GET', '/exams/' + id); const secs = e.sections.filter((s: any) => e.questions.some((q: any) => q.sectionId === s.id));
  assert.ok(secs.length >= 2, 'đề có ≥2 phần có câu hỏi'); const sec = secs[0]; const n = e.questions.filter((q: any) => q.sectionId === sec.id).length; assert.ok(n > 0);
  const r = await T.ok('POST', `/exams/${id}/split`, { groups: [{ title: 'Chỉ phần 1', sectionIds: [sec.id] }] });
  assert.equal(r.created.length, 1); assert.equal(r.created[0].questions, n);
  const ne = await T.ok('GET', '/exams/' + r.created[0].id); assert.equal(ne.questions.length, n); assert.equal(ne.status, 'draft'); assert.equal(ne.title, 'Chỉ phần 1'); assert.ok(ne.questions.length < e.questions.length, 'đề tách nhỏ hơn đề gốc');
  assert.equal((await T.call('POST', `/exams/${id}/split`, { groups: [{ title: 'x', sectionIds: [] }] })).status, 400);
});
test('Phân quyền: học sinh không xem bài người khác, trang quản trị, tài liệu chưa chia sẻ', async () => {
  for (const [m, p, b] of [['GET', '/my/submissions/' + st.sub], ['PUT', `/my/submissions/${st.sub}/answers`, { answers: [] }], ['POST', `/my/submissions/${st.sub}/submit`, { answers: [] }]] as any[]) assert.equal((await B.call(m, p, b)).status, 404, p);
  for (const p of ['/classes', '/students', '/exams', '/exams/' + st.exam, '/assignments', '/submissions/' + st.sub, '/reports', '/reports/export?format=csv', '/backup', '/dashboard', '/broadcasts']) assert.equal((await B.call('GET', p)).status, 403, p); assert.equal((await B.call('PUT', `/submissions/${st.sub}/grade`, { items: [], comment: '' })).status, 403); assert.equal((await new Client(h.base).call('GET', '/reports')).status, 401);
  assert.equal((await A.raw('POST', '/auth/logout', {}, { origin: 'https://evil.example' })).status, 403); assert.equal((await A.raw('POST', '/auth/logout', {}, { 'x-tel': '' })).status, 403);
});
test('Hết giờ: tự nộp phần đã lưu, từ chối câu trả lời muộn, kể cả khi học sinh đã tắt máy', async () => {
  const a = await T.ok('POST', '/assignments', base({ examId: st.exam, title: 'Hết giờ', classIds: [st.cls], timeLimitMin: 1 })); const s = await B.ok('POST', `/my/assignments/${a.id}/start`, {}); const e = await B.ok('GET', '/my/submissions/' + s.id); await B.ok('PUT', `/my/submissions/${s.id}/answers`, { answers: pick(e.exam, 10).slice(0, 5) });
  await sql(`UPDATE submissions SET started_at=now()-interval '3 minutes',deadline_at=now()-interval '2 minutes' WHERE id=$1`, [s.id]); assert.equal((await B.call('PUT', `/my/submissions/${s.id}/answers`, { answers: pick(e.exam, 10) })).status, 409); const r = await B.ok('GET', '/my/submissions/' + s.id); assert.equal(r.autoSubmitted, true); assert.equal(r.grade.score, 5);
  const s2 = await A.ok('POST', `/my/assignments/${a.id}/start`, {}); await sql(`UPDATE submissions SET deadline_at=now()-interval '2 minutes' WHERE id=$1`, [s2.id]); const { sweepExpired } = await import('../server/src/grading.js'); await sweepExpired(); assert.equal((await sql('SELECT status,auto_submitted FROM submissions WHERE id=$1', [s2.id]))[0].autoSubmitted, true);
});
test('Quá hạn, nộp muộn, làm lại nhiều lần lấy điểm cao nhất, đáp án chỉ mở khi hết lượt', async () => {
  const a = await T.ok('POST', '/assignments', base({ examId: st.exam, title: 'Làm lại', classIds: [st.cls], maxAttempts: 2, showAnswers: 'immediate', timeLimitMin: null })); for (const [i, n] of [[1, 9], [2, 4]]) { const s = await A.ok('POST', `/my/assignments/${a.id}/start`, {}); const e = await A.ok('GET', '/my/submissions/' + s.id); await A.ok('POST', `/my/submissions/${s.id}/submit`, { answers: pick(e.exam, n) }); const r = await A.ok('GET', '/my/submissions/' + s.id); assert.equal(r.showKey, i === 2); if (i === 2) assert.ok(r.exam.questions[0].options.some((o: any) => o.isCorrect)); }
  assert.equal((await A.ok('GET', '/my/assignments')).find((x: any) => x.id === a.id).bestScore, 9); assert.equal((await T.ok('GET', '/reports?assignmentId=' + a.id)).rows.find((x: any) => x.username === 'HS001').score, 9);
  await sql(`UPDATE assignments SET start_at=now()-interval '2 days',due_at=now()-interval '1 day' WHERE id=$1`, [a.id]); assert.equal((await B.call('POST', `/my/assignments/${a.id}/start`, {})).body.code, 'OVERDUE'); assert.equal((await B.ok('GET', '/my/assignments')).find((x: any) => x.id === a.id).status, 'overdue');
  await sql('UPDATE assignments SET allow_late=true WHERE id=$1', [a.id]); const s = await B.ok('POST', `/my/assignments/${a.id}/start`, {}); await B.ok('POST', `/my/submissions/${s.id}/submit`, { answers: [] }); assert.equal((await B.ok('GET', '/my/submissions/' + s.id)).isLate, true);
});
test('Tự luận: chấm tự động khi khớp, còn lại chờ giáo viên chấm; sửa đáp án thì tính lại điểm', async () => {
  const { id } = await T.ok('POST', '/exams', { title: 'Tự luận', grade: 10 }); const q = (type: string, acc: string[], n: number) => ({ id: crypto.randomUUID(), sectionId: null, passageId: null, label: String(n), type, skill: 'writing', stem: `<p>Câu ${n}</p>`, acceptedAnswers: acc, explanation: '', points: n === 3 ? 2 : 1, confirmed: true, options: [] }); const qs = [q('fill_blank', ['colour', 'color'], 1), q('sentence_transformation', ["She isn't good at typing."], 2), q('essay', [], 3)]; const doc = { title: 'Tự luận', description: '', grade: 10, maxScore: 10, status: 'ready', version: 1, sections: [], passages: [], questions: qs }; await T.ok('PUT', '/exams/' + id, doc);
  const a = await T.ok('POST', '/assignments', base({ examId: id, title: 'Viết', studentIds: [st.a.id, st.b.id] })); const s = await A.ok('POST', `/my/assignments/${a.id}/start`, {}); await A.ok('POST', `/my/submissions/${s.id}/submit`, { answers: [{ questionId: qs[0].id, text: ' Color ' }, { questionId: qs[1].id, text: 'she isn’t good at typing' }, { questionId: qs[2].id, text: 'My school is big.' }] });
  let r = await A.ok('GET', '/my/submissions/' + s.id); assert.equal(r.status, 'submitted'); assert.equal(r.grade.score, 5); assert.equal(r.grade.pendingCount, 1); assert.ok((await T.ok('GET', '/notifications')).items.some((n: any) => n.title === 'Có bài cần chấm')); assert.equal((await T.call('PUT', `/submissions/${s.id}/grade`, { items: [{ questionId: qs[2].id, points: 3 }], comment: '' })).status, 400);
  await T.ok('PUT', `/submissions/${s.id}/grade`, { items: [{ questionId: qs[2].id, points: 1.5, comment: 'Khá' }], comment: 'Tốt' }); r = await A.ok('GET', '/my/submissions/' + s.id); assert.equal(r.status, 'graded'); assert.equal(r.grade.score, 8.75); assert.equal(r.grade.comment, 'Tốt');
  assert.equal((await T.call('PUT', '/exams/' + id, { ...doc, version: 2, questions: qs.slice(1) })).body.code, 'IN_USE'); await T.ok('PUT', '/exams/' + id, { ...doc, version: 2, questions: [{ ...qs[0], acceptedAnswers: ['paint'] }, ...qs.slice(1)] }); assert.equal((await A.ok('GET', '/my/submissions/' + s.id)).grade.score, 6.25); assert.equal((await A.ok('GET', '/my/submissions/' + s.id)).grade.comment, 'Tốt');
});
test('Sắp xếp câu (word_order): chấm theo thứ tự từ, học sinh không thấy đáp án', async () => {
  const { id } = await T.ok('POST', '/exams', { title: 'Xếp câu', grade: 10 }); const qid = crypto.randomUUID();
  const qs = [{ id: qid, sectionId: null, passageId: null, label: '1', type: 'word_order', skill: 'writing', stem: '<p>Dịch: Những chiếc vali đặt cạnh cửa.</p>', acceptedAnswers: ['Suitcases have been left by the door.'], explanation: '', points: 1, confirmed: true, options: [] }];
  await T.ok('PUT', '/exams/' + id, { title: 'Xếp câu', description: '', grade: 10, maxScore: 10, status: 'ready', version: 1, sections: [], passages: [], questions: qs });
  const a = await T.ok('POST', '/assignments', base({ examId: id, title: 'Xếp câu', studentIds: [st.a.id] })); const s = await A.ok('POST', `/my/assignments/${a.id}/start`, {});
  const sub = await A.ok('GET', '/my/submissions/' + s.id); assert.equal(sub.exam.questions[0].words.length, 7, 'gửi đủ các từ để xếp'); assert.doesNotMatch(JSON.stringify(sub), /acceptedAnswers/, 'không lộ đáp án khi đang làm');
  await A.ok('POST', `/my/submissions/${s.id}/submit`, { answers: [{ questionId: qid, text: 'suitcases have been left by the door' }] }); assert.equal((await A.ok('GET', '/my/submissions/' + s.id)).grade.score, 10, 'đúng thứ tự, không phân biệt hoa/thường và dấu cuối');
  const a2 = await T.ok('POST', '/assignments', base({ examId: id, title: 'Xếp câu 2', studentIds: [st.b.id] })); const s2 = await B.ok('POST', `/my/assignments/${a2.id}/start`, {});
  await B.ok('POST', `/my/submissions/${s2.id}/submit`, { answers: [{ questionId: qid, text: 'the door by left been have suitcases' }] }); assert.equal((await B.ok('GET', '/my/submissions/' + s2.id)).grade.score, 0, 'sai thứ tự thì 0 điểm');
  await T.ok('DELETE', '/assignments/' + a.id); await T.ok('DELETE', '/assignments/' + a2.id); await T.ok('DELETE', '/exams/' + id);
});
test('Điền từ dưới hình (picture_word): chấm tự động như điền từ', async () => {
  const { id } = await T.ok('POST', '/exams', { title: 'Nhìn hình đoán từ', grade: 10 }); const qid = crypto.randomUUID();
  const qs = [{ id: qid, sectionId: null, passageId: null, label: '1', type: 'picture_word', skill: 'vocabulary', stem: '<p>Nhìn hình và viết từ:</p><p><img src="/api/files/x" alt=""></p>', acceptedAnswers: ['cat'], explanation: '', points: 1, confirmed: true, options: [] }];
  await T.ok('PUT', '/exams/' + id, { title: 'Nhìn hình đoán từ', description: '', grade: 10, maxScore: 10, status: 'ready', version: 1, sections: [], passages: [], questions: qs });
  const a = await T.ok('POST', '/assignments', base({ examId: id, title: 'Đoán từ', studentIds: [st.a.id] })); const s = await A.ok('POST', `/my/assignments/${a.id}/start`, {});
  assert.doesNotMatch(JSON.stringify(await A.ok('GET', '/my/submissions/' + s.id)), /acceptedAnswers/, 'không lộ đáp án khi đang làm');
  await A.ok('POST', `/my/submissions/${s.id}/submit`, { answers: [{ questionId: qid, text: ' Cat ' }] }); assert.equal((await A.ok('GET', '/my/submissions/' + s.id)).grade.score, 10, 'đúng từ, không phân biệt hoa/thường');
  const a2 = await T.ok('POST', '/assignments', base({ examId: id, title: 'Đoán từ 2', studentIds: [st.b.id] })); const s2 = await B.ok('POST', `/my/assignments/${a2.id}/start`, {});
  await B.ok('POST', `/my/submissions/${s2.id}/submit`, { answers: [{ questionId: qid, text: 'dog' }] }); assert.equal((await B.ok('GET', '/my/submissions/' + s2.id)).grade.score, 0, 'sai từ thì 0 điểm');
  await T.ok('DELETE', '/assignments/' + a.id); await T.ok('DELETE', '/assignments/' + a2.id); await T.ok('DELETE', '/exams/' + id);
});
test('Nhập đề bằng cách dán văn bản', async () => {
  assert.equal((await T.call('POST', '/exams/import-text', { text: '' })).status, 400);
  assert.equal((await T.call('POST', '/exams/import-text', { text: 'Chỉ là văn bản không có câu hỏi.' })).body.code, 'NO_QUESTIONS');
  const text = ['1. She ___ to school every day.', 'A. go  B. goes  C. going  D. gone', '2. They ___ football on Sunday.', 'A. plays  B. play  C. played  D. playing', '', 'Đáp án', '1-B  2-B'].join('\n');
  const { id } = await T.ok('POST', '/exams/import-text', { text, title: 'Đề dán thử' }); const e = await T.ok('GET', '/exams/' + id);
  assert.equal(e.questions.length, 2, 'nhận diện 2 câu từ văn bản dán vào'); assert.equal(e.title, 'Đề dán thử');
  assert.ok(e.questions[0].options.some((o: any) => o.isCorrect), 'có lấy được đáp án');
  await T.ok('DELETE', '/exams/' + id);
});
test('Tách file Word thành đề theo kỹ năng, tự bỏ phần chỉ có lý thuyết', async () => {
  const buf = await F.make([F.P('A. VOCABULARY'), F.P('benefit (n) lợi ích'), F.P('bond (n) sự gắn bó'), F.P('B. EXERCISE'), F.P('1. She ___ to school.'), F.P('A. go  B. goes  C. going  D. gone'), F.P('Đáp án'), F.P('1-B')]);
  const meta = JSON.stringify({ grade: 10, unitNo: 1, cuts: [0, 3], dropped: [], sections: [{ start: 0, skill: 'vocabulary', title: 'Từ vựng' }, { start: 3, skill: 'grammar', title: 'Bài tập ngữ pháp' }] });
  const r = await T.ok('POST', '/exams/split', form(buf, 'Unit 1.docx', { meta }));
  assert.equal(r.created.length, 1, 'chỉ tạo đề từ phần có bài tập'); assert.ok(r.skipped.includes('Từ vựng'), 'phần lý thuyết bị bỏ tự động');
  const e = await T.ok('GET', '/exams/' + r.created[0].id); assert.equal(e.grade, 10); assert.equal(e.skill, 'grammar'); assert.ok(e.questions.length >= 1 && e.questions[0].options.some((o: any) => o.isCorrect), 'đề có câu hỏi và đáp án');
  await T.ok('DELETE', '/exams/' + r.created[0].id);
});
test('Tài liệu: kiểm tra loại file, phân quyền theo lớp, đếm lượt xem và tải', async () => {
  const meta = (x: any) => JSON.stringify({ title: 'Ngữ pháp Unit 1', category: 'Grammar', grade: 10, unit: 'Unit 1', visibility: 'classes', classIds: [st.cls2], ...x }); assert.equal((await T.call('POST', '/materials', form(Buffer.from('<script>'), 'x.pdf', { meta: meta({}) }))).status, 400); assert.equal((await T.call('POST', '/materials', form(Buffer.from('MZ'), 'x.exe', { meta: meta({}) }))).status, 400);
  const m = await T.ok('POST', '/materials', form(await F.make([F.P('Nội dung **quan trọng**')]), 'Tài liệu Unit 1.docx', { meta: meta({}) })); assert.equal((await A.ok('GET', '/materials')).length, 0); assert.equal((await A.call('GET', `/materials/${m.id}/download`)).status, 404); const f = (await T.ok('GET', '/materials'))[0]; assert.equal((await A.call('GET', '/files/' + f.fileId)).status, 404); assert.equal(f.fileName, 'Tài liệu Unit 1.docx');
  await T.ok('PUT', '/materials/' + m.id, JSON.parse(meta({ classIds: [st.cls] }))); const p = await A.ok('GET', `/materials/${m.id}/preview`); assert.match(p.html, /<b>quan trọng<\/b>/); const d = await A.raw('GET', `/materials/${m.id}/download`); assert.equal(d.status, 200); assert.match(d.headers.get('content-disposition')!, /attachment/); const x = (await T.ok('GET', '/materials'))[0]; assert.equal(x.views, 1); assert.equal(x.downloads, 1); assert.equal((await T.ok('GET', `/materials/${m.id}/events`))[0].username, 'HS001'); st.mat = m.id;
});
test('Cập nhật file của tài liệu: giữ quyền xem và lượt xem, xoá file cũ', async () => {
  const o = (await T.ok('GET', '/materials')).find((x: any) => x.id === st.mat); assert.equal((await T.call('PUT', `/materials/${st.mat}/file`, form(Buffer.from('x'), 'hong.pdf'))).status, 400); assert.equal((await A.call('PUT', `/materials/${st.mat}/file`, form(F.WAV(), 'a.wav'))).status, 403); await T.ok('PUT', `/materials/${st.mat}/file`, form(await F.make([F.P('Bản mới')]), 'Bản mới.docx'));
  const n = (await T.ok('GET', '/materials')).find((x: any) => x.id === st.mat); assert.equal(n.fileName, 'Bản mới.docx'); assert.equal(n.title, o.title); assert.deepEqual(n.classIds, o.classIds); assert.equal(n.views, o.views); assert.match((await A.ok('GET', `/materials/${st.mat}/preview`)).html, /Bản mới/); assert.equal((await T.call('GET', '/files/' + o.fileId)).status, 404);
});
test('File nghe trong đề: tải lên, gắn vào phần, phân quyền, tua, thay file khi đang thi, sao chép đề', async () => {
  const { id } = await T.ok('POST', '/exams/import', form(await F.listening(), 'nghe.docx')); let e = await T.ok('GET', '/exams/' + id); assert.equal(e.questions.length, 4); const p = `/exams/${id}/audios`; const s1 = e.sections[0].id;
  assert.equal((await T.call('POST', p, form(Buffer.from('khong phai am thanh'), 'a.mp3'))).status, 400); assert.equal((await T.call('POST', p, form(await F.listening(), 'a.docx'))).status, 400); assert.equal((await A.call('POST', p, form(F.WAV(), 'a.wav'))).status, 403); assert.equal((await T.call('POST', p, form(F.WAV(), 'a.wav', { sectionId: st.e.sections[0].id }))).status, 400);
  const a1 = await T.ok('POST', p, form(F.WAV(3), 'Unit 1 phần 1.wav', { sectionId: s1 })); const a2 = await T.ok('POST', p, form(F.WAV(2), 'chung.wav', { title: 'Cả bài' })); e = await T.ok('GET', '/exams/' + id); assert.deepEqual(e.audios.map((a: any) => [a.title, a.sectionId]), [['Unit 1 phần 1', s1], ['Cả bài', null]]); await T.ok('PUT', '/exams/' + id, { ...e, status: 'ready' }); assert.equal((await T.ok('GET', '/exams/' + id)).audios.length, 2, 'lưu đề không làm mất file nghe');
  assert.equal((await A.raw('GET', '/audios/' + a1.id)).status, 404, 'chưa làm bài thì chưa nghe được'); const g = await T.ok('POST', '/assignments', base({ examId: id, title: 'Nghe', studentIds: [st.a.id] })); assert.equal((await A.raw('GET', '/audios/' + a1.id)).status, 404); const s = await A.ok('POST', `/my/assignments/${g.id}/start`, {}); const x = await A.ok('GET', '/my/submissions/' + s.id); assert.equal(x.exam.audios.length, 2); assert.equal(x.exam.audios[0].sectionId, s1);
  const r = await A.raw('GET', '/audios/' + a1.id, undefined, { range: 'bytes=100-199' }); assert.equal(r.status, 206); assert.equal(r.headers.get('content-type'), 'audio/wav'); assert.deepEqual(Buffer.from(await r.arrayBuffer()), F.WAV(3).subarray(100, 200)); assert.equal((await B.raw('GET', '/audios/' + a1.id)).status, 404); assert.equal((await new Client(h.base).raw('GET', '/audios/' + a1.id)).status, 401);
  await T.ok('PUT', `${p}/${a1.id}`, form(F.WAV(1), 'moi.wav', { title: 'Phần 1 (mới)', sectionId: s1 })); assert.equal((await (await A.raw('GET', '/audios/' + a1.id)).arrayBuffer()).byteLength, F.WAV(1).length, 'học sinh đang thi nghe được file mới');
  const d = await T.ok('POST', `/exams/${id}/duplicate`, {}); const c = await T.ok('GET', '/exams/' + d.id); assert.equal(c.audios.length, 2); assert.equal(c.audios.find((a: any) => a.sectionId).sectionId, c.sections[0].id); await T.ok('DELETE', `${p}/${a1.id}`); await T.ok('DELETE', `${p}/${a2.id}`); assert.equal((await A.raw('GET', '/audios/' + a1.id)).status, 404); assert.equal((await T.raw('GET', '/audios/' + c.audios[0].id)).status, 200, 'bản sao vẫn giữ file dùng chung'); st.audio = c.audios[0].id;
});
test('Từ vựng: bộ thẻ, lặp lại ngắt quãng, từ khó, giữ tiến độ khi sửa từ', async () => {
  const s = await T.ok('POST', '/vocab', { title: 'Unit 1', unit: 'Unit 1', grade: 10, visibility: 'classes', classIds: [st.cls] }); await T.ok('PUT', `/vocab/${s.id}/words`, { words: [{ word: 'chore', ipa: '/tʃɔː(r)/', partOfSpeech: 'n', meaning: 'việc nhà' }, { word: 'bond', meaning: 'sự gắn bó' }] }); const v = await A.ok('GET', '/vocab/' + s.id); assert.equal(v.words[0].ipa, '/tʃɔː(r)/');
  const r1 = await A.ok('POST', `/my/vocab/${v.words[0].id}/review`, { grade: 'good' }); assert.equal(r1.intervalDays, 1); assert.equal((await A.ok('POST', `/my/vocab/${v.words[0].id}/review`, { grade: 'good' })).intervalDays, 3); await A.ok('POST', `/my/vocab/${v.words[1].id}/difficult`, { difficult: true }); await T.ok('PUT', `/vocab/${s.id}/words`, { words: v.words.map((w: any) => ({ ...w, meaning: w.meaning + '!' })) }); const l = (await A.ok('GET', '/vocab'))[0]; assert.equal(l.learnedCount, 1); assert.equal(l.difficultCount, 1); await T.ok('PUT', '/vocab/' + s.id, { title: 'Unit 1', visibility: 'hidden', classIds: [] }); assert.equal((await A.call('GET', '/vocab/' + s.id)).status, 404); assert.equal((await A.call('POST', `/my/vocab/${v.words[0].id}/review`, { grade: 'good' })).status, 404);
});
test('Bài luyện tập: lộ đáp án ngay, chọn đúng được ghi nhận, nộp lại không được', async () => {
  const a = await T.ok('POST', '/assignments', base({ examId: st.exam, kind: 'practice', title: 'Luyện tập Unit 1', studentIds: [st.c.id], showAnswers: 'never' }));
  const C = new Client(h.base); await C.ok('POST', '/auth/login', { username: 'HS003', password: st.c.password }); await C.ok('POST', '/auth/password', { current: st.c.password, next: 'hoc-sinh-chi-1' });
  assert.equal((await C.ok('GET', '/my/assignments')).find((x: any) => x.id === a.id).kind, 'practice');
  const sub = await C.ok('POST', `/my/assignments/${a.id}/start`, {}); const s = await C.ok('GET', '/my/submissions/' + sub.id); assert.equal(s.kind, 'practice'); assert.equal(s.showKey, true); assert.ok(s.exam.questions.every((q: any) => q.options.some((o: any) => o.isCorrect)), 'luyện tập lộ đáp án ngay');
  const ans = s.exam.questions.map((q: any) => ({ questionId: q.id, optionIds: [q.options.find((o: any) => o.isCorrect).id], text: '' })); await C.ok('POST', `/my/submissions/${sub.id}/submit`, { answers: ans });
  const r = await C.ok('GET', '/my/submissions/' + sub.id); assert.equal(r.status, 'graded'); assert.equal(r.grade.score, 10); assert.equal(r.showKey, true); assert.equal((await C.call('POST', `/my/assignments/${a.id}/start`, {})).body.code, 'NO_ATTEMPTS');
  const rep = await T.ok('GET', '/reports?assignmentId=' + a.id); assert.equal(rep.rows[0].score, 10);
});
test('13. Xuất bảng điểm Excel, CSV, PDF', async () => {
  const x = await T.raw('GET', '/reports/export?format=xlsx&classId=' + st.cls); const w = new ExcelJS.Workbook(); await w.xlsx.load((await x.arrayBuffer()) as any); const rows = w.getWorksheet('Chi tiết')!; let hit = false; rows.eachRow((r) => { if (r.getCell(1).value === 'HS001' && r.getCell(4).value === 'Kiểm tra cuối kỳ') { hit = true; assert.equal(r.getCell(6).value, 7); assert.equal(r.getCell(2).value, 'Nguyễn Văn An'); } }); assert.ok(hit); assert.ok(w.getWorksheet('Bảng điểm'));
  const c = Buffer.from(await (await T.raw('GET', '/reports/export?format=csv')).arrayBuffer()); assert.equal(c.subarray(0, 3).toString('hex'), 'efbbbf'); assert.match(c.toString(), /HS001,Nguyễn Văn An/); const p = Buffer.from(await (await T.raw('GET', '/reports/export?format=pdf')).arrayBuffer()); assert.equal(p.subarray(0, 5).toString(), '%PDF-'); assert.ok(p.length > 5000); if (process.env.KEEP_PDF) (await import('node:fs')).writeFileSync(process.env.KEEP_PDF, p);
});
test('Thông báo và tổng quan', async () => { assert.equal((await T.ok('POST', '/broadcasts', { title: 'Nghỉ học', body: 'Mai nghỉ', classIds: [st.cls] })).recipients, 3); assert.equal((await A.ok('GET', '/notifications')).items[0].title, 'Nghỉ học'); await A.ok('POST', '/notifications/read', {}); const b = await T.ok('GET', '/broadcasts'); assert.equal(b[0].readCount, 1); await T.ok('DELETE', '/broadcasts/' + b[0].id); const d = await T.ok('GET', '/dashboard'); assert.equal(d.totals.students, 3); assert.ok(d.results.length > 0); assert.ok(d.activity.length > 0); const m = await A.ok('GET', '/my/dashboard'); assert.equal(m.classes[0].teacher, 'Cô Thủy'); assert.ok(m.recent.length > 0); });
test('14. Dữ liệu còn nguyên sau khi đăng xuất, đăng nhập lại; đặt lại mật khẩu và khôi phục', async () => {
  await A.ok('POST', '/auth/logout', {}); await A.ok('POST', '/auth/login', { username: 'HS001', password: 'hoc-sinh-an-1' }); assert.equal((await A.ok('GET', '/my/submissions/' + st.sub)).grade.score, 7); const p = await T.ok('POST', `/students/${st.b.id}/reset-password`, {}); assert.equal((await B.call('GET', '/my/assignments')).status, 401); await B.ok('POST', '/auth/login', { username: 'HS002', password: p.password });
  const N = new Client(h.base); assert.equal((await N.call('POST', '/auth/recover', { username: 'cothuy', code: 'AAAA', password: 'mat-khau-moi-1' })).status, 400); const r = await N.ok('POST', '/auth/recover', { username: 'cothuy', code: st.recovery, password: 'mat-khau-moi-1' }); assert.notEqual(r.recoveryCode, st.recovery); assert.equal((await T.call('GET', '/classes')).status, 401); await T.ok('POST', '/auth/login', { username: 'cothuy', password: 'mat-khau-moi-1' }); for (let i = 0; i < 8; i++) await new Client(h.base).call('POST', '/auth/login', { username: 'hs003', password: 'x' }); assert.equal((await new Client(h.base).call('POST', '/auth/login', { username: 'hs003', password: 'x' })).status, 429);
});
test('Sao lưu và khôi phục toàn bộ', async () => {
  const z = Buffer.from(await (await T.raw('GET', '/backup')).arrayBuffer()); const { restoreBackup } = await import('../server/src/backup.js'); await assert.rejects(restoreBackup(z), /đang có dữ liệu/); const n = async () => (await sql(`SELECT (SELECT count(*) FROM users) u,(SELECT count(*) FROM questions) q,(SELECT count(*) FROM student_answers) a,(SELECT sum(score) FROM grades) g,(SELECT count(*) FROM files) f`))[0]; const x = await n(); await sql('DELETE FROM student_answers'); await sql('DELETE FROM grades'); await sql(`UPDATE exams SET title='hỏng'`); await restoreBackup(z, true); assert.deepEqual(await n(), x);
  await T.ok('POST', '/auth/login', { username: 'cothuy', password: 'mat-khau-moi-1' }); assert.equal((await T.raw('GET', `/materials/${st.mat}/download`)).status, 200); assert.equal((await T.raw('GET', '/audios/' + st.audio)).status, 200); await T.ok('POST', '/classes', { name: 'Sau khôi phục', grade: 12, schoolYear: '' }); await T.ok('POST', '/broadcasts', { title: 'ok', classIds: [] });
});
test('Xoá mềm: xoá học sinh, lớp không làm mất bài làm trong database', async () => { await T.ok('DELETE', '/students/' + st.a.id); assert.equal((await A.call('POST', '/auth/login', { username: 'HS001', password: 'hoc-sinh-an-1' })).status, 403); assert.ok((await sql('SELECT count(*) AS n FROM submissions WHERE student_id=$1', [st.a.id]))[0].n > 0); await T.ok('DELETE', '/classes/' + st.cls); assert.ok(!(await T.ok('GET', '/classes')).some((c: any) => c.id === st.cls)); });
test('Trò chơi theo khối: bóng bay (từ vựng) và cho cún ăn (ngữ pháp)', async () => {
  const G = new Client(h.base); const ns = (await T.ok('POST', '/students', { classIds: [st.cls2], students: [{ code: 'HSG9', fullName: 'Học sinh trò chơi' }] })).created[0]; await G.ok('POST', '/auth/login', { username: 'HSG9', password: ns.password }); await G.ok('POST', '/auth/password', { current: ns.password, next: 'hoc-sinh-game-1' });
  const e = await T.ok('GET', '/exams/' + st.exam); await T.ok('PUT', '/exams/' + st.exam, { ...e, grade: 11, isGame: true, status: 'ready' });
  const vs = await T.ok('POST', '/vocab', { title: 'Trò chơi 11', grade: 11, visibility: 'all', classIds: [] });
  await T.ok('PUT', `/vocab/${vs.id}/words`, { words: [{ word: 'alpha', meaning: 'một' }, { word: 'beta', meaning: 'hai' }, { word: 'gamma', meaning: 'ba' }, { word: 'delta', meaning: 'bốn' }] });
  const games = await G.ok('GET', '/my/games'); const g11 = games.find((x: any) => x.grade === 11); assert.ok(g11, 'khối 11 có trò chơi'); assert.ok(g11.vocab >= 4); assert.ok(g11.grammar >= 1);
  const vw = await G.ok('GET', '/my/games/vocab?grade=11'); assert.ok(vw.words.length >= 4); assert.ok(vw.words[0].word && vw.words[0].meaning);
  const gq = await G.ok('GET', '/my/games/grammar?grade=11'); assert.ok(gq.questions.length >= 1); assert.equal(gq.questions[0].options.filter((o: any) => o.correct).length, 1, 'mỗi câu trò chơi có đúng một đáp án');
  assert.equal((await G.call('GET', '/my/games/vocab?grade=13')).status, 400, 'khối ngoài 9-12 bị từ chối');
  assert.equal((await new Client(h.base).call('GET', '/my/games')).status, 401);
  const e2 = await T.ok('GET', '/exams/' + st.exam); await T.ok('PUT', '/exams/' + st.exam, { ...e2, grade: 11, isGame: false, status: 'ready' }); assert.ok(!(await G.ok('GET', '/my/games')).some((x: any) => x.grade === 11 && x.grammar >= 1), 'tắt cờ trò chơi thì đề không còn trong trò chơi'); await T.ok('DELETE', '/vocab/' + vs.id);
});
test('Trò chơi Sắp xếp câu: tạo trực tiếp (kèm câu dịch) và học sinh chơi', async () => {
  const G2 = new Client(h.base); const ns = (await T.ok('POST', '/students', { classIds: [st.cls], students: [{ code: 'HSXP', fullName: 'HS xếp câu' }] })).created[0]; await G2.ok('POST', '/auth/login', { username: 'HSXP', password: ns.password }); await G2.ok('POST', '/auth/password', { current: ns.password, next: 'hoc-sinh-xp-1' });
  const { id } = await T.ok('POST', '/games/sentence', { grade: 10, title: 'Xếp câu test', items: [{ prompt: '', answer: 'I go to school.' }, { prompt: 'Nó là một con mèo.', answer: 'It is a cat.' }, { prompt: '', answer: 'It is / a cat.' }] });
  const g10 = (await G2.ok('GET', '/my/games')).find((x: any) => x.grade === 10); assert.ok(g10 && g10.sentence >= 3, 'khối 10 có câu sắp xếp');
  const s = await G2.ok('GET', '/my/games/sentence?grade=10'); assert.ok(s.questions.length >= 3, 'lấy được câu để chơi');
  const tr = s.questions.find((q: any) => (q.stem || '').includes('Dịch sang tiếng Anh')); assert.ok(tr && tr.sentence === 'It is a cat.', 'câu dịch giữ đề tiếng Việt và đáp án tiếng Anh');
  assert.ok(s.questions.some((q: any) => q.sentence === 'It is / a cat.'), 'giữ dấu / để xếp theo cụm');
  await T.ok('DELETE', '/exams/' + id);
});
test('Trò chơi Đồng nghĩa / Trái nghĩa: tạo từ file Word, chơi theo đúng thứ tự', async () => {
  const G4 = new Client(h.base); const ns = (await T.ok('POST', '/students', { classIds: [st.cls], students: [{ code: 'HSSA', fullName: 'HS đồng trái nghĩa' }] })).created[0]; await G4.ok('POST', '/auth/login', { username: 'HSSA', password: ns.password }); await G4.ok('POST', '/auth/password', { current: ns.password, next: 'hoc-sinh-synant-1' });
  const buf = await F.make([
    F.P('**Question 1.** Choose the SYNONYM of "happy".'), F.P('A. sad\tB. **glad**\tC. angry\tD. tired'),
    F.P('**Question 2.** Choose the ANTONYM of "happy".'), F.P('A. **sad**\tB. glad\tC. cheerful\tD. joyful'),
  ]);
  assert.equal((await T.call('POST', '/games/synant', form(await F.make([F.P('Không có câu hỏi')]), 'trong.docx', { grade: '10' }))).status, 400, 'file không có câu trắc nghiệm bị từ chối');
  const { id } = await T.ok('POST', '/games/synant', form(buf, 'Đồng nghĩa trái nghĩa.docx', { grade: '10', title: 'Syn/Ant Unit 1' }));
  const g10 = (await G4.ok('GET', '/my/games')).find((x: any) => x.grade === 10); assert.ok(g10 && g10.synant >= 2, 'khối 10 có câu đồng/trái nghĩa');
  assert.ok(!(await G4.ok('GET', '/my/games/grammar?grade=10')).questions.some((q: any) => (q.stem || '').includes('SYNONYM')), 'câu đồng/trái nghĩa không lẫn vào trò ngữ pháp');
  const sa = await G4.ok('GET', '/my/games/synant?grade=10'); assert.equal(sa.questions.length, 2);
  assert.match(sa.questions[0].stem, /SYNONYM/i); assert.match(sa.questions[1].stem, /ANTONYM/i);
  assert.equal(sa.questions[0].options.filter((o: any) => o.correct).length, 1, 'mỗi câu có đúng một đáp án');
  assert.equal(sa.questions[0].options.find((o: any) => o.correct).content.replace(/<[^>]+>/g, '').trim(), 'glad', 'nhận đúng đáp án tô đậm');
  const tv = (await T.ok('GET', '/preview/games')).find((x: any) => x.grade === 10); assert.ok(tv && tv.synant >= 2, 'giáo viên xem thử thấy trò đồng/trái nghĩa khối 10');
  assert.equal((await T.ok('GET', '/preview/games/synant?grade=10')).questions.length, 2, 'giáo viên chơi thử được');
  assert.equal((await G4.call('GET', '/preview/games')).status, 403, 'học sinh không vào được trang xem thử của giáo viên');
  await T.ok('DELETE', '/exams/' + id);
});
test('Xoá đề đang giao sẽ gỡ luôn bài đã giao cho học sinh', async () => {
  const G3 = new Client(h.base); const ns = (await T.ok('POST', '/students', { classIds: [st.cls], students: [{ code: 'HSDL', fullName: 'HS đề xoá' }] })).created[0]; await G3.ok('POST', '/auth/login', { username: 'HSDL', password: ns.password }); await G3.ok('POST', '/auth/password', { current: ns.password, next: 'hoc-sinh-dl-1' });
  const { id } = await T.ok('POST', '/exams', { title: 'Đề sẽ xoá', grade: 10 }); const qid = crypto.randomUUID();
  await T.ok('PUT', '/exams/' + id, { title: 'Đề sẽ xoá', description: '', grade: 10, maxScore: 10, status: 'ready', version: 1, sections: [], passages: [], questions: [{ id: qid, sectionId: null, passageId: null, label: '1', type: 'short_answer', skill: 'reading', stem: 'Q', acceptedAnswers: ['a'], explanation: '', points: 1, confirmed: true, options: [] }] });
  const a = await T.ok('POST', '/assignments', base({ examId: id, title: 'Giao để xoá', studentIds: [ns.id] }));
  assert.ok((await G3.ok('GET', '/my/assignments')).some((x: any) => x.id === a.id), 'học sinh thấy bài trước khi xoá');
  await T.ok('DELETE', '/exams/' + id);
  assert.ok(!(await G3.ok('GET', '/my/assignments')).some((x: any) => x.id === a.id), 'xoá đề khi đang giao thì bài của học sinh cũng bị gỡ');
});

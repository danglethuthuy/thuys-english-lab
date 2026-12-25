import test from 'node:test'; import assert from 'node:assert/strict'; import JSZip from 'jszip';
import * as F from './fixtures.js'; import { importDocx, type ImportedExam } from '../server/src/exam-import/parser.js';
const ans = (r: ImportedExam) => r.questions.map((q) => q.options.find((o) => o.correct)?.label ?? (q.accepted.join('|') || '-'));
const txt = (h: string) => h.replace(/<[^>]+>/g, '');

test('Đề "Question n.", nhiều bố cục phương án, Reading có khoảng câu, bảng đáp án cuối file', async () => {
  const r = await importDocx(await F.examKeywordWithKey());
  assert.equal(r.questions.length, 10); assert.deepEqual(ans(r), [...'CBBCBABADB']);
  assert.ok(r.questions.every((q) => q.options.length === 4 && q.answerSource === 'key'));
  assert.equal(r.passages.length, 1); assert.deepEqual(r.questions.filter((q) => q.passage === 0).map((q) => q.number), ['7', '8', '9']);
  assert.match(r.passages[0].content, /1\. This number surprised/); // số trong đoạn văn không bị hiểu nhầm là câu hỏi
  assert.equal(txt(r.questions[3].stem), 'If I ______ you, I would take a vitamin A. supplement.');
  assert.match(r.questions[0].options[0].content, /pl<u>a<\/u>ce/); assert.equal(r.questions[5].type, 'error_identification'); assert.equal(r.questions[9].skill, 'ordering');
  assert.match(r.title, /ĐỀ KIỂM TRA CUỐI HỌC KỲ I/); assert.equal(r.report.needReview, 0);
});
test('Phiếu bài tập đánh số lại theo từng Exercise, bản giáo viên có đáp án trong bài', async () => {
  const r = await importDocx(await F.teacherWorksheet()); const sec = (n: number) => r.questions.filter((q) => r.sections[q.section].title.includes(`Exercise ${n}.`));
  assert.equal(r.questions.length, 20); assert.deepEqual(sec(2).map((q) => q.accepted[0]), ['homework', 'library']);
  assert.ok(sec(2).every((q) => !/homework|library/.test(q.stem) && q.review.length > 0), 'đáp án trong câu phải được che và đánh dấu');
  assert.match(r.sections[sec(2)[0].section].instruction, /uniform/);
  assert.deepEqual(sec(3)[0].options.map((o) => txt(o.content)), ['at', 'in', 'on', 'for']); assert.ok(sec(3)[0].review.length);
  assert.deepEqual(sec(4)[0].options.map((o) => txt(o.content)), ['up', 'away']); assert.equal(sec(5)[0].type, 'error_identification'); assert.deepEqual(sec(5)[0].options.map((o) => txt(o.content)), ['have', 'brothers', 'a sister', 'the city']);
  assert.deepEqual(sec(6).map((q) => q.options.find((o) => o.correct)?.label), ['B', 'C', 'A']);
  assert.deepEqual(sec(7).map((q) => q.options.find((o) => o.correct)?.content), ['False', 'True', undefined]); assert.ok(sec(7).every((q) => q.passage !== null && !/False|True/.test(q.stem)));
  assert.deepEqual(sec(8).map((q) => q.options.find((o) => o.correct)?.label), ['A', undefined]); assert.doesNotMatch(r.passages[sec(8)[0].passage!].content, /_A_|______A/);
  assert.deepEqual(sec(9).map((q) => q.accepted[0]), ['She isn’t good at typing.', undefined, 'They have learned English since 2020.']); assert.equal(sec(10)[0].type, 'essay');
});
for (const k of ['hl', 'color', 'bold', 'labelU'] as const) test(`Đáp án bằng định dạng: ${k}`, async () => {
  const r = await importDocx(await F.formatMarked(k)); assert.deepEqual(ans(r), ['B', 'D', 'A', 'C']); assert.ok(r.questions.every((q) => q.answerSource === 'format'));
  assert.doesNotMatch(JSON.stringify(r.questions.map((q) => q.options.map((o) => o.content))), /<b>|<u>|color|yellow|FF0000/, 'định dạng lộ đáp án phải bị gỡ');
});
test('Không có đáp án: để trống, không đoán', async () => { const r = await importDocx(await F.noAnswers()); assert.deepEqual(ans(r), ['-', '-', '-']); assert.equal(r.report.missingAnswer, 3); assert.equal(r.report.ok, 0); assert.equal(r.questions[1].options.length, 3); assert.equal(r.questions[2].options.length, 4); });
test('Word tự đánh số câu và phương án', async () => { const r = await importDocx(await F.autoNumbered()); assert.deepEqual(r.questions.map((q) => q.number), ['1', '2', '3']); assert.deepEqual(ans(r), ['A', 'D', 'B']); });
test('Ảnh, bảng dữ liệu, bảng chứa phương án, đáp án và giải thích dưới câu', async () => {
  const r = await importDocx(await F.withImagesAndTables()); assert.deepEqual(ans(r), ['C', 'D', 'A']); assert.equal(r.images.size, 1); assert.match(r.passages[0].content, /<img/); assert.match(r.passages[0].content, /<table>/); assert.match(r.questions[2].stem, /<img/); assert.match(r.questions[0].explanation, /Bảng giờ/); assert.equal(txt(r.questions[1].options[3].content), 'at the front desk');
});
test('Bảng đáp án nhiều mã đề', async () => { assert.deepEqual(ans(await importDocx(await F.multiCode('102'))), ['D', 'C', 'B', 'A']); const r = await importDocx(await F.multiCode()); assert.deepEqual(ans(r), ['-', '-', '-', '-']); assert.match(r.report.notes.join(), /nhiều mã đề/); });
test('Đáp án mâu thuẫn: không tự chọn', async () => { const r = await importDocx(await F.conflicting()); assert.deepEqual(ans(r), ['A', '-', 'A']); assert.match(r.questions[1].review.join(), /Mâu thuẫn/); });
test('Cloze + phần đáp án có lời giải', async () => { const r = await importDocx(await F.cloze()); assert.deepEqual(ans(r), ['B', 'A', 'C']); assert.match(r.questions[0].explanation, /“are you”/); assert.equal(r.passages.length, 1); });
test('Đề đánh số liên tục, nhiều dạng, bảng True/False có dấu tích', async () => {
  const r = await importDocx(await F.mixedContinuous()); assert.equal(r.questions.length, 16); assert.deepEqual(r.questions.map((q) => q.number), Array.from({ length: 16 }, (_, i) => String(i + 1)));
  assert.deepEqual(ans(r).slice(9), ['A', 'B', 'My father often washes his car on Sunday.', '-', 'T', 'F', '-']); assert.equal(r.passages.length, 3);
});
test('File không hợp lệ báo lỗi rõ ràng', async () => {
  await assert.rejects(importDocx(Buffer.from('not a docx at all')), /không phải định dạng Word/); await assert.rejects(importDocx(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 1, 2])), /\.doc/);
  await assert.rejects(importDocx(Buffer.concat([Buffer.from('PK\x03\x04'), Buffer.alloc(50)])), /hỏng/); const z = new JSZip(); z.file('a.txt', 'x'); await assert.rejects(importDocx(await z.generateAsync({ type: 'nodebuffer' })), /không phải tài liệu Word/);
  const e = await importDocx(await F.make([F.P('Xin chào, đây là một lá thư.')])); assert.equal(e.questions.length, 0); assert.match(e.report.notes.join(), /Không nhận diện được câu hỏi/);
});
test('Ngân hàng câu A–C đứng trước tiêu đề, lời thoại bài nghe, phần chưa hỗ trợ được báo lại', async () => {
  const { P, T } = F; const r = await importDocx(await F.make([P('UNIT 1'), P('**Exercise 1. Write the words below into the correct column.**'), T([['**crash**', '**brother**']]), P('**Task 2: Answer the questions.**'), P('**1.** What is the result?'), P('→ '), P('Today we will discuss the changes in the roles of men and women in the family. These changes have made the roles more alike than ever before, as both now work and look after the home together every day.'), P('**A.** Not parties.'), P('**B.** Have fun!'), P('**C.** How many are you?'), P('**Exercise 3. Complete the conversation with the sentences from the box.**'), T([['Mai:', '**(1)** _____C______'], ['Hoa:', '**(2)** ____________']])]));
  assert.deepEqual(r.questions.map((q) => q.type), ['short_answer', 'matching', 'matching']); assert.equal(txt(r.questions[0].stem), 'What is the result?'); assert.equal(r.questions[1].options.find((o) => o.correct)?.label, 'C'); assert.match(r.report.unassigned.join(' '), /correct column.*crash/s); assert.match(r.report.unassigned.join(' '), /Today we will discuss/);
});

test('Đề nghe: đáp án trộn A–D với T/F, dạng dòng và dạng bảng', async () => {
  const r = await importDocx(await F.listening()); assert.deepEqual(ans(r), ['B', 'A', 'T', 'A']); assert.equal(r.report.needReview, 0); assert.equal(r.sections.length, 3); assert.equal(r.questions[0].skill, 'listening');
  const { P, T } = F; const t = await importDocx(await F.make([P('Listen and mark the sentences T (true), F (false) or NG (not given).'), ...[1, 2, 3].map((n) => P(`${n}. Statement ${n}.\t____`)), P('KEY'), T([['1', '2', '3'], ['T', 'NG', 'F']])])); assert.deepEqual(ans(t), ['T', 'NG', 'F']);
});

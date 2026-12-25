/**
 * Bộ nhận diện đề thi tiếng Anh từ các khối văn bản Word.
 *
 * Nguyên tắc: giữ nguyên nội dung gốc; không bao giờ đoán đáp án. Đáp án chỉ được lấy từ
 *  (1) bảng/dòng đáp án trong file, (2) dòng "Đáp án: X" dưới câu hỏi, (3) dấu hiệu định dạng
 *  (tô nền, đổi màu, gạch chân chữ cái, in đậm) khi đúng MỘT phương án khác các phương án còn lại,
 *  (4) đáp án được điền sẵn trong chỗ trống. Mọi chỗ không chắc chắn đều được đánh dấu để giáo viên xác nhận.
 */
import { Block, Run, Table, Cell, DocImage, runsText, sliceRuns, trimRuns, splitLines, runsHtml, blocksHtml, readDocx } from './docx.js';

export type QType = 'multiple_choice' | 'true_false' | 'matching' | 'fill_blank' | 'error_identification' | 'sentence_transformation' | 'short_answer' | 'essay';
export type Skill = 'pronunciation' | 'stress' | 'grammar' | 'vocabulary' | 'reading' | 'cloze' | 'communication' | 'ordering' | 'writing' | 'listening' | 'general';
export interface ImportedOption { label: string; content: string; correct: boolean; }
export interface ImportedQuestion {
  number: string; section: number; passage: number | null; type: QType; skill: Skill; stem: string;
  options: ImportedOption[]; accepted: string[]; explanation: string;
  /** những điều giáo viên cần kiểm tra */ review: string[];
  answerSource: 'key' | 'inline' | 'format' | null;
}
export interface ImportReport {
  total: number; ok: number; missingAnswer: number; missingOptions: number; passages: number; needReview: number;
  answersFrom: { key: number; inline: number; format: number }; notes: string[]; unassigned: string[];
}
export interface ImportedExam {
  title: string; sections: { title: string; instruction: string }[]; passages: { title: string; content: string }[];
  questions: ImportedQuestion[]; images: Map<string, DocImage>; report: ImportReport;
}

// ---------------------------------------------------------------- chuẩn hoá để so khớp (giữ nguyên độ dài)
const CYR: Record<string, string> = { А: 'A', В: 'B', С: 'C', Е: 'E', Н: 'H', а: 'a', с: 'c', е: 'e', о: 'o' };
const norm = (s: string) => s.normalize('NFC').replace(/[А-Яа-я]/g, (c) => CYR[c] ?? c).replace(/[．]/g, '.').replace(/[：]/g, ':').replace(/[）]/g, ')').replace(/[（]/g, '(').replace(/[‘’]/g, "'").replace(/[“”]/g, '"');
const words = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;
const BLANK = /_{2,}|\.{4,}|…{2,}|(?:\. ){4,}/;
const NUM_BLANK = /\(\s*(\d{1,3})\s*\)\s*(?:_{2,}|\.{3,}|…+|(?=\t))/g;

interface Line { runs: Run[]; t: string; }
const mkLine = (runs: Run[]): Line => { const r = trimRuns(runs); return { runs: r, t: norm(runsText(r)) }; };

interface Opt { letter: string; label: Run[]; content: Run[]; star: boolean; loose?: boolean; }
interface Q {
  n: number | null; label: string; kw: boolean; sec: Sec; pas: Pas | null; stem: Block[]; opts: Opt[]; accepted: string[]; prompt?: string;
  expl: Block[]; inlineAns?: string; review: string[]; type?: QType; skill?: Skill; tf?: string[]; fixedOptions?: ImportedOption[];
  bank?: Opt[]; src: ImportedQuestion['answerSource']; letterLine?: boolean; wide?: boolean;
}
interface Pas { blocks: Block[]; title: string; from?: number; to?: number; used: boolean; sec: Sec; }
interface Hint { type?: QType; skill?: Skill; reading: boolean; ng?: boolean; bank?: boolean; slash?: boolean; box?: boolean; from?: number; to?: number; }
interface Sec { titles: string[]; level: number; instr: Block[]; instrText: string; hint: Hint; qs: Q[]; bank: Opt[]; pas: Pas | null; last: number; hasContent: boolean; }

// ---------------------------------------------------------------- nhận diện từng kiểu dòng
const KW_Q = /^\s*(?:Question|Câu(?: hỏi)?|Ques|Q)\s*\.?\s*(\d{1,3})\s*(?:[.:)\]\-–]|(?=\s)|$)\s*/i;
const PLAIN_Q = /^\s*\(?(\d{1,3})\s*(?:[.)](?!\d)|\s*[:/](?=\s))\s*/;
const BARE_Q = /^\s*(\d{1,3})\s+(?=[(\[]?A\s?[.)])/;
const RANGE = /(?:from|từ|questions?|câu|blanks?|\()\s*(?:câu\s*|question\s*)?\(?(\d{1,3})\)?\s*(?:to|đến|–|-|—|through)\s*(?:câu\s*|question\s*)?\(?(\d{1,3})\)?/i;
const PART = /^\s*(?:PHẦN|PART|SECTION|PHAN|MỤC|CHỦ ĐỀ)\s+(?:[IVX]+|\d+|[A-H])\b/i;
const EXER = /^\s*(?:(?:Exercise|Ex|Task|Activity|Bài tập|Bài)\s*\.?\s*(?:[IVX]+|\d+)\b)/i;
const ROMAN = /^\s*(?:I|II|III|IV|V|VI|VII|VIII|IX|X|XI|XII|XIII|XIV|XV)\s*[.:)\-–/]\s*\S/;
const LETTER_HEAD = /^\s*[A-H]\s*[.:)\-]\s*(?=\S)([^a-z]{4,})$/;
const INSTR = new RegExp('^(?:' + [
  'mark the letter', 'read the', 'read each', 'read this', 'reading the', 'choose the', 'choose one', 'choose a', 'choose from', 'choose which', 'circle', 'pick out', 'find the', 'find one',
  'fill in', 'fill the', 'complete the', 'complete each', 'supply', 'give the', 'put the', 'rewrite', 'write the', 'write complete', 'write full', 'write a', 'write an', 'write questions', 'write true', 'make ', 'use the', 'using the', 'combine', 'reorder', 'rearrange', 'arrange', 'match', 'decide',
  'indicate', 'identify', 'listen', 'look at the', 'answer the', 'underline', 'correct the', 'finish', 'select', 'tick', 'there (?:is|are) (?:one|a) mistake', 'each sentence has', 'the following', 'which word', 'mark the',
  'chọn', 'đọc', 'điền', 'viết', 'khoanh', 'tìm', 'sắp xếp', 'nối', 'hoàn thành', 'chia', 'cho dạng', 'nghe', 'xác định', 'trả lời', 'đánh dấu', 'dựa vào',
].join('|') + ')', 'i');
const KEY_HEAD = /^\s*[-–=*_ ]*(?:BẢNG\s+)?(?:ĐÁP\s*ÁN(?:\s+(?:VÀ|&|CHI TIẾT|THAM KHẢO|ĐỀ|CÁC|PHẦN).*)?|ANSWER\s*KEYS?|ANSWERS|KEYS?|KEY\s+ANSWERS?|HƯỚNG DẪN (?:CHẤM|GIẢI).*|LỜI GIẢI.*|SUGGESTED ANSWERS?)\s*[:.]?\s*[-–=*_ ]*$/i;
const INLINE_ANS = /^\s*(?:[=\-–→>*]*\s*)?(?:Đáp án(?:\s+(?:đúng|là))?|Answer|Correct answer|Key|Ans|Chọn(?: đáp án)?)\s*(?:[:.\-–]|\s)\s*(.*)$/i;
const EXPL = /^\s*(?:Giải thích|Lời giải|Explanation|Hướng dẫn(?: giải)?|Giải|Dịch(?: nghĩa)?|Tạm dịch)\s*[:.]\s*/i;
const END = /^\s*[-–_=*. ]*(?:THE END|HẾT|HET|END OF (?:THE )?TEST)[-–_=*. ]*$/i;
const ARROW = /^\s*(?:→|➔|➢|⇒|⇨|►|=+>|-+>|>)\s*/;
const TF_END = /(?:\t|\s{2,}|\(|\[)\s*(True|False|Not given|T|F|NG|Đúng|Sai)\s*[)\]]?\s*$/i;
const LETTERS_UNDER = /^\s*\(?A\)?\s{2,}\(?B\)?\s{2,}\(?C\)?\s{2,}\(?D\)?\s*$/;
const TF_NORM = (s: string) => { const x = s.trim().toLowerCase(); return /^(t|true|đúng|đ)$/.test(x) ? 'True' : /^(f|false|sai|s)$/.test(x) ? 'False' : /^(ng|not given|not mentioned|nm)$/.test(x) ? 'Not Given' : null; };

function hintOf(s: string): Hint {
  const t = norm(s).toLowerCase(); const h: Hint = { reading: false };
  const has = (r: RegExp) => r.test(t);
  h.reading = has(/\bread(?:ing)? (?:the|this|each)|đọc (?:đoạn|bài|văn bản|thông)|(?:following|the) (?:passage|text|article|advertisement|announcement|leaflet|notice|lecture)\b(?!.*combine)|following (?:email|letter)\b|blank space in the|numbered blank/);
  if (has(/pronunciation|pronounced|different sound|underlined part differs|phát âm/)) { h.skill = 'pronunciation'; h.type = 'multiple_choice'; }
  else if (has(/stress|trọng âm/)) { h.skill = 'stress'; h.type = 'multiple_choice'; }
  else if (has(/need(?:s|ing)? correct|mistake|error|incorrect|lỗi sai/)) { h.type = 'error_identification'; h.skill = 'grammar'; }
  else if (has(/true.{0,20}false|\bt\/f\b|đúng.{0,12}sai|\(t\).*\(f\)/)) { h.type = 'true_false'; h.ng = has(/not given|\bng\b|not mentioned/); if (h.reading) h.skill = 'reading'; }
  else if (has(/\bmatch\b|nối (?:cột|câu|các)|ghép/)) { h.type = 'matching'; }
  else if (has(/arrange|reorder|sắp xếp|put (?:the )?(?:sentences|words|following).*order|correct order/)) { h.skill = 'ordering'; if (!has(/mark the letter|option|a, b, c/)) h.type = 'sentence_transformation'; }
  else if (has(/closest in meaning to (?:each|the) of the following sent|same meaning as the|best combines|combines each pair|sentence that is closest/)) { h.type = 'multiple_choice'; h.skill = 'writing'; }
  else if (has(/closest in meaning|opposite in meaning|synonym|antonym|đồng nghĩa|trái nghĩa/)) { h.skill = 'vocabulary'; h.type = 'multiple_choice'; }
  else if (has(/exchange|response to|respond|giao tiếp/)) { h.skill = 'communication'; h.type = 'multiple_choice'; }
  else if (has(/write (?:a|an) (?:short )?(?:paragraph|essay|email|e-mail|letter|passage|story|report)|write about|viết (?:một )?(?:đoạn|bài|thư)|writing about/)) { h.type = 'essay'; h.skill = 'writing'; }
  else if (has(/rewrite|second sentence|combine|write (?:complete|full|the) (?:sentence|question)|write questions|make (?:complete |full |meaningful )?sentence|same meaning|viết lại|words? \/ phrases? given|cues|correct the sentence/)) { h.type = 'sentence_transformation'; h.skill = 'writing'; }
  else if (has(/answer the (?:following )?question|trả lời/) && !has(/choose|mark the letter|a, b, c/)) h.type = 'short_answer';
  else if (has(/mark the letter|option|a, b, c|best answer|correct answer|chọn (?:đáp án|phương án|câu)/)) h.type = 'multiple_choice';
  else if (has(/correct form|verbs? in|in brackets|in the brackets|fill in|fill the|supply|complete the|complete each|give the|điền|chia (?:động|dạng)|cho dạng|suitable word|from the box|word below|preposition/)) { h.type = 'fill_blank'; }
  if (has(/choose the correct (?:word|form|verb|option|answer)s?\s*[.:]?\s*$|circle the correct (?:word|form|answer)|chọn từ đúng/)) h.slash = true;
  if (has(/(?:complete|fill).*(?:conversation|dialogue).*(?:sentence|using|from|with)|using the (?:sentences|phrases)|sentences? (?:from the box|\(a)|correct (?:sentence|response)s? (?:from|a-)|sentences given/)) h.bank = true;
  if (has(/box|below|word bank|words given|khung/)) h.box = true;
  if (h.reading && !h.skill) h.skill = has(/blank|complete the|fill|advertisement|announcement|leaflet|best fits|điền/) ? 'cloze' : 'reading';
  if (!h.skill && has(/listen|nghe/)) h.skill = 'listening';
  const r = RANGE.exec(norm(s)); if (r && +r[2] > +r[1]) { h.from = +r[1]; h.to = +r[2]; }
  return h;
}

// ---------------------------------------------------------------- tách phương án
interface Mark { letter: string; at: number; end: number; loose?: boolean }
function findMarks(t: string, used: string, atStart: boolean): Mark[] {
  const re = /([(\[*]*)\s?([A-H])\s?([.)\]:]+|[-–/](?=\s|[a-z]))\s*/g; const ms: Mark[] = []; let m: RegExpExecArray | null;
  while ((m = re.exec(t))) {
    const at = m.index, letter = m[2]; const before = t.slice(0, at + m[0].indexOf(letter)).replace(/[(\[*]+\s?$/, '');
    const ws = !before.trim() ? 'start' : /(\t|\s{2,})$/.test(before) ? 'wide' : /\s$/.test(before) ? 'one' : /[a-z?!.,;_…0-9]$/.test(before) && m[3][0] === '.' ? 'none' : null;
    if (!ws) { re.lastIndex = at + 1; continue; }
    if (used.includes(letter)) { continue; }
    const prev = ms.length ? ms[ms.length - 1].letter : null;
    const seq = prev ? letter.charCodeAt(0) === prev.charCodeAt(0) + 1 : false;
    let ok = false;
    if (!prev) ok = atStart ? ws === 'start' : letter === 'A' && ws !== 'none';
    else if (seq) ok = true;
    else if (letter > prev) ok = ws === 'wide' && /[.)]/.test(m[3]);
    else if (!atStart && letter === 'A' && ms.length === 1) { ms.length = 0; ok = ws !== 'none'; } // "Vitamin A. ... A. x B. y"
    if (ok) ms.push({ letter, at: at + (m[0].length - m[0].trimStart().length), end: at + m[0].length });
  }
  // phương án thiếu dấu chấm: "B. in the   C at   D. at the"
  for (let i = 0; i + 1 < ms.length; i++) {
    const gap = ms[i + 1].letter.charCodeAt(0) - ms[i].letter.charCodeAt(0); if (gap !== 2) continue;
    const L = String.fromCharCode(ms[i].letter.charCodeAt(0) + 1); if (used.includes(L)) continue;
    const seg = t.slice(ms[i].end, ms[i + 1].at); const x = new RegExp(`(?:\\t|\\s{1,})${L}\\s+(?=\\S)`).exec(seg);
    if (x) { const a = ms[i].end + x.index; ms.splice(i + 1, 0, { letter: L, at: a + x[0].indexOf(L), end: a + x[0].length, loose: true }); }
  }
  return ms;
}
function optsFrom(l: Line, ms: Mark[]): Opt[] {
  return ms.map((m, i) => ({ letter: m.letter, label: sliceRuns(l.runs, m.at, m.end), content: trimRuns(sliceRuns(l.runs, m.end, ms[i + 1]?.at ?? Infinity)), star: /^[(\[]*\*/.test(l.t.slice(m.at)) || /\*\s*$/.test(l.t.slice(m.end, ms[i + 1]?.at)), loose: m.loose }));
}

// ---------------------------------------------------------------- bảng
const cellText = (c: Cell): string => c.blocks.map((b) => (b.kind === 'p' ? runsText(b.runs) : b.rows.map((r) => r.map(cellText).join(' ')).join(' '))).join('\n').trim();
const cellLines = (c: Cell): Run[][] => c.blocks.flatMap((b) => (b.kind === 'p' ? splitLines(b.runs) : b.rows.flatMap((r) => r.flatMap(cellLines)))).filter((r) => runsText(r).trim());

// ---------------------------------------------------------------- đáp án
interface KeyEntry { n: number; v: string; expl?: string }
const PAIR = /(?:(?:Question|Câu)\s*)?(\d{1,3})\s*[.:)\-–=]*\s*\(?(True|False|NG|T|[A-H])\)?(?=\s*(?:$|[\t;,.|/]|\s+\(?(?:Question|Câu)?\s*\d|\d))/gi;
function pairsIn(t: string): KeyEntry[] { return [...t.matchAll(PAIR)].map((m) => ({ n: +m[1], v: m[2].toUpperCase() })); }
function tableKey(t: Table, codes: string[], notes: string[], min = 4): KeyEntry[] | null {
  const g = t.rows.map((r) => r.map((c) => norm(cellText(c)).replace(/\s+/g, ' ')));
  const flat = g.flat().filter(Boolean); if (flat.length < min) return null;
  // bảng nhiều mã đề
  const isCode = (s: string) => /^(?:mã(?: đề)?\s*)?\d{3,4}$/i.test(s);
  const codeOf = (s: string) => s.replace(/\D/g, '');
  const tr = (x: string[][]) => (x[0] ?? []).map((_, i) => x.map((r) => r[i] ?? ''));
  for (const m of [g, tr(g)]) {
    const head = m[0] ?? []; const cs = head.map((h, i) => (isCode(h) ? i : -1)).filter((i) => i >= 0);
    if (cs.length >= 2 && m.slice(1).filter((r) => /^(?:câu\s*)?\d{1,3}$/i.test(r[0] ?? '')).length >= 3) {
      const hit = cs.filter((i) => codes.includes(codeOf(head[i])));
      if (hit.length !== 1) { notes.push(`Bảng đáp án có nhiều mã đề (${cs.map((i) => codeOf(head[i])).join(', ')}) nhưng không xác định được đề này là mã nào, nên chưa gán đáp án. Hãy chọn đáp án thủ công.`); return []; }
      notes.push(`Bảng đáp án có nhiều mã đề; đã dùng cột mã ${codeOf(head[hit[0]])} theo mã ghi trong đề.`);
      return m.slice(1).flatMap((r) => { const n = /(\d{1,3})/.exec(r[0] ?? ''); const v = /^(?:[A-H]|T|NG|True|False)$/i.exec(r[hit[0]] ?? ''); return n && v ? [{ n: +n[1], v: v[0].toUpperCase() }] : []; });
    }
  }
  // ô dạng "1.A"
  const cellPairs = g.flat().flatMap((s) => pairsIn(s)); const covered = flat.filter((s) => pairsIn(s).length > 0).length;
  if (cellPairs.length >= Math.min(3, min) && covered / flat.length >= (min < 4 ? 1 : 0.7)) return cellPairs;
  // hàng số / hàng chữ xen kẽ, hoặc cột số / cột chữ
  const alt = (m: string[][]): KeyEntry[] => {
    const o: KeyEntry[] = [];
    for (let i = 0; i + 1 < m.length; i++) {
      const a = m[i], b = m[i + 1]; const num = a.filter((x) => /^(?:câu\s*)?\d{1,3}\.?$/i.test(x)).length;
      if (num >= 1 && num >= a.filter(Boolean).length - 1) { let hit = 0; const row: KeyEntry[] = []; a.forEach((x, k) => { const n = /^(?:câu\s*)?(\d{1,3})\.?$/i.exec(x); const v = /^(?:[A-H]|T|NG|True|False)$/i.exec(b[k] ?? ''); if (n && v) { row.push({ n: +n[1], v: v[0].toUpperCase() }); hit++; } }); if (hit >= Math.max(1, num - 1)) { o.push(...row); i++; } }
    }
    return o;
  };
  for (const m of [g, tr(g)]) { const o = alt(m); if (o.length >= 3 && o.length * 2 >= flat.length * 0.7) return o; }
  return null;
}

// ================================================================ PARSER
export function parseBlocks(input: Block[]): Omit<ImportedExam, 'images'> {
  const notes: string[] = []; const unassigned: string[] = []; const secs: Sec[] = []; const passages: Pas[] = []; const allQ: Q[] = [];
  const fullText = norm(blocksPlain(input));
  const codes = [...fullText.matchAll(/(?:mã đề(?:\s*thi)?|exam code|code)\s*[:.]?\s*(\d{3,4})/gi)].map((m) => m[1]);
  const kwCount = (fullText.match(/^\s*(?:Question|Câu)\s*\.?\s*\d{1,3}\s*[.:)]/gim) ?? []).length;
  const kwMode = kwCount >= 3;

  const newSec = (level: number, title?: string): Sec => { const s: Sec = { titles: title ? [title] : [], level, instr: [], instrText: '', hint: { reading: false }, qs: [], bank: [], pas: null, last: 0, hasContent: false }; secs.push(s); return s; };
  let sec = newSec(0); let q: Q | null = null; let lastN = 0;
  let pend: Block[] = []; let pendBank: Opt[] = []; let mode: 'body' | 'expl' | 'key' = 'body';
  const header: string[] = []; let started = false;
  const keyLines: (Line | KeyEntry[])[] = [];

  const plain = (b: Block[]) => blocksPlain(b).replace(/\s+/g, ' ').trim();
  const dropPend = () => { const t = plain(pend); if (t.length > 2 && !END.test(t)) unassigned.push(t.length > 400 ? t.slice(0, 400) + '…' : t); pend = []; };
  const wantsPassage = () => sec.hint.reading && !sec.qs.length;
  const full = (x: Q | null) => !!x && (x.opts.length >= 4 || !!x.letterLine || (x.opts.length === 3 && x.wide));
  const isChoice = (h: Hint) => !h.type || h.type === 'multiple_choice' || h.type === 'error_identification';

  function openPassage(blocks: Block[], inferred = false) {
    const texts = blocks.map((b) => plain([b]).replace(/\uFFFC/g, '')); const first = texts.findIndex(Boolean);
    const title = first >= 0 && blocks.length - first > 1 && texts[first].length < 90 && !/[.,;:?!]$/.test(texts[first]) ? texts[first] : '';
    const p: Pas = { blocks, title, from: sec.hint.from, to: sec.hint.to, used: false, sec }; passages.push(p); sec.pas = p; sec.hasContent = true;
    if (inferred) notes.push(`Đoạn văn "${plain(blocks).slice(0, 60)}…" không có câu lệnh Reading đi kèm; hệ thống tạm gắn với các câu hỏi phía sau. Hãy kiểm tra.`);
  }
  function heading(l: Line, level: number) {
    flushSection(level === 4);
    // Bảng từ / ngân hàng câu đặt ngay trước tiêu đề thì thuộc về phần sắp tới
    const h = hintOf(l.t); const carry = pend.length && pend.every((b) => b.kind === 't') ? pend : []; if (!carry.length) dropPend(); pend = [];
    const empty = !sec.qs.length && !sec.hasContent;
    if (empty && (level > sec.level || (level === 4 && sec.level >= 3 && !sec.hint.type))) {
      if (level === 4) sec.instr.push({ kind: 'p', runs: l.runs }); else sec.titles.push(l.t.trim());
    } else if (empty) { const lost = [...sec.titles, plain(sec.instr)].join(' ').trim(); if (sec.level >= 3 && lost) unassigned.push(lost.slice(0, 400)); sec.titles = level === 4 ? [] : [l.t.trim()]; sec.instr = level === 4 ? [{ kind: 'p', runs: l.runs }] : []; sec.instrText = ''; sec.hint = { reading: false }; }
    else { sec = newSec(level, level === 4 ? undefined : l.t.trim()); if (level === 4) sec.instr.push({ kind: 'p', runs: l.runs }); }
    sec.level = level; sec.instrText += ' ' + l.t; const merged = hintOf(sec.instrText); sec.hint = { ...merged, ...Object.fromEntries(Object.entries(h).filter(([, v]) => v)) } as Hint;
    if (carry.length) sec.instr.push(...carry); if (pendBank.length >= 3) { sec.bank = pendBank; } pendBank = [];
    q = null; mode = 'body'; started = true;
  }
  /** kết thúc một phần: tạo câu hỏi cho đoạn có chỗ trống đánh số nhưng không có câu hỏi, và bài viết luận */
  function flushSection(joining = false) {
    if (pendBank.length >= 3 && !sec.bank.length && sec.hint.bank) { sec.bank = pendBank; pendBank = []; }
    if (!sec.pas && !sec.qs.length && pend.length && (sec.hint.bank || sec.hint.reading) && (plain(pend).length >= 220 || /\(\s*\d+\s*\)\s*[_….\t]/.test(norm(blocksPlain(pend))))) { openPassage(pend); pend = []; }
    if (sec.pas && !sec.qs.length) blanksToQuestions(sec.pas);
    if (!joining && sec.hint.type === 'essay' && !sec.qs.length) {
      const stem = [...(sec.pas ? sec.pas.blocks : []), ...pend]; if (sec.pas) passages.splice(passages.indexOf(sec.pas), 1);
      const x = makeQ(null, '', false); x.type = 'essay'; x.stem = stem.length ? stem : sec.instr; sec.pas = null; pend = []; x.pas = null;
    }
  }
  function blanksToQuestions(p: Pas) {
    const found: { n: number; ans?: string }[] = [];
    const visit = (bs: Block[]) => { for (const b of bs) { if (b.kind === 't') { b.rows.forEach((r) => r.forEach((c) => visit(c.blocks))); continue; }
      let t = norm(runsText(b.runs)); const re = /\(\s*(\d{1,3})\s*\)([\s_.…]*)(?:([A-H])([\s_.…]*))?/g; let m: RegExpExecArray | null; const cuts: [number, number][] = [];
      while ((m = re.exec(t))) { const lead = m[2] ?? '', tail = m[4] ?? ''; const ansOk = m[3] && /[_….]{2}/.test(lead) && /[_….]{2}|^\s*$/.test(tail);
        if (ansOk) { found.push({ n: +m[1], ans: m[3] }); const a = m.index + m[0].indexOf(')') + 1 + lead.length; cuts.push([a, a + 1]); } else if (/_{2,}|\.{3,}|…|\t/.test(lead)) found.push({ n: +m[1] }); re.lastIndex = m.index + Math.max(m[0].length - (m[3] && !ansOk ? 1 + tail.length : 0), 3); }
      for (const [a, z] of cuts.reverse()) b.runs = [...sliceRuns(b.runs, 0, a), { t: '__' }, ...sliceRuns(b.runs, z)];
    } };
    visit(p.blocks); if (!found.length) return;
    const bank = sec.bank;
    for (const f of found) { const x = makeQ(f.n, String(f.n), false); x.pas = p; p.used = true; x.stem = [{ kind: 'p', runs: [{ t: `Chỗ trống (${f.n})` }] }];
      if (bank.length) { x.type = 'matching'; x.bank = bank; if (f.ans) { x.inlineAns = f.ans; x.src = 'inline'; } }
      else { x.type = 'fill_blank'; if (f.ans) { x.inlineAns = f.ans; x.src = 'inline'; } x.review.push('Câu được tạo từ chỗ trống đánh số trong đoạn văn; hãy kiểm tra.'); } }
  }
  function makeQ(n: number | null, label: string, kw: boolean): Q {
    const x: Q = { n, label, kw, sec, pas: null, stem: [], opts: [], accepted: [], expl: [], review: [], src: null };
    sec.qs.push(x); allQ.push(x); started = true; if (n !== null) { sec.last = n; lastN = n; } return x;
  }
  function startQ(n: number, label: string, kw: boolean, rest: Line) {
    if (pendBank.length >= 3 && !sec.bank.length) { sec.bank = pendBank; pendBank = []; }
    const note: string[] = [];
    if (pend.length) {
      const t = plain(pend); const isTbl = pend.some((b) => b.kind === 't'); const hasImg = JSON.stringify(pend).includes('"img"');
      if (wantsPassage() || (t.length >= 220 && sec.hint.type !== 'sentence_transformation')) openPassage(pend, !wantsPassage());
      else if (!sec.qs.length) sec.instr.push(...pend);
      else if (isTbl || hasImg) { note.push('Có hình ảnh/bảng đứng trước câu này; hãy kiểm tra xem có đúng thuộc câu này không.'); const x = makeQ(n, label, kw); x.stem.push(...pend); q = x; pend = []; finishStart(x, rest, note); return; }
      else dropPend();
      pend = [];
    }
    const prev = sec.last;
    if (prev && n > prev + 1 && !(sec.hint.from === n)) notes.push(`Số câu nhảy từ ${prev} sang ${n}: có thể thiếu câu hoặc một câu chưa được nhận diện.`);
    const x = makeQ(n, label, kw); q = x; finishStart(x, rest, note);
  }
  function finishStart(x: Q, rest: Line, note: string[]) {
    x.review.push(...note); const p = sec.pas; if (p) { x.pas = p; p.used = true; } else if (x.n !== null) { const r = passages.find((y) => y.from && y.to && x.n! >= y.from && x.n! <= y.to && y.sec === sec); if (r) { x.pas = r; r.used = true; } }
    mode = 'body'; if (rest.t) stemLine(x, rest, true);
  }
  /** xử lý phần nội dung nằm ngay trên dòng câu hỏi hoặc dòng tiếp theo của câu dẫn */
  function stemLine(x: Q, l: Line, first: boolean) {
    const h = sec.hint;
    // (A) (B) (C) (D) đánh dấu trong câu tìm lỗi sai
    if (h.type === 'error_identification' && /\(A\).+\(B\).+\(C\)/.test(l.t) && !/^\s*\(?A/.test(l.t)) { const ms = findMarks(l.t, '', false); if (ms.length >= 3) { x.stem.push({ kind: 'p', runs: l.runs }); x.opts = optsFrom(l, ms).map((o) => { const u = o.content.filter((r) => r.u); return { ...o, content: u.length ? u.slice(0, contiguous(o.content)) : sliceRuns(o.content, 0, (/^\S+/.exec(runsText(o.content)) ?? [''])[0].length) }; }); x.wide = true; return; } }
    if (isChoice(h) || h.type === undefined || h.type === 'fill_blank') {
      const start = findMarks(l.t, '', true); if (start.length && start[0].letter === 'A' && (start.length >= 2 || first)) { x.opts.push(...optsFrom(l, start)); x.wide = start.length >= 3; return; }
      const ms = findMarks(l.t, '', false); if (ms.length >= 3) { const s = trimRuns(sliceRuns(l.runs, 0, ms[0].at)); if (s.length) x.stem.push({ kind: 'p', runs: s }); x.opts.push(...optsFrom(l, ms)); x.wide = true; return; }
    }
    if (h.type === 'true_false') {
      const m = TF_END.exec(l.t); if (m && l.t.length - m[0].length > 5) { const v = TF_NORM(m[1]); if (v) { x.inlineAns = v; x.src = 'inline'; l = { runs: trimRuns(sliceRuns(l.runs, 0, m.index)), t: l.t.slice(0, m.index).trim() }; } }
      else { const e = /[\s\t]*(?:_{2,}|\.{4,}|…+|\(\s*\)|☐)+\s*$/.exec(l.t); if (e) l = { runs: trimRuns(sliceRuns(l.runs, 0, e.index)), t: l.t.slice(0, e.index).trim() }; }
    }
    if (l.t) x.stem.push({ kind: 'p', runs: l.runs });
  }
  const contiguous = (rs: Run[]) => { let i = 0; const u = rs.filter((r) => r.u); while (i < u.length) i++; return i || 1; };

  function addOptions(x: Q, l: Line, ms: Mark[]) { x.opts.push(...optsFrom(l, ms)); if (ms.length >= 3) x.wide = true; mode = 'body'; }

  function onLine(l: Line): void {
    if (!l.t) return;
    if (mode === 'key') { keyLines.push(l); return; }
    if (END.test(l.t)) { return; }
    if (allQ.length && l.t.length <= 90 && KEY_HEAD.test(l.t)) { flushSection(); dropPend(); mode = 'key'; q = null; return; }
    // dòng đáp án rời "1.A 2.B 3.C 4.D" không có tiêu đề
    const ps = pairsIn(l.t); if (allQ.length && ps.length >= 4 && ps.map((p) => `${p.n}${p.v}`).join('').length / l.t.replace(/[^A-Za-z0-9]/g, '').length > 0.8) { keyLines.push(ps); return; }
    if (q) {
      const ex = EXPL.exec(l.t); if (ex) { mode = 'expl'; q.expl.push({ kind: 'p', runs: l.runs }); return; }
      const a = INLINE_ANS.exec(l.t);
      if (a && (/[:.\-–]\s*/.test(l.t.slice(0, l.t.length - a[1].length)) || /^[A-H]\b\.?\s*$/.test(a[1])) && (q.opts.length || !isChoice(sec.hint) || /đáp án|answer|key/i.test(l.t.slice(0, 14)))) {
        const L = /^\(?([A-H])(?:[\s.):,;–-]|$)/.exec(a[1]); if (q.opts.length && L) { setInline(q, L[1]); const rest = a[1].slice(L[0].length).trim(); if (rest && words(rest) > 3) q.expl.push({ kind: 'p', runs: [{ t: runsText(l.runs).slice(-rest.length) }] }); mode = 'expl'; return; }
        if (!q.opts.length && a[1].trim() && !BLANK.test(a[1])) { setInline(q, runsText(l.runs).slice(-a[1].length).trim()); return; } if (!a[1].trim() || BLANK.test(a[1])) return;
      }
    }
    // tiêu đề phần
    const range = /^\s*(?:Questions?|Câu)\s*\(?\d{1,3}\)?\s*(?:to|đến|–|-|—)\s*(?:câu\s*)?\d{1,3}/i.test(l.t);
    const kw = KW_Q.exec(l.t);
    const nextOpt = q && !full(q) ? String.fromCharCode(65 + q.opts.length) : null;
    if (range) return heading(l, INSTR.test(l.t.replace(/^[^.:]*[.:]\s*/, '')) ? 4 : 3);
    if (PART.test(l.t) && l.t.length < 200) return heading(l, 1);
    if (EXER.test(l.t)) return heading(l, 3);
    if (ROMAN.test(l.t) && !(nextOpt && l.t.trim()[0] === nextOpt) && l.t.length < 400 && (INSTR.test(l.t.replace(/^\s*[IVX]+\s*[.:)\-–/]\s*/, '')) || isBold(l.runs) || /^[^a-z]+$/.test(l.t))) return heading(l, 2);
    if (LETTER_HEAD.test(l.t) && !(nextOpt === l.t.trim()[0] && q!.opts.length > 0) && !(nextOpt === 'A' && l.t.trim()[0] === 'A' && !isBold(l.runs))) return heading(l, 2);
    if (kw) { const n = +kw[1]; return startQ(n, kw[1], true, mkLine(sliceRuns(l.runs, kw[0].length))); }
    if (INSTR.test(l.t) && l.t.length < 700 && (!q || full(q) || mode === 'expl' || !isChoice(sec.hint) || isBold(l.runs)) && looksInstruction(l)) return heading(l, 4);
    // câu hỏi chỉ có số
    const pm = PLAIN_Q.exec(l.t) ?? BARE_Q.exec(l.t);
    if (pm && !(/^\s*\(/.test(l.t) && BLANK.test(l.t.slice(pm[0].length, pm[0].length + 6))) && plainOk(+pm[1], l)) return startQ(+pm[1], pm[1], false, mkLine(sliceRuns(l.runs, pm[0].length)));
    // các chữ A B C D nằm dưới từ gạch chân
    if (q && !q.opts.length && LETTERS_UNDER.test(l.t.replace(/\t/g, '   '))) { q.letterLine = true; q.stem.push({ kind: 'p', runs: l.runs }); return; }
    // phương án
    if (q && mode !== 'expl' && !q.type) {
      const used = q.opts.map((o) => o.letter).join(''); const ms = findMarks(l.t, used, true);
      const openType = ['short_answer', 'true_false', 'sentence_transformation', 'essay'].includes(sec.hint.type ?? '') && !used && ms.length < 2;
      if (ms.length && !openType && !full(q) && (ms[0].letter === 'A' ? !used : used.length > 0)) { const next = String.fromCharCode(65 + used.length); if (ms[0].letter !== next && !used.includes(next) && !(ms[0].letter === 'B' && used === 'AC')) q.review.push(`Phương án nhảy từ ${used.slice(-1)} sang ${ms[0].letter}.`); return addOptions(q, l, ms); }
      if (ms.length && used.length >= 4 && used.length < 8 && ms[0].letter === String.fromCharCode(65 + used.length)) return addOptions(q, l, ms);
    }
    const bm = findMarks(l.t, pendBank.map((o) => o.letter).join(''), true);
    if (bm.length && (!q || full(q) || !isChoice(sec.hint) || sec.hint.bank) && (pendBank.length ? bm[0].letter === String.fromCharCode(65 + pendBank.length) : bm[0].letter === 'A') && !(sec.hint.reading && !sec.hint.bank && sec.pas === null && pend.length === 0 && !sec.qs.length && false)) {
      if (!pendBank.length && bm[0].letter === 'A' && bm.length >= 2 && q && full(q) && isChoice(sec.hint)) { // câu không có số thứ tự
        const x = makeQ(null, '', false); x.stem = pend; pend = []; x.pas = sec.pas; x.review.push('Câu hỏi không có số thứ tự; hãy kiểm tra câu dẫn.'); q = x; return addOptions(x, l, bm); }
      pendBank.push(...optsFrom(l, bm)); return;
    }
    if (mode === 'expl' && q) { q.expl.push({ kind: 'p', runs: l.runs }); return; }
    textLine(l);
  }
  const isBold = (rs: Run[]) => { const t = rs.filter((r) => r.t.trim() && !r.img); const n = t.reduce((a, r) => a + r.t.length, 0); return n > 0 && t.filter((r) => r.b).reduce((a, r) => a + r.t.length, 0) / n > 0.6; };
  const looksInstruction = (l: Line) => isBold(l.runs) || /(?:following|each|sentences?|questions?|words?|passage|text|brackets|blanks?|correct|đoạn|câu|từ|đáp án|phương án|A, B|below|given|box)/i.test(l.t);
  function plainOk(n: number, l: Line): boolean {
    const h = sec.hint; if (kwMode && !h.type && !h.reading) return false;
    if (kwMode && sec.qs.some((x) => x.kw)) return false;
    if (kwMode && h.reading && !sec.qs.length && !(h.from === n)) return false;
    if (n === 0) return false;
    const { last } = sec; const exp = last ? last + 1 : null;
    if (exp !== null) return n === exp || (n > exp && n <= exp + 3 && (!q || full(q) || !isChoice(h)));
    if (h.from !== undefined) return n === h.from;
    if (n === 1 || n === lastN + 1) return started || findMarks(l.t, '', false).length >= 3 || !!l.t;
    return h.type !== undefined && n <= lastN + 5 && n > lastN;
  }
  function setInline(x: Q, v: string) { if (x.inlineAns && x.inlineAns !== v) x.review.push('Trong câu có nhiều đáp án khác nhau.'); x.inlineAns = v; x.src = 'inline'; }

  function textLine(l: Line) {
    const hasImg = l.runs.some((r) => r.img); const block: Block = { kind: 'p', runs: l.runs };
    if (!started && !allQ.length) { header.push(l.t.replace(/\uFFFC/g, '').trim()); if (hasImg) pend.push(block); else if (l.t.length > 220) pend.push(block); return; }
    if (!q) { if (/^[A-H]$/.test(l.t)) return; pend.push(block); if (sec.hint.reading || sec.hint.bank || l.t.length > 200) sec.hasContent = true; maybeBlankPassage(); return; }
    const h = sec.hint; const t = h.type;
    if (ARROW.test(l.t) || (t === 'sentence_transformation' && q.stem.length && !q.opts.length && !hasImg)) return answerLine(q, l);
    if (t === 'true_false' && !q.opts.length) { const v = TF_NORM(l.t); if (v) return setInline(q, v); if (/^[_.…\s]+$/.test(l.t)) return; }
    if (q.opts.length && !runsText(q.opts[q.opts.length - 1].content).trim() && pend.length === 0) { q.opts[q.opts.length - 1].content = l.runs; return; } // chữ cái ở một ô, nội dung ở ô kế bên
    if (q.opts.length && !full(q)) { // phương án bị xuống dòng
      if (hasImg && l.t.replace(/\uFFFC/g, '').trim() === '') { pend.push(block); return; }
      const o = q.opts[q.opts.length - 1]; o.content.push({ t: ' ' }, ...l.runs); if (!q.review.some((r) => r.startsWith('Phương án bị'))) q.review.push('Phương án bị ngắt dòng hoặc thiếu phương án; hãy kiểm tra.'); return;
    }
    if (full(q) || (pend.length && q.stem.length && !q.opts.length && !isChoice(h)) || (q.stem.length >= 1 && l.t.length > (isChoice(h) ? 260 : 160))) { pend.push(block); return; }
    if (/^[_.…\s\t]+$/.test(l.t)) return;
    if (!isChoice(h) && q.stem.length && t !== 'short_answer' && !BLANK.test(l.t) && l.t.length < 40 && t !== 'fill_blank') { pend.push(block); return; }
    if (t === 'short_answer' && q.stem.length && !/\?$/.test(l.t)) return answerLine(q, l);
    q.stem.push(block);
  }
  /** đoạn hội thoại có chỗ trống (1)___ kèm ngân hàng câu A–F */
  function maybeBlankPassage() { /* đoạn sẽ được chốt ở flushSection */ }
  function answerLine(x: Q, l: Line) {
    const m = ARROW.exec(l.t); const runs = m ? sliceRuns(l.runs, m[0].length) : l.runs; const raw = norm(runsText(runs));
    const body = raw.replace(/[\s_.…\t]+$/, (s) => (/^[.]\s*$/.test(s) ? '.' : '')).trim(); if (!body) return;
    const cut = raw.trimEnd(); const trailing = /(?:_{2,}|\.{4,}|…{2,}|\t)\s*$/.test(raw) || BLANK.test(cut);
    const src = trimRuns(runs); let boldLen = 0; for (const r of src) { if (r.b || !r.t.trim()) boldLen += r.t.length; else break; }
    const total = runsText(src).length; const full = /[.?!]$/.test(body) || words(body) >= 5;
    if (trailing) { x.prompt = body.replace(BLANK, ' … ').trim().replace(/(?<!…)$/, ' …'); return; }
    if (boldLen > 0 && boldLen < total && src.some((r) => r.t.trim() && !r.b)) { x.prompt = runsText(src).slice(0, boldLen).trim() + ' …'; x.inlineAns = runsText(src).trim(); x.src = 'inline'; x.review.push('Đáp án được lấy từ dòng trả lời có sẵn dưới câu hỏi; hãy xác nhận.'); return; }
    if (m && full) { if (x.inlineAns) x.inlineAns += ' ' + runsText(src).trim(); else { x.inlineAns = runsText(src).trim(); x.src = 'inline'; x.review.push('Đáp án được lấy từ dòng trả lời có sẵn dưới câu hỏi; hãy xác nhận.'); } return; }
    if (m) { x.prompt = body + ' …'; return; }
    if (x.inlineAns && x.src === 'inline' && !/[.?!]$/.test(x.inlineAns)) { x.inlineAns += ' ' + runsText(src).trim(); return; }
    x.stem.push({ kind: 'p', runs: src });
  }

  function onTable(t: Table): void {
    const cells = t.rows.flat(); const texts = cells.map((c) => norm(cellText(c))); const non = texts.filter(Boolean);
    const img = JSON.stringify(t).includes('"img"');
    if (!non.length && !img) return;
    if (mode === 'key') { const k = tableKey(t, codes, notes); if (k) keyLines.push(k); else for (const c of cells) for (const l of cellLines(c)) keyLines.push(mkLine(l)); return; }
    if (!started && !allQ.length && t.rows.length <= 4 && non.join(' ').length < 900 && !non.some((s) => KW_Q.test(s) || /^A\s*[.)]/.test(s))) { header.push(...cells.flatMap((c) => cellLines(c).map((r) => norm(runsText(r)).trim()))); return; }
    if (allQ.length) { const k = tableKey(t, codes, notes, sec.hint.type === 'matching' && sec.qs.length ? 2 : 4); if (k) { if (k.length && sec.hint.type === 'matching' && sec.qs.length) k.forEach((e) => { const x = sec.qs.find((y) => y.n === e.n); if (x) setInline(x, e.v); }); else keyLines.push(k); return; } }
    // bảng True / False
    const head = t.rows[0].map((c) => TF_NORM(cellText(c)));
    if (head.filter(Boolean).length >= 2) {
      for (const r of t.rows.slice(1)) {
        const s = r.find((_, i) => !head[i]); const st = s && mkLine(cellLines(s).flatMap((x, i) => (i ? [{ t: ' ' }, ...x] : x))); if (!st?.t) continue;
        let m = PLAIN_Q.exec(st.t); let body = st; if (!m) { const alt = r.map((c, i) => (!head[i] ? cellText(c) : '')).filter(Boolean); if (alt.length > 1 && /^\d+\.?$/.test(alt[0])) { m = [alt[0], alt[0].replace('.', '')] as any; body = mkLine(cellLines(r.filter((_, i) => !head[i])[1])[0] ?? []); } }
        else body = mkLine(sliceRuns(st.runs, m[0].length));
        const n = m ? +m[1] : sec.last + 1; const x = makeQ(n, String(n), false); x.pas = sec.pas; if (sec.pas) sec.pas.used = true; x.type = 'true_false'; x.tf = head.filter(Boolean) as string[]; x.stem = [{ kind: 'p', runs: body.runs }];
        const ticks = r.map((c, i) => (head[i] && /[✓✔√xX☑]/.test(cellText(c)) ? head[i]! : null)).filter(Boolean) as string[]; if (ticks.length === 1) setInline(x, ticks[0]);
      }
      q = null; return;
    }
    // bảng nối cột
    const cols = Math.max(...t.rows.map((r) => r.length));
    if (cols >= 2 && (sec.hint.type === 'matching' || !sec.hint.type)) {
      const colLines = (i: number) => t.rows.flatMap((r) => (r[i] ? cellLines(r[i]) : [])).map(mkLine);
      for (let a = 0; a < cols; a++) for (let b = a + 1; b < cols; b++) {
        const L = colLines(a).filter((l) => PLAIN_Q.test(l.t)); const R = colLines(b).filter((l) => /^\s*[A-Za-z]\s*[.)]\s*\S/.test(l.t));
        if (L.length >= 2 && R.length >= L.length && (sec.hint.type === 'matching' || L.length >= 3) && !R.every((l) => findMarks(l.t, '', true).length >= 2)) {
          const bank = R.map((l) => { const m = /^\s*([A-Za-z])\s*[.)]\s*/.exec(l.t)!; return { letter: m[1].toUpperCase(), label: [], content: sliceRuns(l.runs, m[0].length), star: false } as Opt; });
          if (new Set(bank.map((x) => x.letter)).size !== bank.length) continue;
          for (const l of L) { const m = PLAIN_Q.exec(l.t)!; const x = makeQ(+m[1], m[1], false); x.type = 'matching'; x.bank = bank; x.stem = [{ kind: 'p', runs: sliceRuns(l.runs, m[0].length) }]; }
          q = null; return;
        }
      }
    }
    // bảng chứa câu hỏi / phương án → đọc như văn bản thường
    const lines = cells.flatMap(cellLines).map(mkLine);
    const optLike = lines.filter((l) => findMarks(l.t, '', true).length).length; const qLike = lines.filter((l) => KW_Q.test(l.t) || (PLAIN_Q.test(l.t) && !NUM_BLANK.test(l.t))).length; NUM_BLANK.lastIndex = 0;
    if ((optLike >= 2 && optLike + qLike >= lines.length * 0.5) || (qLike >= 1 && optLike >= 1) || (qLike >= 2 && lines.length >= qLike && sec.hint.type && sec.hint.type !== 'matching' && qLike >= lines.length * 0.5)) {
      // hàng "chỉ chữ cái" rồi nội dung ở ô kế bên: | A | go | B | goes |
      for (const r of t.rows) { const cs = r.map((c) => cellLines(c)); for (let i = 0; i < cs.length; i++) for (const l of cs[i]) onLine(mkLine(l)); } return;
    }
    // đoạn văn / hội thoại nằm trong bảng
    const longText = non.join(' ').length;
    if (q && !full(q) && !q.opts.length && isChoice(sec.hint)) { q.stem.push(t); return; }
    if ((sec.hint.reading || sec.hint.bank) && !sec.qs.length) { pend.push(t); sec.hasContent = true; q = null; return; }
    if (t.rows.length === 1 && cols === 1 && longText > 250 && sec.qs.length === 0) { pend.push(...cells[0].blocks); return; }
    if (!sec.qs.length && !q && longText < 600) { if (sec.instrText && sec.hint.box) sec.instr.push(t); else pend.push(t); return; }
    pend.push(t);
  }

  // ---- chạy
  for (let bi = 0; bi < input.length; bi++) {
    const b = input[bi];
    if (b.kind === 't') onTable(b);
    else for (const r of splitLines(b.runs)) onLine(mkLine(r));
    // trước khi vào câu hỏi đầu tiên của phần Reading, các dòng chờ là đoạn văn
  }
  const closing = pend; if ((sec.hint.bank || sec.hint.reading) && !sec.qs.length && closing.length) { openPassage(closing); pend = []; }
  flushSection(); dropPend(); if (pendBank.length) unassigned.push(...pendBank.map((o) => `${o.letter}. ${runsText(o.content)}`));

  // ---------------------------------------------------------------- hậu xử lý
  // Bỏ những "câu hỏi" chỉ là mục đánh số của phần lý thuyết
  let qs = allQ.filter((x) => {
    if (x.kw || x.type || x.opts.length || x.letterLine || x.inlineAns || x.sec.hint.type || x.sec.hint.slash) return true;
    if (x.stem.some((b) => BLANK.test(norm(plain([b]))))) return true;
    unassigned.push(`${x.label ? x.label + '. ' : ''}${plain(x.stem)}`.slice(0, 300)); return false;
  });
  const keyHints = keyEntries(keyLines);

  // phương án dùng chữ thường a. b. c. d.
  for (const x of qs) {
    if (x.opts.length || x.type || !isChoice(x.sec.hint)) continue;
    const at = x.stem.map((b) => (b.kind === 'p' ? /^\s*\(?([a-h])\s*[.)]\s*/.exec(norm(runsText(b.runs))) : null)); const i = at.findIndex((m) => m?.[1] === 'a'); const tail = at.slice(i);
    if (i < 0 || tail.length < 3 || !tail.every((m, k) => m?.[1] === 'abcdefgh'[k])) continue;
    x.opts = x.stem.splice(i).map((b, k) => { const rs = (b as { runs: Run[] }).runs, z = tail[k]![0].length; return { letter: 'ABCDEFGH'[k], label: sliceRuns(rs, 0, z), content: trimRuns(sliceRuns(rs, z)), star: false }; });
    x.wide = true; x.review.push('Phương án trong file dùng chữ thường a, b, c, d; hãy kiểm tra.');
  }

  // ngân hàng câu cho phần matching không có bảng
  for (const x of qs) {
    const h = x.sec.hint;
    if (x.type) continue;
    if (x.opts.length || x.letterLine) x.type = h.type === 'error_identification' ? 'error_identification' : 'multiple_choice';
    else if (x.sec.bank.length >= 3 && (h.bank || h.type === 'matching')) { x.type = 'matching'; x.bank = x.sec.bank; }
    else x.type = h.type ?? (x.kw && !x.stem.some((b) => BLANK.test(plain([b]))) ? 'multiple_choice' : 'fill_blank');
  }
  for (const x of qs) {
    if (x.type === 'error_identification' && x.opts.length < 3) underlinesToOptions(x);
    if (!x.opts.length && x.sec.hint.slash && (x.type === 'multiple_choice' || x.type === 'fill_blank')) slashToOptions(x);
    if (x.type === 'fill_blank') { inlineFill(x); }
    if (x.type === 'multiple_choice' && !x.opts.length && !x.kw && x.stem.some((b) => BLANK.test(norm(plain([b])))) && !x.sec.qs.some((y) => y.opts.length)) x.type = 'fill_blank';
  }
  // --- đáp án theo định dạng
  const mc = qs.filter((x) => x.opts.length >= 2); const sigOf = new Map<Q, { sig: string; letter: string }[]>(); const count: Record<string, number> = {};
  for (const x of mc) { const s = signals(x.opts); sigOf.set(x, s); s.forEach((y) => (count[y.sig] = (count[y.sig] ?? 0) + 1)); }
  const trusted = (s: string) => (count[s] ?? 0) >= Math.max(2, mc.length * 0.3) || (mc.length <= 3 && (count[s] ?? 0) >= mc.length);
  const fmtAns = new Map<Q, { letter: string; sure: boolean; sig: string }>();
  for (const x of mc) { const ss = sigOf.get(x)!; if (!ss.length) continue; const pick = ss.filter((s) => trusted(s.sig)); const use = pick.length ? pick : ss; const L = new Set(use.map((s) => s.letter)); if (L.size === 1) fmtAns.set(x, { letter: use[0].letter, sure: pick.length > 0, sig: use[0].sig }); else x.review.push(`Có nhiều dấu hiệu đáp án khác nhau trong file (${[...L].join(', ')}); hãy chọn đáp án đúng.`); }
  const SIG: Record<string, string> = { star: 'dấu *', hl: 'tô nền', color: 'màu chữ', labelU: 'gạch chân chữ cái', u: 'gạch chân', b: 'in đậm', labelB: 'in đậm chữ cái' };
  // --- gán bảng đáp án
  assignKey(qs, keyHints, notes);

  const out: ImportedQuestion[] = []; const secIdx = new Map<Sec, number>(); const pasIdx = new Map<Pas, number>();
  const outSecs: ImportedExam['sections'] = []; const outPas: ImportedExam['passages'] = [];
  for (const x of qs) {
    if (!secIdx.has(x.sec)) { secIdx.set(x.sec, outSecs.length); outSecs.push({ title: x.sec.titles.join(' – '), instruction: blocksHtml(x.sec.instr) }); }
    if (x.pas && !pasIdx.has(x.pas)) { pasIdx.set(x.pas, outPas.length); outPas.push({ title: x.pas.title, content: blocksHtml(x.pas.title && plain([x.pas.blocks[0]]) === x.pas.title ? x.pas.blocks.slice(1) : x.pas.blocks) }); }
    const fa = fmtAns.get(x); const type = x.type!; const review = [...x.review]; let options: ImportedOption[] = []; let accepted: string[] = []; let src = x.src; let ans = x.inlineAns;
    if (fa) {
      if (ans && /^[A-H]$/.test(ans) && ans !== fa.letter && fa.sure) { review.push(`Mâu thuẫn: ${src === 'key' ? 'bảng đáp án' : 'dòng đáp án'} ghi ${ans} nhưng ${SIG[fa.sig]} trong đề chỉ ${fa.letter}. Chưa chọn đáp án.`); ans = undefined; src = null; }
      else if (!ans) { ans = fa.letter; src = 'format'; if (!fa.sure) review.push(`Chỉ một vài câu có phương án được ${SIG[fa.sig]}; hãy xác nhận ${fa.letter} là đáp án.`); }
    }
    if (x.opts.length) {
      const sorted = [...x.opts].sort((a, b) => a.letter.localeCompare(b.letter)); const dropB = fa?.sig === 'b' || fa?.sig === 'labelB', dropU = fa?.sig === 'u' || fa?.sig === 'labelU';
      options = sorted.map((o) => ({ label: o.letter, content: runsHtml(cleanStar(o.content), { b: dropB && allBold(o.content), u: dropU && allU(o.content) }).trim(), correct: ans === o.letter }));
      if (sorted.some((o) => o.loose)) review.push('Có phương án thiếu dấu chấm sau chữ cái; hãy kiểm tra cách tách phương án.');
      if (ans && !options.some((o) => o.correct)) { review.push(`Đáp án ${ans} không có trong các phương án.`); src = null; }
      const L = sorted.map((o) => o.letter).join(''); if (L !== 'ABCDEFGH'.slice(0, L.length)) review.push(`Thiếu hoặc trùng phương án (chỉ thấy ${L.split('').join(', ')}).`);
      if (options.some((o) => !o.content) && type !== 'error_identification') review.push('Có phương án trống.');
    } else if (type === 'true_false') { const tf = x.tf ?? (x.sec.hint.ng ? ['True', 'False', 'Not Given'] : ['True', 'False']); const v = ans ? TF_NORM(ans) : null; options = tf.map((s) => ({ label: s === 'Not Given' ? 'NG' : s[0], content: s, correct: v === s })); if (ans && !v) { review.push(`Không hiểu đáp án "${ans}".`); src = null; } }
    else if (type === 'matching') { options = (x.bank ?? []).map((o) => ({ label: o.letter, content: runsHtml(o.content).trim(), correct: ans?.toUpperCase() === o.letter })); if (ans && !options.some((o) => o.correct)) { src = null; if (options.length) review.push(`Đáp án "${ans}" không khớp ngân hàng lựa chọn.`); } if (!options.length) review.push('Không tìm thấy cột/ngân hàng lựa chọn để nối.'); }
    else if (type !== 'essay' && type !== 'multiple_choice' && type !== 'error_identification') accepted = ans ? splitAccepted(ans) : [];
    let stem = blocksHtml(x.stem); if (x.prompt) stem += `<p>→ ${esc2(x.prompt)}</p>`;
    if (!stem.trim() && options.length && !['pronunciation', 'stress', 'cloze'].includes(x.sec.hint.skill ?? '') && !x.pas) review.push('Câu dẫn trống; hãy kiểm tra.');
    if (type === 'fill_blank' && !x.pas && !BLANK.test(stem) && !review.some((r) => r.includes('chỗ trống'))) review.push('Không thấy chỗ trống trong câu; nếu đáp án đã nằm sẵn trong câu, hãy sửa lại để không lộ đáp án.');
    const need = type === 'multiple_choice' || type === 'error_identification'; if (need && options.length < 2) review.push('Không nhận diện được phương án.');
    let skill: Skill = x.skill ?? x.sec.hint.skill ?? (x.pas ? 'reading' : 'general');
    if (skill === 'general') skill = guessSkill(x, stem, options); if (skill === 'reading' && x.pas && !stem.replace(/<[^>]+>/g, '').trim() && options.length) skill = 'cloze';
    out.push({ number: x.label, section: secIdx.get(x.sec)!, passage: x.pas ? pasIdx.get(x.pas)! : null, type, skill, stem, options, accepted, explanation: blocksHtml(x.expl), review: [...new Set(review)], answerSource: options.some((o) => o.correct) || accepted.length ? src : null });
  }
  for (const p of passages) if (!pasIdx.has(p)) { const t = plain(p.blocks); if (t) unassigned.push('(Đoạn văn chưa gắn với câu hỏi nào) ' + t.slice(0, 300) + (t.length > 300 ? '…' : '')); }
  // số phương án bất thường so với cả đề
  const cnt: Record<number, number> = {}; out.filter((x) => x.type === 'multiple_choice').forEach((x) => (cnt[x.options.length] = (cnt[x.options.length] ?? 0) + 1)); const usual = +(Object.entries(cnt).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 4);
  let missingOptions = 0; for (const x of out) if (['multiple_choice', 'error_identification', 'matching'].includes(x.type) && !/<b>[^<]+ \/ [^<]+<\/b>/.test(x.stem) && (x.options.length < 2 || (x.type === 'multiple_choice' && x.options.length < Math.min(usual, 4)))) { missingOptions++; if (!x.review.some((r) => /phương án/i.test(r))) x.review.push(`Chỉ có ${x.options.length} phương án, các câu khác có ${usual}.`); }
  const dup = new Map<string, number>(); out.forEach((x) => { const k = x.section + '|' + x.number; if (x.number) dup.set(k, (dup.get(k) ?? 0) + 1); }); out.forEach((x) => { if ((dup.get(x.section + '|' + x.number) ?? 0) > 1) x.review.push(`Số câu ${x.number} bị trùng trong cùng một phần.`); });
  const hasAns = (x: ImportedQuestion) => x.options.some((o) => o.correct) || x.accepted.length > 0; const missingAnswer = out.filter((x) => x.type !== 'essay' && !hasAns(x)).length;
  const from = (s: string) => out.filter((x) => x.answerSource === s).length;
  const title = pickTitle(header);
  if (!out.length) notes.push('Không nhận diện được câu hỏi nào trong file.');
  return {
    title, sections: outSecs, passages: outPas, questions: out,
    report: { total: out.length, ok: out.filter((x) => !x.review.length && (hasAns(x) || x.type === 'essay')).length, missingAnswer, missingOptions, passages: outPas.length, needReview: out.filter((x) => x.review.length).length, answersFrom: { key: from('key'), inline: from('inline'), format: from('format') }, notes: [...new Set(notes)], unassigned: unassigned.map((s) => s.replace(/\uFFFC/g, '[hình]').trim()).filter((s) => s.length > 2) },
  };

  // ================================================================ hàm phụ
  function underlinesToOptions(x: Q) {
    const line = x.stem.find((b) => b.kind === 'p' && b.runs.some((r) => r.u && r.t.trim())) as { kind: 'p'; runs: Run[] } | undefined;
    const segs: Run[][] = []; if (line) { let cur: Run[] | null = null; for (const r of line.runs) { if (r.u && r.t.trim()) { if (!cur) segs.push((cur = [])); cur.push(r); } else if (!(r.u && cur)) cur = null; } }
    if (x.letterLine) x.stem = x.stem.filter((b) => !(b.kind === 'p' && LETTERS_UNDER.test(norm(runsText(b.runs)).replace(/\t/g, '   '))));
    if (segs.length === 4 || segs.length === 3) x.opts = segs.map((s, i) => ({ letter: 'ABCD'[i], label: [], content: s.map((r) => ({ t: r.t, i: r.i })), star: false }));
    else if (x.letterLine || line) { x.opts = 'ABCD'.split('').map((l) => ({ letter: l, label: [], content: [], star: false })); x.review.push('Không xác định được 4 phần gạch chân ứng với A, B, C, D; hãy nhập nội dung từng phương án.'); }
  }
  function slashToOptions(x: Q) {
    const p = x.stem.find((b) => b.kind === 'p' && /\S\s*\/\s*\S/.test(runsText(b.runs))) as { kind: 'p'; runs: Run[] } | undefined; if (!p) return;
    const t = runsText(p.runs); const at = t.indexOf('/'); let a = 0, z = t.length; let pos = 0; const mark = p.runs.map((r) => { const s = pos; pos += r.t.length; return { s, e: pos, m: !!(r.b || r.u || r.color || r.hl) || r.t === '/' || !r.t.trim(), r }; });
    const i = mark.findIndex((m) => at >= m.s && at < m.e); const hasM = mark.some((m, k) => Math.abs(k - i) <= 2 && (m.r.b || m.r.u || m.r.color || m.r.hl));
    if (hasM) { let l = i, r = i; const ok = (k: number) => mark[k] && (mark[k].m || mark[k].r.t.trim() === '/'); while (ok(l - 1)) l--; while (ok(r + 1)) r++; a = mark[l].s; z = mark[r].e; if (!mark[i].m) { a = t.slice(0, at).search(/\S+\s*$/); z = at + 1 + (/^\s*\S+/.exec(t.slice(at + 1))?.[0].length ?? 0); } }
    else { a = t.slice(0, at).search(/\S+\s*$/); z = at + 1 + (/^\s*[^\s,.?!]+/.exec(t.slice(at + 1))?.[0].length ?? 0); }
    const seg = sliceRuns(p.runs, a, z); const st = runsText(seg); const parts: Run[][] = []; let s = 0; st.split('/').forEach((w) => { parts.push(trimRuns(sliceRuns(seg, s, s + w.length))); s += w.length + 1; });
    const good = parts.filter((w) => runsText(w).trim()); if (good.length < 2 || good.length > 5) return;
    x.opts = good.map((w, k) => ({ letter: 'ABCDE'[k], label: [], content: w, star: false })); x.type = 'multiple_choice'; x.wide = true;
    const lead = /^\s*/.exec(st)![0].length, tail = /\s*$/.exec(st)![0].length;
    p.runs = [...sliceRuns(p.runs, 0, a + lead), { t: runsText(good.flatMap((w, k) => (k ? [{ t: ' / ' }, ...w] : w))), b: true }, ...sliceRuns(p.runs, z - tail)]; // xoá màu đáp án khỏi câu dẫn
    if (!hasM) x.review.push('Phương án được tách theo dấu "/"; hãy kiểm tra ranh giới các lựa chọn.');
  }
  /** Bản giáo viên: đáp án in đậm / đổi màu ngay trong câu → trả lại chỗ trống và giữ đáp án */
  function inlineFill(x: Q) {
    if (x.inlineAns || x.pas) return; const p = x.stem.find((b) => b.kind === 'p') as { kind: 'p'; runs: Run[] } | undefined; if (!p || BLANK.test(norm(runsText(p.runs)))) return;
    const mk = (f: (r: Run) => boolean) => { const g: { a: number; z: number; t: string }[] = []; let pos = 0; for (const r of p.runs) { const l = g[g.length - 1]; if (f(r) && r.t.trim() && !r.img) { if (l && !runsText(sliceRuns(p.runs, l.z, pos)).trim()) { l.z = pos + r.t.length; } else g.push({ a: pos, z: pos + r.t.length, t: '' }); } pos += r.t.length; } return g; };
    for (const f of [(r: Run) => !!(r.color || r.hl), (r: Run) => !!r.b, (r: Run) => !!r.u]) {
      const g = mk(f); if (!g.length || g.length > 3) continue; const T = runsText(p.runs); if (g[0].z - g[0].a > T.length * 0.7) continue;
      const ans = g.map((s) => T.slice(s.a, s.z).trim());
      for (const s of g.reverse()) { const raw = T.slice(s.a, s.z); const l = raw.length - raw.trimStart().length, r = raw.length - raw.trimEnd().length; p.runs = [...sliceRuns(p.runs, 0, s.a + l), { t: '_______' }, ...sliceRuns(p.runs, s.z - r)]; }
      x.inlineAns = ans.join(' ; '); x.src = 'inline'; x.review.push(`Đáp án "${ans.join(' … ')}" được in nổi ngay trong câu; hệ thống đã thay bằng chỗ trống. Hãy xác nhận.`); return;
    }
  }
}

function blocksPlain(bs: Block[]): string { return bs.map((b) => (b.kind === 'p' ? runsText(b.runs) : b.rows.map((r) => r.map((c) => blocksPlain(c.blocks)).join(' | ')).join('\n'))).join('\n'); }
const esc2 = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const cover = (rs: Run[], f: (r: Run) => boolean) => { const t = rs.filter((r) => r.t.trim() && !r.img); const n = t.reduce((a, r) => a + r.t.trim().length, 0); return n ? t.filter(f).reduce((a, r) => a + r.t.trim().length, 0) / n : 0; };
const allBold = (rs: Run[]) => cover(rs, (r) => !!r.b) >= 0.8; const allU = (rs: Run[]) => cover(rs, (r) => !!r.u) >= 0.8;
const cleanStar = (rs: Run[]) => { const t = runsText(rs); return /\*\s*$/.test(t) ? trimRuns(sliceRuns(rs, 0, t.lastIndexOf('*'))) : rs; };
/** dấu hiệu định dạng mà đúng một phương án có */
function signals(opts: Opt[]): { sig: string; letter: string }[] {
  const tests: [string, (o: Opt) => boolean][] = [
    ['star', (o) => o.star], ['hl', (o) => cover([...o.label, ...o.content], (r) => !!r.hl) >= 0.5], ['color', (o) => cover([...o.label, ...o.content], (r) => !!r.color) >= 0.5 || cover(o.label, (r) => !!r.color) >= 0.5],
    ['labelU', (o) => cover(o.label, (r) => !!r.u) >= 0.5], ['u', (o) => allU(o.content)], ['b', (o) => allBold(o.content)], ['labelB', (o) => cover(o.label, (r) => !!r.b) >= 0.5],
  ];
  const res: { sig: string; letter: string }[] = [];
  for (const [sig, f] of tests) { const hit = opts.filter(f); if (hit.length === 1 && opts.length >= 2) res.push({ sig, letter: hit[0].letter }); }
  // màu khác nhau giữa các phương án (ví dụ tất cả xanh, riêng đáp án đỏ)
  const col = opts.map((o) => o.content.find((r) => r.t.trim())?.color ?? ''); if (!res.some((r) => r.sig === 'color')) for (const c of new Set(col)) if (c && col.filter((y) => y === c).length === 1 && new Set(col).size === 2 && opts.length > 2) res.push({ sig: 'color', letter: opts[col.indexOf(c)].letter });
  return res;
}
function splitAccepted(s: string): string[] { return [...new Set(s.split(/\s*(?:\|\||\|| \/ | hoặc | or: )\s*/).map((x) => x.trim()).filter(Boolean))]; }
function keyEntries(lines: (Line | KeyEntry[])[]): KeyEntry[] {
  const o: KeyEntry[] = []; let cur: KeyEntry | null = null;
  for (const l of lines) {
    if (Array.isArray(l)) { o.push(...l); cur = null; continue; }
    const t = l.t; const ps = pairsIn(t); const alnum = t.replace(/(?:Question|Câu|Đáp án|Answer|Key)/gi, '').replace(/[^A-Za-zÀ-ỹ0-9]/g, '').length;
    if (ps.length && ps.map((p) => `${p.n}${p.v}`).join('').length / Math.max(alnum, 1) > 0.75) { o.push(...ps); cur = null; continue; }
    const range = /^\s*(\d{1,3})\s*[-–]\s*(\d{1,3})\s*[:.]?\s+([A-H][A-H\s,]*)$/.exec(t); if (range) { const L = range[3].replace(/[^A-H]/g, ''); if (L.length === +range[2] - +range[1] + 1) { [...L].forEach((v, i) => o.push({ n: +range[1] + i, v })); continue; } }
    const m = /^\s*(?:(?:Question|Câu)\s*)?(\d{1,3})\s*[.:)\-–]\s*(.*)$/i.exec(t);
    if (m) {
      const rest = norm(runsText(l.runs)).slice(-m[2].length || Infinity).trim(); const orig = m[2] ? runsText(l.runs).slice(-m[2].length).trim() : ''; const L = /^(?:(?:Đáp án|Chọn|Answer|Key|ĐA)\s*(?:đúng|là)?\s*[:.]?\s*)?\(?([A-H])(?:\)|\.|:|;|,|\s*[-–]|\s*$|\s+(?=\(|=>|→|Giải|Vì|Because|Kiến|Ta))/i.exec(rest);
      if (L && /^[A-H]$/.test(L[1])) { cur = { n: +m[1], v: L[1], expl: orig.slice(L[0].length).replace(/^[\s.:–-]+/, '') || undefined }; o.push(cur); }
      else if (rest) { cur = { n: +m[1], v: orig }; o.push(cur); } else { cur = { n: +m[1], v: '' }; o.push(cur); }
      continue;
    }
    const late = /(?:^|\b)(?:Đáp án|Chọn|Answer|Key)\s*(?:đúng|là)?\s*(?:đáp án\s*)?[:.]?\s*([A-H])\b/i.exec(t); if (late && cur) { if (!/^[A-H]$/.test(cur.v)) { cur.expl = [cur.v, cur.expl].filter(Boolean).join(' '); cur.v = late[1].toUpperCase(); } else if (cur.v !== late[1].toUpperCase()) cur.v += '?'; continue; }
    if (cur && !PART.test(t) && !EXER.test(t) && !ROMAN.test(t) && !INSTR.test(t)) cur.expl = [cur.expl, runsText(l.runs)].filter(Boolean).join('\n'); else cur = null;
  }
  return o.filter((e) => e.v);
}
function assignKey(qs: Q[], key: KeyEntry[], notes: string[]) {
  if (!key.length) return;
  const runsOf = <T,>(xs: T[], n: (x: T) => number | null) => { const g: T[][] = []; let last = Infinity; for (const x of xs) { const v = n(x); if (v === null) continue; if (v <= last) g.push([]); g[g.length - 1].push(x); last = v; } return g; };
  const kg = runsOf(key, (e) => e.n); const inOrder = runsOf(qs, (x) => x.n); const groups = inOrder;
  const put = (x: Q, e: KeyEntry) => {
    const letter = /^[A-H]$/.test(e.v); if (/^[A-H]\?$/.test(e.v)) { x.review.push('Phần đáp án ghi hai đáp án khác nhau cho câu này.'); return; }
    if (e.expl) x.expl.push(...e.expl.split('\n').map((t) => ({ kind: 'p' as const, runs: [{ t }] })));
    if (x.opts.length && !letter) { const hit = x.opts.filter((o) => norm(runsText(o.content)).trim().toLowerCase() === e.v.trim().toLowerCase().replace(/[.]$/, '')); if (hit.length === 1) e = { ...e, v: hit[0].letter }; else { x.review.push(`Không khớp được đáp án "${e.v.slice(0, 60)}" với phương án nào.`); return; } }
    if (x.inlineAns && x.src === 'inline' && x.inlineAns !== e.v) { x.review.push(`Đáp án trong câu ("${x.inlineAns}") khác bảng đáp án cuối file ("${e.v}"); đang dùng bảng đáp án. Hãy xác nhận.`); }
    x.inlineAns = e.v; x.src = 'key';
  };
  if (kg.length === 1 && groups.length > 1) {
    const by = new Map<number, Q[]>(); qs.forEach((x) => { if (x.n !== null) by.set(x.n, [...(by.get(x.n) ?? []), x]); }); let amb = 0;
    for (const e of kg[0]) { const c = by.get(e.n) ?? []; if (c.length === 1) put(c[0], e); else if (c.length > 1) amb++; }
    if (amb) notes.push(`Bảng đáp án chỉ đánh số một lượt nhưng đề đánh số lại theo từng phần, nên ${amb} đáp án chưa gán được. Hãy chọn đáp án cho các câu bị trùng số.`); return;
  }
  if (kg.length !== groups.length) notes.push(`Phần đáp án có ${kg.length} nhóm số, đề có ${groups.length} nhóm; chỉ gán đáp án cho những nhóm khớp chắc chắn. Hãy đối chiếu kỹ.`);
  const same = kg.length === groups.length; const usedG = new Set<number>();
  kg.forEach((g, i) => {
    let t = same ? i : -1; if (!same) { const f = groups.map((q2, k) => ({ k, ok: !usedG.has(k) && q2.length === g.length && q2.every((x, j) => x.n === g[j].n) })).filter((y) => y.ok); if (f.length === 1) t = f[0].k; }
    if (t < 0) return; usedG.add(t); for (const e of g) { const x = groups[t].find((y) => y.n === e.n); if (x) put(x, e); }
  });
}
function guessSkill(x: Q, stem: string, options: ImportedOption[]): Skill {
  const t = stem.replace(/<[^>]+>/g, '').toLowerCase(); if (x.type === 'error_identification') return 'grammar'; if (x.type === 'sentence_transformation' || x.type === 'essay') return 'writing';
  if (options.length >= 3 && options.every((o) => /^\s*[a-h]\s*(?:[-–]\s*[a-h]\s*)+$/i.test(o.content.replace(/<[^>]+>/g, '')))) return 'ordering';
  if (/closest in meaning|opposite in meaning/.test(t)) return 'vocabulary'; return 'general';
}
function pickTitle(h: string[]): string {
  const c = h.map((s) => s.replace(/\s+/g, ' ').trim()).filter((s) => s && s.length < 160); const best = c.find((s) => /^(?:ĐỀ|KỲ|KÌ|BÀI)\s+(?:THI|KIỂM|KHẢO|ÔN|MINH|LUYỆN|THAM|SỐ|TẬP)/i.test(s)) ?? c.find((s) => /ĐỀ|KIỂM TRA|\bTEST\b|\bEXAM|PRACTICE|UNIT\s*\d/i.test(s));
  if (!best) return c.find((s) => words(s) >= 2) ?? ''; const i = c.indexOf(best); const next = c[i + 1]; return next && /môn|english|tiếng anh|năm học|lớp|khối|unit/i.test(next) && next.length < 80 && !/thời gian|họ/i.test(next) ? `${best} – ${next}` : best;
}
export async function importDocx(buf: Buffer): Promise<ImportedExam> { const d = await readDocx(buf); return { ...parseBlocks(d.blocks), images: d.images }; }

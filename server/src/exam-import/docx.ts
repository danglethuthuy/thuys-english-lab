/**
 * Đọc file .docx thành các khối (đoạn văn, bảng) và giữ lại những định dạng có ý nghĩa
 * với đề thi: đậm, nghiêng, gạch chân, màu chữ, tô nền, đánh số tự động, ảnh, bảng.
 */
import JSZip from 'jszip';
import { DOMParser } from '@xmldom/xmldom';

export interface Run {
  t: string;
  b?: boolean; i?: boolean; u?: boolean;
  va?: 'sup' | 'sub';
  /** màu chữ khác đen, dạng hex viết hoa */
  color?: string;
  /** tô nền / highlight */
  hl?: string;
  img?: string;
  /** nhãn do Word tự đánh số */
  auto?: boolean;
}
export interface Para { kind: 'p'; runs: Run[]; }
export interface Cell { blocks: Block[]; span: number; }
export interface Table { kind: 't'; rows: Cell[][]; }
export type Block = Para | Table;
export interface DocImage { name: string; mime: string; data: Buffer; displayable: boolean; }
export interface ParsedDocx { blocks: Block[]; images: Map<string, DocImage>; }

export class DocxError extends Error {}

const MAX_UNCOMPRESSED = 200 * 1024 * 1024;
const MIME: Record<string, string> = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', bmp: 'image/bmp',
  emf: 'image/x-emf', wmf: 'image/x-wmf', tif: 'image/tiff', tiff: 'image/tiff',
};
const DISPLAYABLE = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/bmp']);

type El = any;
const kids = (e: El): El[] => { const o: El[] = []; for (let c = e?.firstChild; c; c = c.nextSibling) if (c.nodeType === 1) o.push(c); return o; };
const child = (e: El, n: string): El | undefined => kids(e).find((c) => c.nodeName === n);
const val = (e: El | undefined, a = 'w:val'): string | undefined => (e?.hasAttribute?.(a) ? e.getAttribute(a) : undefined);
const onOff = (e: El | undefined): boolean | undefined => (e ? !['0', 'false', 'off', 'none'].includes(val(e) ?? 'true') : undefined);

interface Fmt { b?: boolean; i?: boolean; u?: boolean; color?: string | null; hl?: string | null; va?: 'sup' | 'sub' | null; hidden?: boolean; }

function isDark(hex: string) {
  const n = parseInt(hex, 16);
  if (Number.isNaN(n)) return true;
  const r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  return Math.max(r, g, b) < 70 && Math.max(r, g, b) - Math.min(r, g, b) < 40;
}
function readFmt(rPr: El | undefined): Fmt {
  const f: Fmt = {};
  if (!rPr) return f;
  const b = onOff(child(rPr, 'w:b')); if (b !== undefined) f.b = b;
  const i = onOff(child(rPr, 'w:i')); if (i !== undefined) f.i = i;
  const u = child(rPr, 'w:u'); if (u) f.u = (val(u) ?? 'single') !== 'none';
  const c = child(rPr, 'w:color');
  if (c) { const v = (val(c) ?? 'auto').toUpperCase(); f.color = v === 'AUTO' || isDark(v) ? null : v; }
  const h = child(rPr, 'w:highlight'), s = child(rPr, 'w:shd');
  if (h) { const v = val(h) ?? 'none'; f.hl = v === 'none' || v === 'white' ? null : v; }
  else if (s) { const v = (val(s, 'w:fill') ?? 'auto').toUpperCase(); f.hl = v === 'AUTO' || v === 'FFFFFF' ? null : v; }
  const va = val(child(rPr, 'w:vertAlign')); if (va) f.va = va === 'superscript' ? 'sup' : va === 'subscript' ? 'sub' : null;
  if (onOff(child(rPr, 'w:vanish'))) f.hidden = true;
  return f;
}

const WINGDINGS: Record<string, string> = {
  F0E0: '→', F0E8: '→', F0F0: '→', F0D8: '→', F0DC: '→', F0C6: '→', F046: '→', F0FC: '✓', F0FE: '✓', F052: '✓',
  F0FB: '✗', F0FD: '✗', F06F: '☐', F0A8: '☐', F071: '☐', F0A7: '•', F0B7: '•', F076: '•', F04A: '☺',
};

function fmtNumber(n: number, f: string): string {
  const alpha = (x: number) => { const c = String.fromCharCode(65 + ((x - 1) % 26)); return c.repeat(Math.floor((x - 1) / 26) + 1); };
  const roman = (x: number) => {
    let s = ''; for (const [v, r] of [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']] as [number, string][]) while (x >= v) { s += r; x -= v; }
    return s;
  };
  switch (f) {
    case 'upperLetter': return alpha(n);
    case 'lowerLetter': return alpha(n).toLowerCase();
    case 'upperRoman': return roman(n);
    case 'lowerRoman': return roman(n).toLowerCase();
    case 'decimalZero': return String(n).padStart(2, '0');
    case 'none': return '';
    default: return String(n);
  }
}

export async function readDocx(buf: Buffer): Promise<ParsedDocx> {
  if (buf.length < 4) throw new DocxError('File rỗng hoặc bị hỏng.');
  if (buf[0] === 0xd0 && buf[1] === 0xcf) throw new DocxError('Đây là file Word đời cũ (.doc) hoặc file có đặt mật khẩu. Hãy mở bằng Word, chọn "Save As" → "Word Document (.docx)" rồi tải lên lại.');
  if (buf[0] !== 0x50 || buf[1] !== 0x4b) throw new DocxError('File không phải định dạng Word .docx hợp lệ.');
  let zip: JSZip;
  try { zip = await JSZip.loadAsync(buf); } catch { throw new DocxError('Không mở được file. File .docx có thể đã bị hỏng, hãy lưu lại từ Word rồi thử lại.'); }
  let total = 0;
  zip.forEach((_p, f) => { total += (f as any)._data?.uncompressedSize ?? 0; });
  if (total > MAX_UNCOMPRESSED) throw new DocxError('Nội dung file quá lớn để xử lý.');
  const text = async (p: string) => { const f = zip.file(p); return f ? f.async('string') : undefined; };
  const xml = async (p: string) => {
    const s = await text(p); if (!s) return undefined;
    try { return new DOMParser({ onError: (lvl: string, m: string) => { if (lvl === 'fatalError') throw new Error(m); } } as any).parseFromString(s, 'text/xml').documentElement as El; }
    catch { throw new DocxError('Cấu trúc bên trong file Word bị lỗi, không đọc được.'); }
  };
  const doc = await xml('word/document.xml');
  const body = doc && child(doc, 'w:body');
  if (!body) throw new DocxError('File không phải tài liệu Word (không tìm thấy nội dung văn bản).');

  // --- quan hệ & ảnh
  const rels = new Map<string, string>();
  for (const r of kids(await xml('word/_rels/document.xml.rels'))) if (r.getAttribute('TargetMode') !== 'External') rels.set(r.getAttribute('Id'), r.getAttribute('Target'));
  const images = new Map<string, DocImage>();
  const imageOf = async (rid: string | undefined) => {
    const target = rid && rels.get(rid); if (!target) return undefined;
    const path = target.startsWith('/') ? target.slice(1) : 'word/' + target.replace(/^\.\//, '');
    if (!images.has(path)) {
      const f = zip.file(path); if (!f) return undefined;
      const mime = MIME[path.split('.').pop()!.toLowerCase()]; if (!mime) return undefined;
      images.set(path, { name: path.split('/').pop()!, mime, data: await f.async('nodebuffer'), displayable: DISPLAYABLE.has(mime) });
    }
    return path;
  };

  // --- styles
  const styles = new Map<string, { based?: string; fmt: Fmt; numPr?: { id?: string; lvl?: string } }>();
  let defaultPara: string | undefined;
  for (const s of kids(await xml('word/styles.xml'))) if (s.nodeName === 'w:style') {
    const id = s.getAttribute('w:styleId'); const np = child(child(s, 'w:pPr'), 'w:numPr');
    styles.set(id, { based: val(child(s, 'w:basedOn')), fmt: readFmt(child(s, 'w:rPr')), numPr: np && { id: val(child(np, 'w:numId')), lvl: val(child(np, 'w:ilvl')) } });
    if (s.getAttribute('w:type') === 'paragraph' && s.getAttribute('w:default') === '1') defaultPara = id;
  }
  const styleFmt = (id: string | undefined, depth = 0): Fmt => { const s = id ? styles.get(id) : undefined; return !s || depth > 12 ? {} : { ...styleFmt(s.based, depth + 1), ...s.fmt }; };
  const styleNum = (id: string | undefined, depth = 0): { id?: string; lvl?: string } | undefined => { const s = id ? styles.get(id) : undefined; return !s || depth > 12 ? undefined : s.numPr ?? styleNum(s.based, depth + 1); };

  // --- đánh số tự động
  interface Lvl { fmt: string; text: string; start: number; f: Fmt }
  const abstracts = new Map<string, Map<number, Lvl>>();
  const nums = new Map<string, { abs: string; over: Map<number, { start?: number; lvl?: Lvl }> }>();
  const readLvl = (l: El): Lvl => ({ fmt: val(child(l, 'w:numFmt')) ?? 'decimal', text: val(child(l, 'w:lvlText')) ?? '', start: Number(val(child(l, 'w:start')) ?? 1), f: readFmt(child(l, 'w:rPr')) });
  for (const n of kids(await xml('word/numbering.xml'))) {
    if (n.nodeName === 'w:abstractNum') {
      const m = new Map<number, Lvl>(); for (const l of kids(n)) if (l.nodeName === 'w:lvl') m.set(Number(l.getAttribute('w:ilvl')), readLvl(l));
      abstracts.set(n.getAttribute('w:abstractNumId'), m);
    } else if (n.nodeName === 'w:num') {
      const over = new Map<number, { start?: number; lvl?: Lvl }>();
      for (const o of kids(n)) if (o.nodeName === 'w:lvlOverride') { const so = val(child(o, 'w:startOverride')); const l = child(o, 'w:lvl'); over.set(Number(o.getAttribute('w:ilvl')), { start: so ? Number(so) : undefined, lvl: l && readLvl(l) }); }
      nums.set(n.getAttribute('w:numId'), { abs: val(child(n, 'w:abstractNumId'))!, over });
    }
  }
  const counters = new Map<string, number[]>(); const seenNum = new Set<string>();
  const numberLabel = (numId: string, lvl: number): { text: string; f: Fmt } | undefined => {
    const num = nums.get(numId); const abs = num && abstracts.get(num.abs); if (!num || !abs) return undefined;
    const L = (l: number) => num.over.get(l)?.lvl ?? abs.get(l); const me = L(lvl); if (!me) return undefined;
    if (me.fmt === 'bullet') return { text: '-', f: {} };
    const c = counters.get(num.abs) ?? []; counters.set(num.abs, c);
    if (!seenNum.has(numId)) { seenNum.add(numId); num.over.forEach((o, l) => { if (o.start !== undefined) c[l] = o.start - 1; }); }
    for (let l = 0; l < lvl; l++) if (c[l] === undefined) c[l] = L(l)?.start ?? 1;
    c[lvl] = c[lvl] === undefined ? me.start : c[lvl] + 1; c.length = lvl + 1;
    return { text: me.text.replace(/%(\d)/g, (_m, d) => { const l = Number(d) - 1; return fmtNumber(c[l] ?? L(l)?.start ?? 1, L(l)?.fmt ?? 'decimal'); }), f: me.f };
  };

  const toRun = (t: string, f: Fmt, extra: Partial<Run> = {}): Run => {
    const r: Run = { t, ...extra }; if (f.b) r.b = true; if (f.i) r.i = true; if (f.u) r.u = true; if (f.va) r.va = f.va; if (f.color) r.color = f.color; if (f.hl) r.hl = f.hl; return r;
  };
  const pickAlt = (e: El) => child(e, 'mc:Choice') ?? child(e, 'mc:Fallback');

  async function readPara(p: El, cellHl: string | undefined): Promise<Block[]> {
    const pPr = child(p, 'w:pPr'); const pStyle = val(child(pPr, 'w:pStyle')) ?? defaultPara; const base = styleFmt(pStyle);
    const runs: Run[] = []; const boxed: Block[] = [];
    const pShd = child(pPr, 'w:shd'); const pf = (val(pShd, 'w:fill') ?? 'auto').toUpperCase();
    const bg = pf !== 'AUTO' && pf !== 'FFFFFF' ? pf : cellHl;
    if (bg && base.hl === undefined) base.hl = bg;
    const np = child(pPr, 'w:numPr'); const sn = styleNum(pStyle);
    const numId = val(child(np, 'w:numId')) ?? sn?.id;
    if (numId && numId !== '0') {
      const lab = numberLabel(numId, Number(val(child(np, 'w:ilvl')) ?? sn?.lvl ?? 0));
      if (lab?.text) runs.push(toRun(lab.text + ' ', { ...base, ...readFmt(child(pPr, 'w:rPr')), ...lab.f }, { auto: true }));
    }
    let instr = 0;
    const drawing = async (e: El) => {
      // ảnh và hộp văn bản nằm trong hình vẽ
      const walk = async (x: El): Promise<void> => {
        for (const c of kids(x)) {
          if (c.nodeName === 'a:blip') { const k = await imageOf(val(c, 'r:embed')); if (k) runs.push({ t: '\uFFFC', img: k }); }
          else if (c.nodeName === 'v:imagedata') { const k = await imageOf(val(c, 'r:id')); if (k) runs.push({ t: '\uFFFC', img: k }); }
          else if (c.nodeName === 'w:txbxContent') boxed.push(...await readBlocks(c, undefined));
          else if (c.nodeName === 'mc:AlternateContent') { const a = pickAlt(c); if (a) await walk(a); }
          else await walk(c);
        }
      };
      await walk(e);
    };
    const walk = async (e: El): Promise<void> => {
      for (const c of kids(e)) switch (c.nodeName) {
        case 'w:r': {
          const rPr = child(c, 'w:rPr'); const f = { ...base, ...styleFmt(val(child(rPr, 'w:rStyle'))), ...readFmt(rPr) };
          if (f.hidden) break;
          for (const x of kids(c)) switch (x.nodeName) {
            case 'w:t': if (!instr) runs.push(toRun((x.textContent ?? '').replace(/[\u00A0\u2007\u202F]/g, ' ').replace(/[\u200B-\u200D\uFEFF\u00AD]/g, ''), f)); break;
            case 'w:tab': case 'w:ptab': runs.push(toRun('\t', f)); break;
            case 'w:br': case 'w:cr': runs.push(toRun('\n', {})); break;
            case 'w:noBreakHyphen': runs.push(toRun('-', f)); break;
            case 'w:sym': { const code = (val(x, 'w:char') ?? '').toUpperCase(); const k = code.length === 2 ? 'F0' + code : code; runs.push(toRun(WINGDINGS[k] ?? '→', f)); break; }
            case 'w:fldChar': { const t = val(x, 'w:fldCharType'); if (t === 'begin') instr = 1; else instr = 0; break; }
            case 'w:drawing': case 'w:pict': case 'w:object': await drawing(x); break;
            case 'mc:AlternateContent': { const a = pickAlt(x); if (a) await drawing(a); break; }
          }
          break;
        }
        case 'm:oMath': case 'm:oMathPara': { const s = (function g(n: El): string { return n.nodeName === 'm:t' ? n.textContent ?? '' : kids(n).map(g).join(''); })(c); if (s) runs.push(toRun(s, base)); break; }
        case 'w:del': case 'w:moveFrom': case 'w:pPr': case 'w:commentRangeStart': break;
        case 'mc:AlternateContent': { const a = pickAlt(c); if (a) await walk(a); break; }
        default: await walk(c); // hyperlink, ins, smartTag, sdt, fldSimple...
      }
    };
    await walk(p);
    // khoảng trắng gạch chân dài = chỗ trống để điền
    for (const r of runs) if (r.u && !r.auto && /^[ \t]+$/.test(r.t) && (r.t.length >= 4 || r.t.includes('\t'))) { r.t = '_______'; r.u = false; }
    return [...boxed, { kind: 'p', runs }];
  }
  async function readBlocks(e: El, cellHl: string | undefined): Promise<Block[]> {
    const out: Block[] = [];
    for (const c of kids(e)) switch (c.nodeName) {
      case 'w:p': out.push(...await readPara(c, cellHl)); break;
      case 'w:tbl': {
        const rows: Cell[][] = [];
        const readRows = async (t: El) => {
          for (const r of kids(t)) if (r.nodeName === 'w:tr') {
            const cells: Cell[] = [];
            const readCells = async (row: El) => {
              for (const tc of kids(row)) if (tc.nodeName === 'w:tc') {
                const tcPr = child(tc, 'w:tcPr'); const merge = child(tcPr, 'w:vMerge');
                const fill = (val(child(tcPr, 'w:shd'), 'w:fill') ?? 'auto').toUpperCase();
                cells.push({ blocks: merge && (val(merge) ?? 'continue') === 'continue' ? [] : await readBlocks(tc, fill !== 'AUTO' && fill !== 'FFFFFF' ? fill : undefined), span: Number(val(child(tcPr, 'w:gridSpan')) ?? 1) });
              } else if (tc.nodeName === 'w:sdt') await readCells(child(tc, 'w:sdtContent'));
            };
            await readCells(r); rows.push(cells);
          } else if (r.nodeName === 'w:sdt') await readRows(child(r, 'w:sdtContent'));
        };
        await readRows(c); out.push({ kind: 't', rows }); break;
      }
      case 'w:sdt': out.push(...await readBlocks(child(c, 'w:sdtContent'), cellHl)); break;
      case 'w:ins': case 'w:customXml': case 'w:smartTag': out.push(...await readBlocks(c, cellHl)); break;
      case 'mc:AlternateContent': { const a = pickAlt(c); if (a) out.push(...await readBlocks(a, cellHl)); break; }
    }
    return out;
  }
  return { blocks: await readBlocks(body, undefined), images };
}

// ---------- tiện ích trên runs ----------
export const runsText = (rs: Run[]) => rs.map((r) => r.t).join('');
export function sliceRuns(rs: Run[], from: number, to = Infinity): Run[] {
  const o: Run[] = []; let p = 0;
  for (const r of rs) { const a = Math.max(from - p, 0), b = Math.min(to - p, r.t.length); if (a < b) o.push({ ...r, t: r.t.slice(a, b) }); p += r.t.length; }
  return o;
}
export function trimRuns(rs: Run[]): Run[] { const t = runsText(rs); const a = t.length - t.trimStart().length; return sliceRuns(rs, a, t.trimEnd().length); }
export function splitLines(rs: Run[]): Run[][] {
  const out: Run[][] = [[]];
  for (const r of rs) { const parts = r.t.split('\n'); parts.forEach((t, i) => { if (i) out.push([]); if (t) out[out.length - 1].push({ ...r, t }); }); }
  return out;
}
export const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** Xuất HTML an toàn. Màu và tô nền bị lược bỏ có chủ ý để không lộ đáp án cho học sinh. */
export function runsHtml(rs: Run[], drop: { b?: boolean; u?: boolean } = {}): string {
  const m: Run[] = [];
  for (const r of rs) { const l = m[m.length - 1]; if (l && !l.img && !r.img && !!l.b === !!r.b && !!l.i === !!r.i && !!l.u === !!r.u && l.va === r.va) l.t += r.t; else m.push({ ...r }); }
  return m.map((r) => {
    if (r.img) return `<img src="docimg:${esc(r.img)}" alt="">`;
    let h = esc(r.t).replace(/\t/g, ' &emsp;'); if (!h.trim()) return h;
    if (r.va) h = `<${r.va}>${h}</${r.va}>`; if (r.i) h = `<i>${h}</i>`; if (r.u && !drop.u) h = `<u>${h}</u>`; if (r.b && !drop.b) h = `<b>${h}</b>`;
    return h;
  }).join('');
}
export function blocksHtml(bs: Block[]): string {
  return bs.map((b) => {
    if (b.kind === 'p') { const h = splitLines(b.runs).map((l) => runsHtml(l)).join('<br>'); return h.trim() ? `<p>${h}</p>` : ''; }
    return `<table>${b.rows.map((r) => `<tr>${r.map((c) => `<td${c.span > 1 ? ` colspan="${c.span}"` : ''}>${blocksHtml(c.blocks)}</td>`).join('')}</tr>`).join('')}</table>`;
  }).join('');
}

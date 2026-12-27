import { useState, useEffect, useRef, useCallback } from 'react';
import { Plus, Trash2, Save, Printer, FileDown, RefreshCw, ChevronLeft, ChevronRight, Pencil, Clock, CalendarDays, MapPin, Phone, ArrowUp, ArrowDown, Check } from 'lucide-react';
import { useApi, get, put } from '../api';
import { Page, Load, Btn, Notice, useUi } from '../ui';
import type { User } from '../App';

type Row = [number, number];
interface Config { rows: Row[]; start: number; end: number; interval: number }
const DAYS = ['Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy', 'Chủ Nhật'];
const COL = ['bg-[#C2487F]', 'bg-[#4F9E52]', 'bg-[#2E86B5]', 'bg-[#D4792B]', 'bg-[#2E9E9A]', 'bg-[#5C9E3E]', 'bg-[#7B4FA6]'];
const TINT = ['bg-[#fdeef5]', 'bg-[#eef7ef]', 'bg-[#eaf4fa]', 'bg-[#fdf1e8]', 'bg-[#e9f6f5]', 'bg-[#f0f7ea]', 'bg-[#f3eef9]'];
const INTERVALS = [15, 20, 30, 45, 60];
const ADDRESS = '08 Nguyễn Hàm, phường Cẩm Lệ, thành phố Đà Nẵng';
const PHONE = '0772 726 808';

const pad = (n: number) => String(n).padStart(2, '0');
const hhmm = (m: number) => `${pad(Math.floor(m / 60) % 24)}:${pad(m % 60)}`;
const toMin = (v: string) => { const [h, m] = v.split(':').map(Number); return h * 60 + m; };
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const dmy = (d: Date) => `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
const mondayOf = (d: Date) => { const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
const addDays = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const parseISO = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const genRows = (s: number, e: number, step: number): Row[] => { const r: Row[] = []; for (let t = s; t + step <= e && r.length < 50; t += step) r.push([t, t + step]); return r; };
const key = (day: number, slot: number) => `${day}_${slot}`;

export function Schedule({ user }: { user: User }) {
  const teacher = user.role === 'teacher';
  const cfg = useApi<Config>('/schedule');
  const ui = useUi();
  const [rows, setRows] = useState<Row[]>([]);
  const [form, setForm] = useState({ start: 420, end: 720, interval: 30 });
  const [customInt, setCustomInt] = useState(false);
  const [week, setWeek] = useState(() => iso(mondayOf(new Date())));
  const [cells, setCells] = useState<Record<string, string>>({});
  const [editRows, setEditRows] = useState(false);
  const [busy, setBusy] = useState(false);
  const dirty = useRef(false); const timer = useRef<any>(null);

  useEffect(() => { if (cfg.data) { setRows(cfg.data.rows); setForm({ start: cfg.data.start, end: cfg.data.end, interval: cfg.data.interval }); setCustomInt(!INTERVALS.includes(cfg.data.interval)); } }, [cfg.data]);

  const loadWeek = useCallback(async (w: string) => { const r = await get<{ cells: { day: number; slotStart: number; content: string }[] }>(`/schedule/week?week=${w}`); const m: Record<string, string> = {}; for (const c of r.cells) m[key(c.day, c.slotStart)] = c.content; setCells(m); dirty.current = false; }, []);
  useEffect(() => { void loadWeek(week); }, [week, loadWeek]);

  const mon = parseISO(week);
  const saveCells = useCallback(async (silent = false) => { const out: { day: number; slotStart: number; content: string }[] = []; for (const [s] of rows) for (let d = 0; d < 7; d++) { const c = cells[key(d, s)]; if (c && c.trim()) out.push({ day: d, slotStart: s, content: c.trim() }); } const ok = await ui.run(() => put('/schedule/week', { week, cells: out })); if (ok) { dirty.current = false; if (!silent) ui.toast('Đã lưu thời khóa biểu.'); } return !!ok; }, [rows, cells, week, ui]);

  // tự lưu nội dung sau 1,5s kể từ lần gõ cuối
  const touch = () => { dirty.current = true; clearTimeout(timer.current); if (teacher) timer.current = setTimeout(() => void saveCells(true), 1500); };
  useEffect(() => () => clearTimeout(timer.current), []);

  const setCell = (day: number, slot: number, v: string) => { setCells((p) => ({ ...p, [key(day, slot)]: v })); touch(); };
  const hasData = () => Object.values(cells).some((v) => v && v.trim());

  const saveConfig = async (next: Row[], f = form) => { setBusy(true); const r = await ui.run(() => put('/schedule/config', { rows: next, start: f.start, end: f.end, interval: f.interval })); setBusy(false); if (r) { setRows((r as Config).rows); ui.toast('Đã cập nhật khung giờ.'); } };
  const applyGenerate = async () => { const next = genRows(form.start, form.end, form.interval); if (!next.length) return ui.toast('Giờ kết thúc phải sau giờ bắt đầu.', 'bad'); if (hasData() && !confirm('Tạo lại các khung giờ theo giờ bắt đầu/kết thúc/khoảng mới? Những tiết đã nhập ở tuần này mà không còn khung giờ tương ứng sẽ không hiển thị (dữ liệu các tuần khác không bị ảnh hưởng).')) return; await saveConfig(next); };
  const addRow = async () => { const last = rows[rows.length - 1]; const s = last ? last[1] : form.start; const next: Row[] = [...rows, [s, Math.min(s + form.interval, 1440)]]; await saveConfig(next); setEditRows(true); };
  const delRow = async (i: number) => { if (rows[i] && Object.keys(cells).some((k) => k.endsWith('_' + rows[i][0]) && cells[k]?.trim()) && !confirm('Xoá khung giờ này? Các tiết đã nhập ở khung giờ này (tuần hiện tại) sẽ bị xoá.')) return; await saveConfig(rows.filter((_, j) => j !== i)); };
  const moveRow = async (i: number, dir: number) => { const j = i + dir; if (j < 0 || j >= rows.length) return; const next = [...rows]; [next[i], next[j]] = [next[j], next[i]]; await saveConfig(next); };
  const editRowTime = (i: number, which: 0 | 1, v: string) => { const m = toMin(v); setRows((p) => p.map((r, j) => (j === i ? (which === 0 ? [m, r[1]] : [r[0], m]) : r))); };
  const commitRows = async () => { for (const [s, e] of rows) if (e <= s) return ui.toast('Mỗi khung giờ phải có giờ kết thúc sau giờ bắt đầu.', 'bad'); await saveConfig(rows); setEditRows(false); };

  const refresh = async () => { if (dirty.current && !confirm('Tải lại từ máy chủ sẽ bỏ các thay đổi chưa lưu ở tuần này. Tiếp tục?')) return; await cfg.reload?.(); await loadWeek(week); ui.toast('Đã tải lại.'); };
  const clearWeek = async () => { if (!hasData()) return; if (!confirm('Xoá toàn bộ nội dung đã nhập của tuần này? (Các tuần khác không bị ảnh hưởng.)')) return; setCells({}); setBusy(true); const ok = await ui.run(() => put('/schedule/week', { week, cells: [] })); setBusy(false); if (ok) { dirty.current = false; ui.toast('Đã xoá nội dung tuần này.'); } };

  const print = () => {
    const head = DAYS.map((d, i) => `<th style="background:${['#C2487F', '#4F9E52', '#2E86B5', '#D4792B', '#2E9E9A', '#5C9E3E', '#7B4FA6'][i]};color:#fff">${d}<br><span style="font-weight:400;font-size:11px">${dmy(addDays(mon, i))}</span></th>`).join('');
    const body = rows.map(([s, e]) => `<tr><td style="font-weight:600;white-space:nowrap">${hhmm(s)} – ${hhmm(e)}</td>${DAYS.map((_, d) => `<td>${(cells[key(d, s)] ?? '').replace(/</g, '&lt;')}</td>`).join('')}</tr>`).join('');
    const w = window.open('', '_blank'); if (!w) return;
    w.document.write(`<!doctype html><meta charset="utf-8"><title>Thời khóa biểu</title><style>body{font-family:Calibri,Arial,sans-serif;padding:16px}h1{color:#17506b;margin:0}.sub{color:#555;margin:2px 0 4px}.meta{color:#555;font-size:13px;margin-bottom:10px}table{border-collapse:collapse;width:100%}th,td{border:1px solid #cdd8df;padding:8px;text-align:center;font-size:13px}td:first-child,th:first-child{background:#eef3f6}</style><h1>THUY'S ENGLISH LAB — Thời khóa biểu</h1><div class="sub">Tuần ${dmy(mon)} – ${dmy(addDays(mon, 6))}</div><div class="meta">${ADDRESS} · ĐT: ${PHONE}</div><table><thead><tr><th style="background:#eef3f6">Thời gian</th>${head}</tr></thead><tbody>${body}</tbody></table>`);
    w.document.close(); w.focus(); setTimeout(() => w.print(), 300);
  };

  const Toolbar = () => <div className="flex flex-wrap items-center gap-2 text-sm">
    <span className="inline-flex items-center gap-1.5 rounded-xl bg-mist px-3 py-2 font-medium"><CalendarDays size={16} className="text-ocean" />{dmy(mon)} – {dmy(addDays(mon, 6))}</span>
    <button onClick={() => setWeek(iso(addDays(mon, -7)))} aria-label="Tuần trước" className="grid size-9 place-items-center rounded-lg bg-mist text-ocean-dark hover:bg-ocean/15"><ChevronLeft size={18} /></button>
    <button onClick={() => setWeek(iso(addDays(mon, 7)))} aria-label="Tuần sau" className="grid size-9 place-items-center rounded-lg bg-mist text-ocean-dark hover:bg-ocean/15"><ChevronRight size={18} /></button>
    <button onClick={() => setWeek(iso(mondayOf(new Date())))} className="rounded-lg bg-mist px-3 py-2 font-medium text-ocean-dark hover:bg-ocean/15">Tuần này</button>
    {teacher && <>
      <span className="ml-1 inline-flex items-center gap-1.5 text-slate"><Clock size={16} />Giờ</span>
      <label className="inline-flex items-center gap-1">Bắt đầu<input type="time" aria-label="Giờ bắt đầu" className="input w-28 py-1.5" value={hhmm(form.start)} onChange={(e) => setForm({ ...form, start: toMin(e.target.value) })} /></label>
      <label className="inline-flex items-center gap-1">Kết thúc<input type="time" aria-label="Giờ kết thúc" className="input w-28 py-1.5" value={hhmm(form.end)} onChange={(e) => setForm({ ...form, end: toMin(e.target.value) })} /></label>
      <label className="inline-flex items-center gap-1">Khoảng<select aria-label="Khoảng thời gian" className="input w-32 py-1.5" value={customInt ? 'custom' : form.interval} onChange={(e) => { if (e.target.value === 'custom') setCustomInt(true); else { setCustomInt(false); setForm({ ...form, interval: +e.target.value }); } }}>{INTERVALS.map((n) => <option key={n} value={n}>{n} phút</option>)}<option value="custom">Tuỳ chỉnh…</option></select></label>
      {customInt && <input type="number" min={5} max={240} aria-label="Số phút tuỳ chỉnh" className="input w-20 py-1.5" value={form.interval} onChange={(e) => setForm({ ...form, interval: +e.target.value })} />}
      <Btn small busy={busy} onClick={applyGenerate}>Áp dụng khung giờ</Btn>
    </>}
  </div>;

  return <Page title="Thời khóa biểu" sub={teacher ? 'Chỉnh giờ bắt đầu/kết thúc/khoảng, thêm–xoá–sắp xếp khung giờ, nhập tiết học cho từng ngày. Mỗi tuần lưu riêng, tự động lưu khi gõ.' : 'Thời khóa biểu do cô giáo cập nhật. Dùng nút chuyển tuần để xem tuần khác.'}>
    <Load r={cfg}>{() => <div className="space-y-4">
      <div className="panel overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-ocean-dark to-ocean px-5 py-4 text-white">
          <div className="flex items-center gap-3"><span className="grid size-11 place-items-center rounded-xl bg-white/15"><CalendarDays size={24} /></span><div><h2 className="font-display text-xl font-bold leading-tight">Weekly Class Schedule</h2><p className="text-sm text-white/85">Thời khóa biểu học tập theo tuần</p></div></div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-white/90"><span className="inline-flex items-center gap-1.5"><MapPin size={15} />{ADDRESS}</span><a href={`tel:${PHONE.replace(/\s/g, '')}`} className="inline-flex items-center gap-1.5 font-semibold hover:underline"><Phone size={15} />{PHONE}</a></div>
        </div>
        <div className="border-b border-[#e6eef3] px-4 py-3"><Toolbar /></div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] border-collapse text-sm">
            <thead><tr>
              <th className="sticky left-0 z-10 w-36 bg-slate-700 bg-[#3f5a6b] p-2.5 text-white"><span className="inline-flex items-center gap-1.5"><Clock size={15} />Thời gian</span></th>
              {DAYS.map((d, i) => <th key={d} className={`${COL[i]} p-2.5 text-center text-white`}>{d}<span className="block text-xs font-normal text-white/85">{dmy(addDays(mon, i))}</span></th>)}
            </tr></thead>
            <tbody>
              {rows.map(([s, e], i) => <tr key={i} className="border-t border-[#e6eef3]">
                <td className="sticky left-0 z-10 bg-white p-1.5 align-top">
                  {editRows && teacher ? <div className="space-y-1">
                    <div className="flex items-center gap-1"><input type="time" aria-label={`Bắt đầu hàng ${i + 1}`} className="input w-24 px-1.5 py-1 text-xs" value={hhmm(s)} onChange={(ev) => editRowTime(i, 0, ev.target.value)} /><input type="time" aria-label={`Kết thúc hàng ${i + 1}`} className="input w-24 px-1.5 py-1 text-xs" value={hhmm(e)} onChange={(ev) => editRowTime(i, 1, ev.target.value)} /></div>
                    <div className="flex items-center gap-1"><button onClick={() => moveRow(i, -1)} aria-label="Lên" className="grid size-7 place-items-center rounded text-slate hover:bg-mist"><ArrowUp size={14} /></button><button onClick={() => moveRow(i, 1)} aria-label="Xuống" className="grid size-7 place-items-center rounded text-slate hover:bg-mist"><ArrowDown size={14} /></button><button onClick={() => delRow(i)} aria-label="Xoá khung giờ" className="grid size-7 place-items-center rounded text-bad hover:bg-bad-soft"><Trash2 size={14} /></button></div>
                  </div> : <span className="block whitespace-nowrap px-1.5 py-2 font-semibold text-ocean-dark">{hhmm(s)} – {hhmm(e)}</span>}
                </td>
                {DAYS.map((_, d) => <td key={d} className={`${TINT[d]} p-1`}>{teacher
                  ? <input className="w-full rounded-lg border border-transparent bg-white/70 px-2 py-2 text-sm outline-none focus:border-ocean focus:bg-white" value={cells[key(d, s)] ?? ''} onChange={(ev) => setCell(d, s, ev.target.value)} placeholder="—" />
                  : <span className="block min-h-[2.2rem] px-2 py-2">{cells[key(d, s)] ?? ''}</span>}</td>)}
              </tr>)}
              {!rows.length && <tr><td colSpan={8} className="p-6 text-center text-slate">Chưa có khung giờ. {teacher ? 'Chọn giờ bắt đầu/kết thúc/khoảng rồi bấm “Áp dụng khung giờ”.' : ''}</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="flex flex-wrap items-center gap-2 border-t border-[#e6eef3] px-4 py-3">
          {teacher && <><span className="mr-1 font-medium text-slate">Quản lý:</span>
            <Btn small onClick={addRow}><Plus size={16} />Thêm khung giờ</Btn>
            {editRows ? <Btn small v="soft" onClick={commitRows}><Check size={16} />Xong sửa giờ</Btn> : <Btn small v="soft" onClick={() => setEditRows(true)}><Pencil size={16} />Chỉnh sửa giờ</Btn>}
            <Btn small v="soft" onClick={clearWeek}><Trash2 size={16} />Xoá nội dung tuần</Btn>
            <Btn small busy={busy} onClick={() => saveCells()}><Save size={16} />Lưu</Btn></>}
          <Btn small v="soft" onClick={print}><Printer size={16} />In</Btn>
          <Btn small v="soft" onClick={print}><FileDown size={16} />Xuất PDF</Btn>
          <Btn small v="soft" onClick={refresh}><RefreshCw size={16} />Làm mới</Btn>
        </div>
      </div>
      {teacher && <Notice>Mỗi ô là một tiết của ngày đó. Gõ nội dung (ví dụ “Khối 10 – Unit 1”) là tự lưu sau giây lát; chuyển tuần để lập lịch tuần khác mà không ảnh hưởng tuần này.</Notice>}
    </div>}</Load>
  </Page>;
}

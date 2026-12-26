import { useState, useEffect } from 'react'; import { Plus, Trash2, Save } from 'lucide-react'; import { useApi, put } from '../api'; import { Page, Load, Btn, Empty, useUi } from '../ui'; import type { User } from '../App';
interface Row { day: string; time: string; content: string }
export function Schedule({ user }: { user: User }) {
  const teacher = user.role === 'teacher'; const r = useApi<Row[]>('/schedule'); const ui = useUi();
  const [rows, setRows] = useState<Row[]>([]); const [busy, setBusy] = useState(false);
  useEffect(() => { if (r.data) setRows(r.data.map((x) => ({ day: x.day, time: x.time, content: x.content }))); }, [r.data]);
  const upd = (i: number, k: keyof Row, v: string) => setRows((p) => p.map((row, j) => (j === i ? { ...row, [k]: v } : row)));
  const save = async () => { setBusy(true); const res = await ui.run(() => put('/schedule', { rows })); setBusy(false); if (res) ui.toast('Đã lưu lịch học.'); };
  const Th = ({ c }: { c: string }) => <th className="p-3 text-left font-semibold">{c}</th>;
  return <Page title="Lịch học" sub={teacher ? 'Cập nhật lịch học cho học sinh — nhập theo từng dòng rồi bấm Lưu. Học sinh sẽ thấy bảng này.' : 'Lịch học do giáo viên cập nhật.'} actions={teacher ? <Btn busy={busy} onClick={save}><Save size={18} />Lưu lịch</Btn> : undefined}>
    <Load r={r}>{() => teacher ? <div className="panel overflow-x-auto">
      <table className="w-full text-sm"><thead><tr className="bg-mist text-slate"><Th c="Ngày" /><Th c="Giờ" /><Th c="Nội dung" /><th className="w-12 p-3" /></tr></thead>
      <tbody>{rows.map((row, i) => <tr key={i} className="border-t border-[#e6eef3]">
        <td className="p-2"><input className="input" value={row.day} onChange={(e) => upd(i, 'day', e.target.value)} placeholder="Thứ 2 / 02-01" /></td>
        <td className="p-2"><input className="input" value={row.time} onChange={(e) => upd(i, 'time', e.target.value)} placeholder="18:00–19:30" /></td>
        <td className="p-2"><input className="input" value={row.content} onChange={(e) => upd(i, 'content', e.target.value)} placeholder="Unit 1 – Vocabulary" /></td>
        <td className="p-2 text-center"><button onClick={() => setRows(rows.filter((_, j) => j !== i))} aria-label="Xoá dòng" className="grid size-9 place-items-center rounded-lg text-bad hover:bg-bad-soft"><Trash2 size={17} /></button></td></tr>)}
        {!rows.length && <tr><td colSpan={4} className="p-4 text-center text-slate">Chưa có dòng nào. Bấm “Thêm dòng”.</td></tr>}</tbody></table>
      <div className="p-3"><Btn v="soft" onClick={() => setRows([...rows, { day: '', time: '', content: '' }])}><Plus size={18} />Thêm dòng</Btn></div>
    </div> : (rows.length ? <div className="panel overflow-x-auto"><table className="w-full text-sm"><thead><tr className="bg-mist text-slate"><Th c="Ngày" /><Th c="Giờ" /><Th c="Nội dung" /></tr></thead>
      <tbody>{rows.map((row, i) => <tr key={i} className="border-t border-[#e6eef3]"><td className="p-3 font-medium">{row.day}</td><td className="p-3">{row.time}</td><td className="p-3">{row.content}</td></tr>)}</tbody></table></div>
      : <Empty pose="read" title="Chưa có lịch học">Giáo viên chưa cập nhật lịch học.</Empty>)}</Load>
  </Page>;
}

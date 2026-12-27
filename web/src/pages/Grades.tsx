import { useState } from 'react'; import { Link, useParams } from 'react-router-dom'; import { ChevronLeft, ChevronDown, Eye, Download, ArrowRight, Check, BookOpen, Gamepad2, Pencil } from 'lucide-react'; import { useApi, fmtDate, size, strip } from '../api'; import { Page, Load, Btn, Badge, Empty, Notice, StatusBadge, btnClass, Progress, SKILLS, SKILL_VI, SECTION_VI, gradeName, useUi } from '../ui'; import { Preview, CAT, icon } from './Library'; import { GameLoader } from './Games'; import type { User } from '../App';
const GRADES = [1,2,3,4,5,6,7,8,9,10,11,12,0] as const; const UNITS = Array.from({ length: 10 }, (_, i) => i + 1);
const PALETTE = ['from-[#2E86B5] to-[#5FB0D3]','from-[#4F9E86] to-[#7FC9A6]','from-[#C9762E] to-[#E0B24C]','from-[#6E57A6] to-[#9A86D6]','from-[#B5547D] to-[#D98AA8]','from-[#3E8E8E] to-[#6FC0BE]']; const TILE: Record<number, string> = Object.fromEntries([1,2,3,4,5,6,7,8,9,10,11,12].map((g,i)=>[g,PALETTE[i%PALETTE.length]]));
const inGrade = (l: any[] | undefined, g: number) => (l ?? []).filter((x) => x.grade === g);
const done = (a: any) => a.status === 'submitted' || a.status === 'graded';

export function Grades({ user }: { user: User }) {
  const { grade } = useParams(); const g = grade ? +grade : null; const teacher = user.role === 'teacher';
  const mats = useApi<any[]>('/materials'), vocab = useApi<any[]>('/vocab');
  const asg = useApi<any[]>(teacher ? null as any : '/my/assignments'); const exams = useApi<any[]>(teacher ? '/exams' : null as any); const games = useApi<any[]>(teacher ? null as any : '/my/games'); const myGrades = useApi<number[]>(teacher ? null as any : '/my/grades');
  const mine = myGrades.data ?? []; const allow = (x: number) => teacher || mine.length === 0 || mine.includes(x);
  if (g != null && GRADES.includes(g as any)) return allow(g) ? <GradeDetail g={g} teacher={teacher} mats={mats} vocab={vocab} asg={asg} exams={exams} games={games} /> : <Page title={gradeName(g)} actions={<Link to="/khoi" className={btnClass('soft', true)}><ChevronLeft size={18} />Tất cả các khối</Link>}><Notice kind="warn">Khối này không thuộc lớp của em. Em chỉ học được học liệu của khối lớp mình.</Notice></Page>;
  const count = (x: number) => inGrade(mats.data, x).length + inGrade(vocab.data, x).length + inGrade(teacher ? exams.data : asg.data, x).length;
  const shown = GRADES.filter(allow);
  return <Page title="Khối học" sub={teacher ? 'Nội dung sắp xếp theo Khối → Unit → kỹ năng. Gắn Unit và kỹ năng cho tài liệu/đề/từ vựng để chúng hiện đúng ô.' : 'Chọn khối của em, vào từng Unit và luyện từng kỹ năng.'}>
    {!teacher && mine.length === 0 && <Notice className="mb-4">Em chưa được xếp vào lớp nào có khối. Hãy báo cô giáo để được thêm vào lớp.</Notice>}
    {teacher && <p className="mb-3 text-sm text-slate">Thống kê nội dung đã tải theo khối — 📄 Tài liệu · 🔤 Từ vựng · 📝 Đề. Bấm vào một khối để xem chi tiết theo Unit và kỹ năng.</p>}
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">{shown.map((x) => <Link key={x} to={`/khoi/${x}`} className={`flex flex-col justify-between rounded-[22px] bg-gradient-to-br ${TILE[x]} p-6 text-white shadow-sm transition-transform hover:-translate-y-1`}><span className="font-display text-5xl font-bold leading-none drop-shadow-sm">{x === 0 ? '💬' : x}</span><span className="mt-6"><span className="block font-display text-xl font-bold">{gradeName(x)}</span><span className="mt-1 block text-sm text-white/85">{teacher ? ((inGrade(mats.data, x).length + inGrade(vocab.data, x).length + inGrade(exams.data, x).length) ? `📄 ${inGrade(mats.data, x).length}  🔤 ${inGrade(vocab.data, x).length}  📝 ${inGrade(exams.data, x).length}` : 'Chưa có nội dung') : (count(x) ? `${count(x)} nội dung` : 'Chưa có nội dung')}</span></span></Link>)}</div>
  </Page>;
}

function GradeDetail({ g, teacher, mats, vocab, asg, exams, games }: any) {
  const [view, setView] = useState<any>(null); const [play, setPlay] = useState<'vocab' | 'grammar' | null>(null); const [open, setOpen] = useState<number | null>(null);
  if (play) return <GameLoader kind={play} grade={g} onExit={() => setPlay(null)} />;
  const M = inGrade(mats.data, g), V = inGrade(vocab.data, g), A = inGrade(asg.data, g), E = inGrade(exams.data, g);
  const game = (games?.data ?? []).find((x: any) => x.grade === g); const hasGame = !teacher && game && (game.vocab >= 4 || game.grammar >= 1);
  const cell = (u: number, k: string) => ({ mats: M.filter((m: any) => m.unitNo === u && m.skill === k), vocab: k === 'vocabulary' ? V.filter((v: any) => v.unitNo === u) : [], asg: A.filter((a: any) => a.unitNo === u && a.skill === k), exams: E.filter((e: any) => e.unitNo === u && e.skill === k) });
  const prog = (u: number) => { let total = 0, ok = 0; for (const k of SKILLS) { const c = cell(u, k); if (c.asg.length) { total++; if (c.asg.every(done)) ok++; } } return { total, ok }; };
  const unitCount = (u: number) => SKILLS.reduce((n, k) => { const c = cell(u, k); return n + c.mats.length + c.vocab.length + c.asg.length + c.exams.length; }, 0);
  return <Page title={gradeName(g)} sub={teacher ? 'Mỗi Unit gồm 7 kỹ năng. Nội dung đã gắn Unit + kỹ năng sẽ hiện vào đúng ô.' : 'Vào từng Unit, làm từng kỹ năng. Hoàn thành bài của kỹ năng là được đánh dấu xong.'} actions={<Link to="/khoi" className={btnClass('soft', true)}><ChevronLeft size={18} />Tất cả các khối</Link>}>
    <Load r={teacher ? mats : asg}>{() => <div className="space-y-3">
      {hasGame && <section className="panel p-4"><div className="flex flex-wrap items-center gap-3"><span className="font-display font-bold">🎮 Trò chơi</span>{game.vocab >= 4 && <Btn small v="soft" onClick={() => setPlay('vocab')}>🎈 Chọc bóng bay</Btn>}{game.grammar >= 1 && <Btn small v="soft" onClick={() => setPlay('grammar')}>🦴 Cho cún ăn</Btn>}</div></section>}
      {UNITS.map((u) => { const p = prog(u); const n = unitCount(u); const isOpen = open === u;
        return <section key={u} className="panel overflow-hidden">
          <button onClick={() => setOpen(isOpen ? null : u)} className="flex w-full items-center gap-3 p-4 text-left hover:bg-mist/50"><ChevronDown size={20} className={`shrink-0 text-slate transition-transform ${isOpen ? '' : '-rotate-90'}`} /><span className="font-display text-lg font-bold">Unit {u}</span>{!teacher && p.total > 0 && <span className="ml-auto flex items-center gap-2 text-sm text-slate"><span className="w-24"><Progress value={p.ok} max={p.total} label={`Tiến độ Unit ${u}`} /></span>{p.ok}/{p.total} kỹ năng</span>}<span className={`${!teacher && p.total > 0 ? '' : 'ml-auto'} text-sm text-slate`}>{n ? `${n} mục` : 'trống'}</span></button>
          {isOpen && <div className="border-t border-[#e6eef3] p-4"><div className="grid gap-3 sm:grid-cols-2">{SKILLS.map((k) => { const c = cell(u, k); const items = c.mats.length + c.vocab.length + c.asg.length + c.exams.length; const skillDone = !teacher && c.asg.length > 0 && c.asg.every(done);
            return <div key={k} className="rounded-xl border border-[#e6eef3] p-3"><div className="mb-2 flex items-center gap-2"><span className="font-semibold">{SKILL_VI[k]}</span>{skillDone && <Badge className="bg-ok-soft text-ok"><Check size={12} className="mr-0.5 inline" />Đã xong</Badge>}{!items && <span className="ml-auto text-xs text-slate">chưa có</span>}</div>
              <ul className="space-y-1.5 text-sm">
                {c.vocab.map((v: any) => <li key={'v' + v.id}><Link to={'/vocabulary/' + v.id} className="inline-flex items-center gap-1.5 text-ocean-dark hover:underline"><BookOpen size={14} />{v.title} <span className="text-slate">({v.wordCount} từ)</span></Link></li>)}
                {c.mats.map((m: any) => { const I = icon(m.mime); return <li key={'m' + m.id} className="flex items-center gap-1.5"><I size={14} className="shrink-0 text-slate" /><button onClick={() => setView(m)} className="text-left hover:underline [overflow-wrap:anywhere]">{m.title}</button></li>; })}
                {!teacher && c.asg.map((a: any) => <li key={'a' + a.id} className="flex flex-wrap items-center gap-2"><Link to={a.kind === 'test' ? '/tests' : '/assignments'} className="inline-flex items-center gap-1.5 text-ocean-dark hover:underline"><ArrowRight size={14} />{a.title}</Link><StatusBadge s={a.status} /></li>)}
                {teacher && c.exams.map((e: any) => <li key={'e' + e.id}><Link to={'/exams/' + e.id} className="inline-flex items-center gap-1.5 text-ocean-dark hover:underline"><Pencil size={13} />{e.title}</Link> <span className="text-xs text-slate">({e.status === 'ready' ? 'sẵn sàng' : 'nháp'})</span>{e.status === 'ready' && <Link to={'/assignments/new?exam=' + e.id} className="ml-1 text-xs font-medium text-ocean-dark hover:underline">· Giao bài</Link>}</li>)}
              </ul></div>; })}</div>
            {teacher && <Notice className="mt-3">Thêm nội dung vào Unit này: tải tài liệu / tạo bộ từ / soạn đề rồi chọn <b>Unit {u}</b> và kỹ năng tương ứng.</Notice>}
          </div>}
        </section>; })}
      {([['mid1', '📝'], ['mid2', '📝'], ['final1', '🏁'], ['final2', '🏁'], ...(g === 12 ? ([['grammar', '📘'], ['exams', '🗂️']] as [string, string][]) : [])] as [string, string][]).map(([sec, ic], si) => { const gm = M.filter((m: any) => m.section === sec); const ge = teacher ? E.filter((e: any) => e.section === sec) : []; const ga = !teacher ? A.filter((a: any) => a.section === sec) : []; const items = gm.length + ge.length + ga.length; const key = -(si + 1); const isOpen = open === key;
        return <section key={sec} className="panel overflow-hidden ring-1 ring-ocean/15">
          <button onClick={() => setOpen(isOpen ? null : key)} className="flex w-full items-center gap-3 p-4 text-left hover:bg-mist/50"><ChevronDown size={20} className={`shrink-0 text-slate transition-transform ${isOpen ? '' : '-rotate-90'}`} /><span className="font-display text-lg font-bold">{ic} {SECTION_VI[sec]}</span><span className="ml-auto text-sm text-slate">{items ? `${items} mục` : 'trống'}</span></button>
          {isOpen && <div className="border-t border-[#e6eef3] p-4"><ul className="space-y-1.5 text-sm">
            {gm.map((m: any) => { const I = icon(m.mime); return <li key={'m' + m.id} className="flex items-center gap-1.5"><I size={14} className="shrink-0 text-slate" /><button onClick={() => setView(m)} className="text-left hover:underline [overflow-wrap:anywhere]">{m.title}</button></li>; })}
            {ga.map((a: any) => <li key={'a' + a.id} className="flex flex-wrap items-center gap-2"><Link to={a.kind === 'test' ? '/tests' : '/assignments'} className="inline-flex items-center gap-1.5 text-ocean-dark hover:underline"><ArrowRight size={14} />{a.title}</Link><StatusBadge s={a.status} /></li>)}
            {ge.map((e: any) => <li key={'e' + e.id}><Link to={'/exams/' + e.id} className="inline-flex items-center gap-1.5 text-ocean-dark hover:underline"><Pencil size={13} />{e.title}</Link> <span className="text-xs text-slate">({e.status === 'ready' ? 'sẵn sàng' : 'nháp'})</span>{e.status === 'ready' && <Link to={'/assignments/new?exam=' + e.id} className="ml-1 text-xs font-medium text-ocean-dark hover:underline">· Giao bài</Link>}</li>)}
            {!items && <li className="text-slate">chưa có nội dung</li>}
          </ul>{teacher && <Notice className="mt-3">Thêm vào mục này: tải tài liệu hoặc soạn đề, chọn khối này và Khu vực “{SECTION_VI[sec]}”. Với đề kiểm tra, lưu thành bài kiểm tra rồi giao cho lớp để học sinh làm.</Notice>}</div>}
        </section>; })}
    </div>}</Load>
    {view && <Preview m={view} onClose={() => setView(null)} />}
  </Page>;
}

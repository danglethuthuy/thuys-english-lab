import { useState } from 'react'; import { Link, useParams } from 'react-router-dom'; import { LibraryBig, Languages, ClipboardList, Gamepad2, ChevronLeft, Eye, Download, ArrowRight } from 'lucide-react'; import { useApi, fmtDate, size } from '../api'; import { Page, Load, Btn, Badge, Notice, StatusBadge, btnClass } from '../ui'; import { Preview, CAT, icon } from './Library'; import { GameLoader } from './Games';
const GRADES = [9, 10, 11, 12] as const;
const TILE: Record<number, string> = { 9: 'from-[#2E86B5] to-[#5FB0D3]', 10: 'from-[#4F9E86] to-[#7FC9A6]', 11: 'from-[#C9762E] to-[#E0B24C]', 12: 'from-[#6E57A6] to-[#9A86D6]' };
const byGrade = (l: any[] | undefined, g: number) => (l ?? []).filter((x) => x.grade === g);

export function Grades() {
  const { grade } = useParams(); const g = grade ? +grade : null;
  const mats = useApi<any[]>('/materials'), vocab = useApi<any[]>('/vocab'), asg = useApi<any[]>('/my/assignments'), games = useApi<any[]>('/my/games');
  const gameOf = (x: number) => (games.data ?? []).find((v) => v.grade === x);
  if (g && GRADES.includes(g as any)) return <GradeDetail g={g} mats={mats} vocab={vocab} asg={asg} game={gameOf(g)} />;
  return <Page title="Khối học" sub="Chọn khối của em để vào học: tài liệu, từ vựng, bài tập và trò chơi của khối đó.">
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">{GRADES.map((x) => { const gm = gameOf(x); const n = [byGrade(mats.data, x).length && `${byGrade(mats.data, x).length} tài liệu`, byGrade(vocab.data, x).length && `${byGrade(vocab.data, x).length} bộ từ`, byGrade(asg.data, x).length && `${byGrade(asg.data, x).length} bài`, gm && (gm.vocab >= 4 || gm.grammar >= 1) && 'trò chơi'].filter(Boolean);
      return <Link key={x} to={`/khoi/${x}`} className={`group flex flex-col justify-between rounded-[22px] bg-gradient-to-br ${TILE[x]} p-6 text-white shadow-sm transition-transform hover:-translate-y-1`}><span className="font-display text-5xl font-bold leading-none drop-shadow-sm">{x}</span><span className="mt-6"><span className="block font-display text-xl font-bold">Khối {x}</span><span className="mt-1 block text-sm text-white/85">{n.length ? n.join(' · ') : 'Chưa có nội dung'}</span></span></Link>; })}</div>
  </Page>;
}

function Section({ icon: I, title, children, empty }: { icon: any; title: string; children: React.ReactNode; empty?: boolean }) {
  return <section className="panel p-5"><h2 className="mb-3 flex items-center gap-2 font-display text-lg font-bold"><I size={20} className="text-ocean-dark" />{title}</h2>{empty ? <p className="text-sm text-slate">Khối này chưa có nội dung ở mục này.</p> : children}</section>;
}

function GradeDetail({ g, mats, vocab, asg, game }: { g: number; mats: any; vocab: any; asg: any; game: any }) {
  const [view, setView] = useState<any>(null); const [play, setPlay] = useState<'vocab' | 'grammar' | null>(null);
  if (play) return <GameLoader kind={play} grade={g} onExit={() => setPlay(null)} />;
  const m = byGrade(mats.data, g), v = byGrade(vocab.data, g), a = byGrade(asg.data, g); const hasGame = game && (game.vocab >= 4 || game.grammar >= 1);
  return <Page title={`Khối ${g}`} sub="Tài liệu, từ vựng, bài tập và trò chơi dành cho khối này." actions={<Link to="/khoi" className={btnClass('soft', true)}><ChevronLeft size={18} />Tất cả các khối</Link>}>
    <Load r={asg}>{() => <div className="space-y-5">
      <Section icon={ClipboardList} title="Bài tập & Kiểm tra" empty={!a.length}><ul className="divide-y divide-[#e6eef3]">{a.map((x: any) => <li key={x.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3"><div className="min-w-0 flex-1 basis-56"><span className="font-medium [overflow-wrap:anywhere]">{x.title}</span><div className="mt-1"><StatusBadge s={x.status} /></div></div><Link to={x.kind === 'test' ? '/tests' : '/assignments'} className={btnClass('soft', true)}>{x.canStart ? 'Vào làm' : 'Xem'}<ArrowRight size={16} /></Link></li>)}</ul></Section>

      <Section icon={Gamepad2} title="Trò chơi" empty={!hasGame}><div className="grid gap-4 sm:grid-cols-2">{game?.vocab >= 4 && <button onClick={() => setPlay('vocab')} className="panel flex items-center gap-4 p-5 text-left transition-transform hover:-translate-y-0.5 hover:border-lagoon"><span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-[#2E86B5] to-[#5FB0D3] text-3xl">🎈</span><span><span className="block font-display text-lg font-bold">Chọc bóng bay</span><span className="block text-sm text-slate">Chọn từ tiếng Anh đúng nghĩa</span></span></button>}{game?.grammar >= 1 && <button onClick={() => setPlay('grammar')} className="panel flex items-center gap-4 p-5 text-left transition-transform hover:-translate-y-0.5 hover:border-lagoon"><span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-[#C9762E] to-[#E0B24C] text-3xl">🦴</span><span><span className="block font-display text-lg font-bold">Cho cún ăn</span><span className="block text-sm text-slate">Chọn đáp án đúng điền vào câu</span></span></button>}</div></Section>

      <Section icon={LibraryBig} title="Tài liệu" empty={!m.length}><ul className="divide-y divide-[#e6eef3]">{m.map((x: any) => { const I = icon(x.mime); return <li key={x.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3"><span className="grid size-10 shrink-0 place-items-center rounded-xl bg-mist text-ocean-dark"><I size={20} aria-hidden /></span><div className="min-w-0 flex-1 basis-56"><button onClick={() => setView(x)} className="text-left font-medium hover:underline [overflow-wrap:anywhere]">{x.title}</button><p className="text-sm text-slate">{[x.unit, CAT(x.category), size(x.size), fmtDate(x.createdAt)].filter(Boolean).join(', ')}</p></div><div className="flex gap-1"><Btn small v="ghost" onClick={() => setView(x)}><Eye size={17} />Xem</Btn><a href={`/api/materials/${x.id}/download`} className={btnClass('ghost', true)}><Download size={17} />Tải về</a></div></li>; })}</ul></Section>

      <Section icon={Languages} title="Từ vựng" empty={!v.length}><ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{v.map((s: any) => <li key={s.id}><Link to={'/vocabulary/' + s.id} className="panel flex h-full flex-col p-5 hover:border-lagoon"><span className="flex items-start justify-between gap-2"><span className="font-display text-lg font-bold leading-snug [overflow-wrap:anywhere]">{s.title}</span>{s.dueCount > 0 && <Badge className="bg-gold-soft text-gold-ink">{s.dueCount} cần ôn</Badge>}</span><span className="mt-1 text-sm text-slate">{[s.unit, `${s.wordCount} từ`].filter(Boolean).join(', ')}</span><span className="mt-3 text-sm">Đã học {s.learnedCount}/{s.wordCount}</span></Link></li>)}</ul></Section>
    </div>}</Load>
    {view && <Preview m={view} onClose={() => setView(null)} />}
  </Page>;
}

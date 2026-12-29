import { useEffect, useMemo, useRef, useState } from 'react'; import { Home, Star, Volume2, VolumeX, Bone, Dog, RefreshCw } from 'lucide-react'; import { get, useApi, strip } from '../api'; import { Btn, Empty, Load, Loading, Page, Rich, useUi } from '../ui'; import { Lumi } from '../brand'; import { celebrate, fail, playWin, sound, setSound } from '../celebrate';
interface Opt { id: string; label: string; correct: boolean } interface GQ { id: string; text?: string; html?: string; image?: string | null; options: Opt[] }
const mix = <T,>(a: T[]) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
const BALLOON = ['#2E86B5', '#5FB0D3', '#E08FA8', '#5FA98B', '#E0B24C', '#9A86D6'];
type Skin = { source: 'grammar' | 'vocab' | 'both'; title: string; inst: string; mascot: string; bg: string; oEmoji: string; done: string; classic?: boolean };
// Các skin dùng cơ chế "chọn đáp án đúng" (SkinArcade). vocab = lấy từ bộ từ vựng, grammar = lấy từ đề đã bật trò chơi.
const THEMES: Record<string, Skin> = {
  drum: { source: 'grammar', title: '🥁 Gõ trống', inst: '👉 Chọn đáp án đúng theo nhịp trống!', mascot: '🥁', bg: 'from-[#8a5a2b] to-[#d08a3e]', oEmoji: '🥁', done: 'Đúng nhịp! 🥁' },
  mole: { source: 'grammar', title: '🔨 Đập chuột chũi', inst: '👉 Đập đúng chú chuột mang đáp án đúng!', mascot: '🐹', bg: 'from-[#6b4f2a] to-[#b08948]', oEmoji: '🐹', done: 'Đập trúng rồi! 🔨' },
  timemachine: { source: 'grammar', title: '⏳ Cỗ máy thời gian', inst: '👉 Chọn đúng thì của động từ!', mascot: '⏳', bg: 'from-[#5a4a8a] to-[#9a86d6]', oEmoji: '⏳', done: 'Vượt thời gian! ⏳' },
  penalty: { source: 'grammar', title: '⚽ Sút phạt đền', inst: '👉 Chọn đáp án đúng để ghi bàn!', mascot: '⚽', bg: 'from-[#1f7a3d] to-[#5fc46e]', oEmoji: '⚽', done: 'Ghi bàn! ⚽' },
  dragon: { source: 'grammar', title: '🐉 Đấu rồng lửa', inst: '👉 Chọn đáp án đúng để phun lửa hạ rồng!', mascot: '🐉', bg: 'from-[#7a2e2e] to-[#d4572e]', oEmoji: '🔥', done: 'Trúng! Rồng mất máu 🔥' },
  fish: { source: 'grammar', title: '🎣 Câu cá', inst: '👉 Câu đúng chú cá mang đáp án đúng!', mascot: '🐟', bg: 'from-[#1f6f8b] to-[#5fc4c0]', oEmoji: '🐟', done: 'Câu trúng rồi! 🎣' },
  detective: { source: 'both', title: '🕵️ Thám tử truy tìm bí ẩn', inst: '👉 Trả lời đúng để mở khóa manh mối tiếp theo!', mascot: '🔎', bg: 'from-[#1f6e9c] to-[#5fb0d3]', oEmoji: '🔎', done: 'Bạn đã tìm ra manh mối! 🔎', classic: true },
  mountain: { source: 'grammar', title: '⛰️ Leo núi thiện nguyện', inst: '👉 Chọn đúng để leo lên đỉnh!', mascot: '🧗', bg: 'from-[#3d6b52] to-[#86c0a0]', oEmoji: '⛰️', done: 'Lên một bậc! ⛰️' },
  housework: { source: 'grammar', title: '🧹 Dọn nhà thần tốc', inst: '👉 Chọn đúng để dọn sạch nhà!', mascot: '🧹', bg: 'from-[#7a5a8a] to-[#c0a0d6]', oEmoji: '🧽', done: 'Sạch bong! 🧹' },
  recycle: { source: 'grammar', title: '♻️ Tái chế xanh', inst: '👉 Chọn đúng để tái chế!', mascot: '♻️', bg: 'from-[#2f7a4a] to-[#8ad0a0]', oEmoji: '♻️', done: 'Tái chế xong! ♻️' },
  supermarket: { source: 'vocab', title: '🛒 Đi siêu thị từ vựng', inst: '👉 Chọn từ đúng để bỏ vào giỏ!', mascot: '🛒', bg: 'from-[#2f8f6b] to-[#7fd0a0]', oEmoji: '🛒', done: 'Vào giỏ! 🛒' },
  race: { source: 'vocab', title: '🏎️ Đua xe từ vựng', inst: '👉 Chọn từ đúng để tăng tốc!', mascot: '🏎️', bg: 'from-[#2b4a6b] to-[#4d8fcf]', oEmoji: '🚦', done: 'Tăng tốc! 🏁' },
  path: { source: 'both', title: '✨ Con đường phép thuật', inst: '👉 Trả lời đúng để bước tiếp trên con đường phép thuật!', mascot: '✨', bg: 'from-[#1f6e9c] to-[#5fb0d3]', oEmoji: '✨', done: 'Bạn đã mở được cánh cổng phép thuật! ✨', classic: true },
  rocket: { source: 'both', title: '🚀 Khinh khí cầu vượt thử thách', inst: '👉 Trả lời đúng để khinh khí cầu bay cao hơn!', mascot: '🎈', bg: 'from-[#1f6e9c] to-[#5fb0d3]', oEmoji: '🎈', done: 'Khinh khí cầu đã đến đích! 🎈', classic: true },
  treasure: { source: 'both', title: '🗝️ Giải cứu kho báu', inst: '👉 Trả lời đúng để thu thập chìa khóa mở rương!', mascot: '🗝️', bg: 'from-[#1f6e9c] to-[#5fb0d3]', oEmoji: '🗝️', done: 'Bạn đã tìm thấy kho báu! 💎', classic: true },
  garden: { source: 'both', title: '🌷 Phục hồi khu vườn', inst: '👉 Chọn từ tiếng Anh đúng để khu vườn hồi sinh!', mascot: '🌷', bg: 'from-[#1f6e9c] to-[#5fb0d3]', oEmoji: '🌷', done: 'Khu vườn đã hồi sinh! 🌸', classic: true },
  bakery: { source: 'vocab', title: '🧁 Tiệm bánh tiếng Anh', inst: '👉 Chọn đúng từ để hoàn thành chiếc bánh!', mascot: '🧁', bg: 'from-[#1f6e9c] to-[#5fb0d3]', oEmoji: '🧁', done: 'Mẻ bánh hoàn hảo! 🧁', classic: true },
  lighthouse: { source: 'grammar', title: '🗼 Thắp sáng hải đăng', inst: '👉 Trả lời đúng để thắp sáng ngọn hải đăng!', mascot: '🗼', bg: 'from-[#1f6e9c] to-[#5fb0d3]', oEmoji: '🗼', done: 'Hải đăng đã sáng! ✨', classic: true },
};
// Nhãn cho các skin dùng cơ chế "sắp xếp câu" (SentenceGame)
const ORDER_LABELS: Record<string, string> = { sentence: '🧩 Sắp xếp câu', train: '🚂 Đoàn tàu hội thoại', postman: '💌 Bưu tá siêu tốc' };
type Card = { key: string; emoji: string; title: string; color: string; need: 'vocab' | 'grammar' | 'both' | 'synant' | 'sentence'; blurb: string };
const CATS: { cat: string; cards: Card[] }[] = [
  { cat: 'Phát âm', cards: [{ key: 'drum', emoji: '🥁', title: 'Gõ trống trọng âm', color: 'from-[#8a5a2b] to-[#d08a3e]', need: 'grammar', blurb: 'Chọn đáp án đúng theo nhịp trống.' }] },
  { cat: 'Từ vựng', cards: [
    { key: 'vocab', emoji: '🎈', title: 'Chọc bóng bay', color: 'from-[#2E86B5] to-[#5FB0D3]', need: 'vocab', blurb: 'Chọn từ tiếng Anh đúng nghĩa.' },
    { key: 'supermarket', emoji: '🛒', title: 'Đi siêu thị từ vựng', color: 'from-[#2f8f6b] to-[#7fd0a0]', need: 'vocab', blurb: 'Chọn đúng từ để bỏ vào giỏ hàng.' },
    { key: 'race', emoji: '🏎️', title: 'Đua xe từ vựng', color: 'from-[#2b4a6b] to-[#4d8fcf]', need: 'vocab', blurb: 'Chọn từ đúng để tăng tốc.' },
    { key: 'garden', emoji: '🌷', title: 'Khu vườn từ vựng', color: 'from-[#2E86B5] to-[#5FB0D3]', need: 'both', blurb: 'Chọn từ đúng để khu vườn nở hoa.' },
    { key: 'bakery', emoji: '🧁', title: 'Tiệm bánh tiếng Anh', color: 'from-[#2E86B5] to-[#5FB0D3]', need: 'vocab', blurb: 'Chọn đúng từ để hoàn thành chiếc bánh.' },
    { key: 'synant', emoji: '🧲', title: 'Nam châm đồng/trái nghĩa', color: 'from-[#2E9E8F] to-[#7FD0C0]', need: 'synant', blurb: 'Chọn từ đồng nghĩa rồi tới trái nghĩa.' },
  ] },
  { cat: 'Ngữ pháp', cards: [
    { key: 'grammar', emoji: '🦴', title: 'Cho cún ăn', color: 'from-[#C9762E] to-[#E0B24C]', need: 'grammar', blurb: 'Chọn đáp án đúng điền vào câu.' },
    { key: 'timemachine', emoji: '⏳', title: 'Cỗ máy thời gian', color: 'from-[#5a4a8a] to-[#9a86d6]', need: 'grammar', blurb: 'Chọn đúng thì của động từ.' },
    { key: 'penalty', emoji: '⚽', title: 'Sút phạt đền', color: 'from-[#1f7a3d] to-[#5fc46e]', need: 'grammar', blurb: 'Chọn đúng để ghi bàn.' },
    { key: 'dragon', emoji: '🐉', title: 'Đấu rồng lửa', color: 'from-[#7a2e2e] to-[#d4572e]', need: 'grammar', blurb: 'Chọn đúng để phun lửa hạ rồng.' },
    { key: 'mole', emoji: '🔨', title: 'Đập chuột chũi', color: 'from-[#6b4f2a] to-[#b08948]', need: 'grammar', blurb: 'Đập đúng chú chuột mang đáp án.' },
    { key: 'path', emoji: '✨', title: 'Con đường phép thuật', color: 'from-[#2E86B5] to-[#5FB0D3]', need: 'both', blurb: 'Trả lời đúng để bước qua từng chặng đường.' },
    { key: 'rocket', emoji: '🎈', title: 'Khinh khí cầu vượt thử thách', color: 'from-[#2E86B5] to-[#5FB0D3]', need: 'both', blurb: 'Trả lời đúng để khinh khí cầu bay cao.' },
    { key: 'treasure', emoji: '🗝️', title: 'Giải cứu kho báu', color: 'from-[#2E86B5] to-[#5FB0D3]', need: 'both', blurb: 'Thu thập chìa khóa để mở rương kho báu.' },
    { key: 'lighthouse', emoji: '🗼', title: 'Thắp sáng hải đăng', color: 'from-[#2E86B5] to-[#5FB0D3]', need: 'grammar', blurb: 'Trả lời đúng để thắp sáng ngọn hải đăng.' },
  ] },
  { cat: 'Đọc hiểu & quảng cáo', cards: [
    { key: 'fish', emoji: '🎣', title: 'Câu cá', color: 'from-[#1f6f8b] to-[#5fc4c0]', need: 'grammar', blurb: 'Câu đúng chú cá mang đáp án.' },
    { key: 'detective', emoji: '🔎', title: 'Thám tử truy tìm bí ẩn', color: 'from-[#2E86B5] to-[#5FB0D3]', need: 'both', blurb: 'Mỗi câu đúng hé lộ một manh mối.' },
    { key: 'mountain', emoji: '⛰️', title: 'Leo núi thiện nguyện', color: 'from-[#3d6b52] to-[#86c0a0]', need: 'grammar', blurb: 'Chọn đúng để leo lên đỉnh.' },
    { key: 'housework', emoji: '🧹', title: 'Dọn nhà thần tốc', color: 'from-[#7a5a8a] to-[#c0a0d6]', need: 'grammar', blurb: 'Chọn đúng để dọn sạch nhà.' },
    { key: 'recycle', emoji: '♻️', title: 'Tái chế xanh', color: 'from-[#2f7a4a] to-[#8ad0a0]', need: 'grammar', blurb: 'Chọn đúng để tái chế rác.' },
  ] },
  { cat: 'Sắp xếp câu', cards: [
    { key: 'sentence', emoji: '🧩', title: 'Sắp xếp câu', color: 'from-[#6E57A6] to-[#9A86D6]', need: 'sentence', blurb: 'Sắp xếp các mảnh thành câu đúng.' },
    { key: 'train', emoji: '🚂', title: 'Đoàn tàu hội thoại', color: 'from-[#2b6b8a] to-[#6fb0c0]', need: 'sentence', blurb: 'Nối các toa thành câu đúng.' },
    { key: 'postman', emoji: '💌', title: 'Bưu tá siêu tốc', color: 'from-[#b0486b] to-[#e08fa8]', need: 'sentence', blurb: 'Sắp xếp để gửi đúng lá thư.' },
  ] },
];
const NEEDMSG: Record<Card['need'], string> = { both: 'Giáo viên chưa mở học liệu từ vựng hoặc ngữ pháp cho khối này.', vocab: 'Cần ít nhất 4 từ vựng cho khối này.', grammar: 'Giáo viên chưa mở đề luyện cho khối này.', synant: 'Giáo viên chưa mở câu đồng/trái nghĩa cho khối này.', sentence: 'Giáo viên chưa mở câu sắp xếp cho khối này.' };
const ok = (x: any, need: Card['need']) => need === 'both' ? x.vocab >= 4 || x.grammar >= 1 : need === 'vocab' ? x.vocab >= 4 : need === 'synant' ? (x.synant ?? 0) >= 1 : need === 'sentence' ? x.sentence >= 1 : x.grammar >= 1;
const countOf = (x: any, need: Card['need']) => need === 'both' ? `${x.vocab} từ · ${x.grammar} câu ngữ pháp` : need === 'vocab' ? `${x.vocab} từ` : need === 'synant' ? `${x.synant} câu` : need === 'sentence' ? `${x.sentence} câu` : `${x.grammar} câu`;
export function Games({ base = '/my/games' }: { base?: string }) {
  const r = useApi<any[]>(base); const [play, setPlay] = useState<{ kind: string; grade: number; source?: 'vocab' | 'grammar' } | null>(null); const [skillChoice, setSkillChoice] = useState<{ kind: string; grade: number; vocab: number; grammar: number } | null>(null);
  if (skillChoice) return <Page title="Chọn nội dung luyện tập" sub="Bạn muốn thử thách bằng từ vựng hay ngữ pháp?"><div className="mx-auto grid w-full max-w-2xl gap-3 sm:grid-cols-2"><button disabled={skillChoice.vocab < 4} onClick={() => { setPlay({ kind: skillChoice.kind, grade: skillChoice.grade, source: 'vocab' }); setSkillChoice(null); }} className="panel p-5 text-left transition hover:border-lagoon disabled:opacity-50"><span className="mb-2 grid size-11 place-items-center rounded-xl bg-mist text-2xl">📚</span><span className="block font-display text-lg font-bold">Luyện từ vựng</span><span className="text-sm text-slate">{skillChoice.vocab} từ có sẵn · cần ít nhất 4 từ</span></button><button disabled={skillChoice.grammar < 1} onClick={() => { setPlay({ kind: skillChoice.kind, grade: skillChoice.grade, source: 'grammar' }); setSkillChoice(null); }} className="panel p-5 text-left transition hover:border-lagoon disabled:opacity-50"><span className="mb-2 grid size-11 place-items-center rounded-xl bg-mist text-2xl">✏️</span><span className="block font-display text-lg font-bold">Luyện ngữ pháp</span><span className="text-sm text-slate">{skillChoice.grammar} câu đã mở</span></button><Btn v="ghost" onClick={() => setSkillChoice(null)}>Quay lại</Btn></div></Page>;
  if (play) { const k = play.kind, close = () => setPlay(null);
    if (k in ORDER_LABELS) return <SentenceGame base={base} grade={play.grade} label={ORDER_LABELS[k]} onExit={close} />;
    if (k in THEMES) return <SkinLoader base={base} theme={{ ...THEMES[k], source: play.source ?? (THEMES[k].source === 'both' ? 'grammar' : THEMES[k].source) }} grade={play.grade} onExit={close} />;
    return <GameLoader base={base} kind={k as 'vocab' | 'grammar' | 'synant'} grade={play.grade} onExit={close} />;
  }
  return <Page title="Trò chơi" sub={base === '/my/games' ? 'Nhiều trò vui cùng một nội dung — chọn đúng để ghi sao!' : 'Xem thử các trò chơi đúng như học sinh sẽ thấy. Trò chơi xuất hiện theo khối khi đã có học liệu.'}><Load r={r}>{(l) => l.length ? <div className="space-y-8">{l.map((x: any) => <section key={x.grade}><h2 className="mb-4 font-display text-2xl font-bold">Khối {x.grade}</h2><div className="space-y-5">{CATS.map((g) => <div key={g.cat}><h3 className="mb-2 text-sm font-bold uppercase tracking-wide text-slate">{g.cat}</h3><div className="grid gap-4 sm:grid-cols-2">{g.cards.map((c) => { const can = ok(x, c.need); return <GameCard key={c.key} disabled={!can} emoji={c.emoji} title={c.title} desc={can ? `${c.blurb} ${countOf(x, c.need)}.` : NEEDMSG[c.need]} onPlay={() => c.need === 'both' ? setSkillChoice({ kind: c.key, grade: x.grade, vocab: x.vocab, grammar: x.grammar }) : setPlay({ kind: c.key, grade: x.grade })} />; })}</div></div>)}</div></section>)}</div> : <Empty pose="read" title="Chưa có trò chơi nào">Trò chơi xuất hiện khi giáo viên đã mở bộ từ vựng hoặc đề luyện cho khối của bạn.</Empty>}</Load></Page>;
}
function GameCard({ emoji, title, desc, disabled, onPlay }: { emoji: string; title: string; desc: string; disabled?: boolean; onPlay: () => void }) {
  return <button disabled={disabled} onClick={onPlay} className={`panel flex items-center gap-4 p-5 text-left transition-colors disabled:opacity-55 ${disabled ? '' : 'hover:border-lagoon hover:bg-foam'}`}><span className="grid size-14 shrink-0 place-items-center rounded-2xl border border-[#d3e1e9] bg-mist text-3xl text-deep">{emoji}</span><span className="min-w-0"><span className="block font-display text-lg font-bold text-deep">{title}</span><span className="block text-sm text-slate">{desc}</span></span></button>;
}
export function GameLoader({ kind, grade, onExit, base = '/my/games' }: { kind: 'vocab' | 'grammar' | 'synant'; grade: number; onExit: () => void; base?: string }) {
  const r = useApi<any>(`${base}/${kind}?grade=${grade}`); const [seed, setSeed] = useState(0);
  const questions = useMemo<GQ[]>(() => { if (!r.data) return []; void seed; if (kind === 'vocab') {
    const uniq = [...new Map((r.data.words as any[]).map((w) => [w.word.toLowerCase(), w])).values()]; const pool = mix(uniq); return pool.slice(0, 10).map((t: any, i) => { const others = mix(pool.filter((w: any) => w.word.toLowerCase() !== t.word.toLowerCase())).slice(0, 2); return { id: 'v' + i, text: `Từ tiếng Anh nào có nghĩa là “${t.meaning}”?`, image: t.imageFileId ? `/api/files/${t.imageFileId}` : null, options: mix([t, ...others]).map((w: any) => ({ id: w.word, label: w.word, correct: w.word === t.word })) }; });
  } const raw = r.data.questions as any[]; const src = kind === 'synant' ? raw : mix(raw); return src.slice(0, kind === 'synant' ? 60 : 10).map((qq: any, i) => ({ id: 'g' + i, html: qq.stem || 'Chọn đáp án đúng.', options: mix(qq.options as any[]).map((o: any, k: number) => ({ id: String(k), label: strip(o.content), correct: o.correct })), explanation: qq.explanation } as any)); }, [r.data, kind, seed]);
  if (r.error) return <div className="grid min-h-dvh place-items-center p-5"><Empty title="Không mở được trò chơi" action={<Btn onClick={onExit}>Về danh sách</Btn>}>{r.error.message}</Empty></div>;
  if (!r.data) return <Loading label="Đang mở trò chơi" />;
  if (!questions.length) return <div className="grid min-h-dvh place-items-center p-6 text-center"><div><Lumi pose="sit" className="mx-auto h-40" /><p className="mt-3 font-display text-xl font-bold">Chưa đủ nội dung cho trò chơi này.</p><Btn className="mt-5" onClick={onExit}>Về danh sách</Btn></div></div>;
  return <Arcade key={seed} kind={kind} questions={questions} onExit={onExit} onReplay={() => setSeed((s) => s + 1)} />;
}
function Arcade({ kind, questions, onExit, onReplay }: { kind: 'vocab' | 'grammar' | 'synant'; questions: GQ[]; onExit: () => void; onReplay: () => void }) {
  const [i, setI] = useState(0); const [stars, setStars] = useState(0); const [streak, setStreak] = useState(0); const [wrong, setWrong] = useState<string[]>([]); const [done, setDone] = useState(false); const [muted, setMuted] = useState(!sound.on); const [fed, setFed] = useState(false);
  const q = questions[i]; const balloon = kind === 'vocab'; const synant = kind === 'synant';
  const pick = (o: Opt, el: HTMLElement) => { if (done) return; if (o.correct) { setDone(true); if (!wrong.length) setStars((s) => s + 1); setFed(true); const ns = wrong.length ? 1 : streak + 1; setStreak(ns); celebrate(el, ns); } else { if (!wrong.includes(o.id)) setWrong((w) => [...w, o.id]); setStreak(0); fail(); } };
  const next = () => { if (i < questions.length - 1) { setI(i + 1); setWrong([]); setDone(false); setFed(false); } else { setI(questions.length); playWin(); } };
  useEffect(() => { if (!done) return; const h = (e: KeyboardEvent) => { if (e.code === 'Space' || e.key === ' ' || e.key === 'Enter') { e.preventDefault(); next(); } }; window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h); }, [done, i]);
  useEffect(() => { if (!done) return; const t = setTimeout(() => next(), balloon ? 1000 : 1600); return () => clearTimeout(t); }, [done, i]);
  const toggle = () => { setSound(muted); setMuted(!muted); };
  const Header = <header className="sticky top-0 z-10 flex items-center justify-center gap-3 bg-deep px-3 py-3 text-white"><button onClick={onExit} className="absolute left-3 inline-flex items-center gap-1.5 rounded-xl bg-white/12 px-3 py-2 text-sm font-medium hover:bg-white/20"><Home size={17} />Thoát</button><span className="inline-flex items-center gap-2 font-display text-lg font-bold">{balloon ? '🎈 Chọc bóng bay' : synant ? '🔁 Đồng nghĩa / Trái nghĩa' : '🦴 Cho cún ăn'}</span><span className="absolute right-3 flex items-center gap-2">{streak >= 2 && <span className="hidden items-center gap-1 rounded-xl bg-gold/25 px-2.5 py-2 text-sm font-bold text-gold sm:inline-flex">🔥 x{streak}</span>}<span className="inline-flex items-center gap-1 rounded-xl bg-white/12 px-3 py-2 font-semibold tabular-nums"><Star size={17} className="fill-gold text-gold" />{stars}</span><button onClick={toggle} aria-label={muted ? 'Bật âm thanh' : 'Tắt âm thanh'} className="grid size-10 place-items-center rounded-xl hover:bg-white/15">{muted ? <VolumeX size={19} /> : <Volume2 size={19} />}</button></span></header>;
  if (i >= questions.length) return <div className="flex min-h-dvh flex-col bg-foam">{Header}<div className="grid flex-1 place-items-center p-6 text-center"><div><Lumi pose="cheer" className="mx-auto h-44" /><p className="mt-3 font-display text-3xl font-bold">Hoàn thành!</p><p className="mt-1 flex items-center justify-center gap-1.5 text-lg">Bạn được <b className="inline-flex items-center gap-1 font-bold text-gold-ink"><Star size={20} className="fill-gold text-gold" />{stars}</b> sao</p><div className="mt-6 flex justify-center gap-2"><Btn onClick={onReplay}><RefreshCw size={18} />Chơi lại</Btn><Btn v="soft" onClick={onExit}>Trò chơi khác</Btn></div></div></div></div>;
  return <div className="flex min-h-dvh flex-col bg-foam">{Header}<div className="h-1.5 bg-deep/15"><div className="h-full bg-gold transition-all" style={{ width: `${(i / questions.length) * 100}%` }} /></div>
    <main className={`mx-auto flex w-full flex-1 flex-col px-4 py-6 ${balloon ? 'max-w-3xl' : 'max-w-2xl'}`}><p className="mb-2 text-center text-sm text-slate">Câu {i + 1}/{questions.length}</p>
      {(kind === 'grammar' || synant) && <p className="mx-auto mb-4 max-w-xl rounded-xl bg-lagoon/10 px-4 py-2 text-center text-sm font-semibold text-deep">{synant ? '👉 Đọc câu hỏi và chọn đáp án đúng (đồng nghĩa hoặc trái nghĩa).' : '👉 Đọc câu và chọn đáp án đúng để cho cún ăn.'}</p>}
      <div className="panel flex flex-col items-center p-6 text-center">{q.image && <img src={q.image} alt="" className="mb-3 h-24 rounded-xl object-contain" />}{balloon && !q.image && <div className="mb-2 text-5xl" aria-hidden>🎈</div>}{kind === 'grammar' && <Dog size={40} className={`mb-2 text-[#C9762E] ${fed ? 'wag' : 'bob'}`} aria-hidden />}{synant && <div className={`mb-2 text-4xl ${fed ? 'wag' : 'bob'}`} aria-hidden>🔁</div>}
        {q.text ? <p className="font-display text-xl font-bold leading-snug">{q.text}</p> : <Rich html={q.html!} className="text-[1.15rem] font-medium" />}
        <div data-opts className={`mt-6 w-full ${balloon ? 'grid grid-cols-2 justify-items-center gap-3 sm:gap-6' : 'grid gap-3 sm:grid-cols-3'}`}>{q.options.map((o, k) => { const isWrong = wrong.includes(o.id); const right = done && o.correct;
          if (balloon) return <button key={o.id} disabled={done || isWrong} onClick={(e) => pick(o, e.currentTarget)} style={{ width: 'clamp(68px, 10vw, 84px)' }} className={`group relative transition ${right ? 'popout' : isWrong ? 'opacity-40 shake' : done ? 'floataway' : 'hover:-translate-y-1'}`} aria-label={o.label}><svg viewBox="0 0 118 150" className="mx-auto h-auto w-full drop-shadow"><path d="M59 128 Q57 136 62 148" stroke="#9db4c3" strokeWidth="2" fill="none" /><ellipse cx="59" cy="62" rx="52" ry="62" fill={BALLOON[k % BALLOON.length]} /><ellipse cx="42" cy="40" rx="15" ry="22" fill="#ffffff" opacity=".28" /><path d="M53 123 L65 123 L59 132 Z" fill={BALLOON[k % BALLOON.length]} /></svg><span className="absolute inset-x-0 top-[34%] px-1 text-center text-[9px] font-bold text-white [overflow-wrap:anywhere] sm:text-[10px]">{o.label}</span></button>;
          return <button key={o.id} disabled={done || isWrong} onClick={(e) => pick(o, e.currentTarget)} className={`flex min-h-14 items-center justify-center gap-2 rounded-full border-2 px-4 py-2 font-medium transition ${right ? 'border-ok bg-ok-soft text-ok' : isWrong ? 'border-bad bg-bad-soft text-bad opacity-70' : 'border-[#c6d6e0] bg-white hover:-translate-y-0.5 hover:border-lagoon'}`}>{!synant && <Bone size={18} className="shrink-0 -rotate-45 text-[#C9762E]" />}{o.label}</button>; })}</div>
        {done && <div data-done className="mt-6 w-full"><p className="mb-3 font-display text-lg font-bold text-ok">{balloon ? 'Nổ trúng rồi! 🎉' : synant ? 'Chính xác! 🎉' : 'Cún ăn ngon lành! 🐶'}</p>{q.html && (() => { const ex = (questions[i] as any).explanation; return ex ? <Rich html={ex} className="mb-3 text-sm text-slate" /> : null; })()}<p className="text-sm text-slate">Tự chuyển sang câu tiếp theo…{!balloon && <> hoặc bấm <kbd className="rounded border border-silver bg-mist px-1.5 py-0.5 text-xs font-medium">Space</kbd> cho nhanh</>}</p></div>}
        {!done && wrong.length > 0 && <div className="mt-4 flex items-center justify-center gap-2 rounded-xl bg-warn-soft px-4 py-3 text-sm font-medium text-warn"><span className="text-2xl" aria-hidden>😢</span><span>Chưa chính xác đâu, không sao nhé! Hãy thử một đáp án khác 🌷</span></div>}
      </div></main></div>;
}

export function SentenceGame({ grade, onExit, base = '/my/games', label = '🧩 Sắp xếp câu' }: { grade: number; onExit: () => void; base?: string; label?: string }) {
  const r = useApi<any>(`${base}/sentence?grade=${grade}`); const [seed, setSeed] = useState(0);
  const items = useMemo(() => { void seed; if (!r.data) return []; return mix(r.data.questions as any[]).slice(0, 15).map((qq: any) => { const raw = (qq.sentence as string) || ''; const chunks = raw.includes('/') ? raw.split('/').map((s) => s.trim()).filter(Boolean) : raw.split(/\s+/).filter(Boolean); return { id: qq.id, sentence: chunks.join(' '), stem: qq.stem as string, explanation: qq.explanation as string, bank: mix(chunks.map((w: string, k: number) => ({ w, k }))) }; }); }, [r.data, seed]);
  if (!r.data && !r.error) return <Loading />;
  if (!items.length) return <div className="grid min-h-dvh place-items-center p-6 text-center"><div><Lumi pose="sit" className="mx-auto h-40" /><p className="mt-3 font-display text-xl font-bold">Chưa có câu sắp xếp cho khối này.</p><Btn className="mt-5" onClick={onExit}>Về danh sách</Btn></div></div>;
  return <SentenceArcade key={seed} items={items} label={label} onExit={onExit} onReplay={() => setSeed((s) => s + 1)} />;
}
function SentenceArcade({ items, onExit, onReplay, label = '🧩 Sắp xếp câu' }: { items: any[]; onExit: () => void; onReplay: () => void; label?: string }) {
  const [i, setI] = useState(0); const [picked, setPicked] = useState<number[]>([]); const [done, setDone] = useState(false); const [bad, setBad] = useState(false); const [stars, setStars] = useState(0); const [streak, setStreak] = useState(0); const [muted, setMuted] = useState(!sound.on);
  const it = items[i]; const panel = useRef<HTMLDivElement>(null); const toggle = () => { setSound(muted); setMuted(!muted); };
  const norm = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();
  const built = it ? picked.map((bi) => it.bank.find((x: any) => x.k === bi)?.w ?? '').join(' ') : '';
  const add = (bi: number) => { if (done) return; setBad(false); setPicked((p) => (p.includes(bi) ? p : [...p, bi])); };
  const removeAt = (idx: number) => { if (done) return; setBad(false); setPicked((p) => p.filter((_, k) => k !== idx)); };
  const check = () => { if (picked.length !== it.bank.length || done) return; if (norm(built) === norm(it.sentence)) { setDone(true); setStars((s) => s + 1); const ns = streak + 1; setStreak(ns); celebrate(panel.current as HTMLElement, ns); } else { setBad(true); setStreak(0); fail(); } };
  const next = () => { if (i < items.length - 1) { setI(i + 1); setPicked([]); setDone(false); setBad(false); } else { setI(items.length); playWin(); } };
  useEffect(() => { if (!done) return; const t = setTimeout(() => next(), 1400); const h = (e: KeyboardEvent) => { if (e.code === 'Space' || e.key === ' ' || e.key === 'Enter') { e.preventDefault(); next(); } }; window.addEventListener('keydown', h); return () => { clearTimeout(t); window.removeEventListener('keydown', h); }; }, [done, i]);
  const Header = <header className="sticky top-0 z-10 flex items-center justify-center gap-3 bg-deep px-3 py-3 text-white"><button onClick={onExit} className="absolute left-3 inline-flex items-center gap-1.5 rounded-xl bg-white/12 px-3 py-2 text-sm font-medium hover:bg-white/20"><Home size={17} />Thoát</button><span className="inline-flex items-center gap-2 font-display text-lg font-bold">{label}</span><span className="absolute right-3 flex items-center gap-2">{streak >= 2 && <span className="hidden items-center gap-1 rounded-xl bg-gold/25 px-2.5 py-2 text-sm font-bold text-gold sm:inline-flex">🔥 x{streak}</span>}<span className="inline-flex items-center gap-1 rounded-xl bg-white/12 px-3 py-2 font-semibold tabular-nums"><Star size={17} className="fill-gold text-gold" />{stars}</span><button onClick={toggle} aria-label={muted ? 'Bật âm thanh' : 'Tắt âm thanh'} className="grid size-10 place-items-center rounded-xl hover:bg-white/15">{muted ? <VolumeX size={19} /> : <Volume2 size={19} />}</button></span></header>;
  if (i >= items.length) return <div className="flex min-h-dvh flex-col bg-foam">{Header}<div className="grid flex-1 place-items-center p-6 text-center"><div><Lumi pose="cheer" className="mx-auto h-44" /><p className="mt-3 font-display text-3xl font-bold">Hoàn thành!</p><p className="mt-1 flex items-center justify-center gap-1.5 text-lg">Bạn được <b className="inline-flex items-center gap-1 font-bold text-gold-ink"><Star size={20} className="fill-gold text-gold" />{stars}</b> sao</p><div className="mt-6 flex justify-center gap-2"><Btn onClick={onReplay}><RefreshCw size={18} />Chơi lại</Btn><Btn v="soft" onClick={onExit}>Trò chơi khác</Btn></div></div></div></div>;
  return <div className="flex min-h-dvh flex-col bg-foam">{Header}<div className="h-1.5 bg-deep/15"><div className="h-full bg-gold transition-all" style={{ width: `${(i / items.length) * 100}%` }} /></div>
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col px-4 py-6"><p className="mb-4 text-center text-sm text-slate">Câu {i + 1}/{items.length}</p>
      <div ref={panel} className="panel p-6"><p className="mb-4 text-center font-display text-lg font-bold">{it.stem && it.stem !== 'Sắp xếp các từ thành câu đúng.' ? it.stem : 'Sắp xếp các từ thành câu đúng'}</p>
        <div className={`min-h-16 rounded-2xl border-2 border-dashed p-3 ${done ? 'border-ok bg-ok-soft' : bad ? 'border-bad bg-bad-soft' : 'border-[#c6d6e0] bg-mist'}`}>{picked.length ? <div className="flex flex-wrap gap-2">{picked.map((bi, idx) => <button key={idx} disabled={done} onClick={() => removeAt(idx)} className="rounded-xl bg-white px-3 py-2 font-medium shadow-sm ring-1 ring-[#c6d6e0] hover:ring-lagoon">{it.bank.find((x: any) => x.k === bi)?.w}</button>)}</div> : <p className="py-2 text-center text-sm text-slate">Bấm các từ bên dưới để xếp thành câu.</p>}</div>
        <div data-bank className="mt-5 flex flex-wrap justify-center gap-2">{it.bank.map((b: any) => { const used = picked.includes(b.k); return <button key={b.k} disabled={used || done} onClick={(e) => { add(b.k); void e; }} className={`rounded-xl px-3 py-2 font-medium transition ${used ? 'invisible' : 'bg-lagoon text-white hover:-translate-y-0.5'}`}>{b.w}</button>; })}</div>
        {done ? <div className="mt-6 text-center"><p className="mb-2 font-display text-lg font-bold text-ok">Chính xác! 🎉</p>{it.explanation && <Rich html={it.explanation} className="mb-3 text-sm text-slate" />}<p className="text-sm text-slate">Tự chuyển sang câu tiếp theo… hoặc bấm <kbd className="rounded border border-silver bg-mist px-1.5 py-0.5 text-xs font-medium">Space</kbd> cho nhanh</p></div>
          : <div className="mt-6 flex items-center justify-center gap-3"><Btn disabled={picked.length !== it.bank.length} onClick={() => check()}>Kiểm tra</Btn>{picked.length > 0 && <Btn v="ghost" onClick={() => setPicked([])}>Xoá hết</Btn>}</div>}
        {bad && !done && <div className="mt-4 flex items-center justify-center gap-2 rounded-xl bg-warn-soft px-4 py-3 text-center text-sm font-medium text-warn"><span className="text-2xl" aria-hidden>🥺</span><span>Gần đúng rồi! Thử sắp xếp lại nhé 🌼</span></div>}
      </div></main></div>;
}

// ---- Các skin trò chơi mới (dùng lại nội dung đề/khối đã tải lên) ----
function toQuestions(data: any, source: 'grammar' | 'vocab'): GQ[] {
  if (!data) return [];
  if (source === 'vocab') {
    const uniq = [...new Map((data.words as any[]).map((w) => [w.word.toLowerCase(), w])).values()]; const pool = mix(uniq);
    return pool.slice(0, 10).map((t: any, i) => { const others = mix(pool.filter((w: any) => w.word.toLowerCase() !== t.word.toLowerCase())).slice(0, 2); return { id: 'v' + i, text: `Từ tiếng Anh nào có nghĩa là “${t.meaning}”?`, image: t.imageFileId ? `/api/files/${t.imageFileId}` : null, options: mix([t, ...others]).map((w: any) => ({ id: w.word, label: w.word, correct: w.word === t.word })) } as GQ; });
  }
  return mix(data.questions as any[]).slice(0, 10).map((qq: any, i) => ({ id: 'g' + i, html: qq.stem || 'Chọn đáp án đúng.', options: mix(qq.options as any[]).map((o: any, k: number) => ({ id: String(k), label: strip(o.content), correct: o.correct })), explanation: qq.explanation } as any));
}
function SkinLoader({ theme, grade, onExit, base = '/my/games' }: { theme: Omit<Skin, 'source'> & { source: 'grammar' | 'vocab' }; grade: number; onExit: () => void; base?: string }) {
  const r = useApi<any>(`${base}/${theme.source}?grade=${grade}`); const [seed, setSeed] = useState(0);
  const questions = useMemo<GQ[]>(() => { void seed; return toQuestions(r.data, theme.source); }, [r.data, theme.source, seed]);
  if (r.error) return <div className="grid min-h-dvh place-items-center p-5"><Empty title="Không mở được trò chơi" action={<Btn onClick={onExit}>Về danh sách</Btn>}>{r.error.message}</Empty></div>;
  if (!r.data) return <Loading label="Đang mở trò chơi" />;
  if (!questions.length) return <div className="grid min-h-dvh place-items-center p-6 text-center"><div><Lumi pose="sit" className="mx-auto h-40" /><p className="mt-3 font-display text-xl font-bold">Chưa đủ nội dung cho trò chơi này.</p><Btn className="mt-5" onClick={onExit}>Về danh sách</Btn></div></div>;
  return <SkinArcade key={seed} theme={theme} questions={questions} onExit={onExit} onReplay={() => setSeed((s) => s + 1)} />;
}
function SkinArcade({ theme, questions, onExit, onReplay }: { theme: Skin; questions: GQ[]; onExit: () => void; onReplay: () => void }) {
  const [i, setI] = useState(0); const [stars, setStars] = useState(0); const [streak, setStreak] = useState(0); const [wrong, setWrong] = useState<string[]>([]); const [done, setDone] = useState(false); const [muted, setMuted] = useState(!sound.on); const [react, setReact] = useState<'none' | 'win' | 'miss'>('none');
  const q = questions[i]; const pct = i / questions.length;
  const pick = (o: Opt, el: HTMLElement) => { if (done) return; if (o.correct) { setDone(true); if (!wrong.length) setStars((s) => s + 1); const ns = wrong.length ? 1 : streak + 1; setStreak(ns); setReact('win'); celebrate(el, ns); } else { if (!wrong.includes(o.id)) setWrong((w) => [...w, o.id]); setStreak(0); setReact('miss'); fail(); setTimeout(() => setReact('none'), 500); } };
  const next = () => { if (i < questions.length - 1) { setI(i + 1); setWrong([]); setDone(false); setReact('none'); } else { setI(questions.length); playWin(); } };
  useEffect(() => { if (!done) return; const h = (e: KeyboardEvent) => { if (e.code === 'Space' || e.key === ' ' || e.key === 'Enter') { e.preventDefault(); next(); } }; window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h); }, [done, i]);
  useEffect(() => { if (!done) return; const t = setTimeout(() => next(), 1300); return () => clearTimeout(t); }, [done, i]);
  const toggle = () => { setSound(muted); setMuted(!muted); };
  const cols = q && q.options.length <= 3 ? 'sm:grid-cols-3' : 'sm:grid-cols-2';
  const Header = <header className="sticky top-0 z-10 flex items-center justify-center gap-3 bg-deep px-3 py-3 text-white"><button onClick={onExit} className="absolute left-3 inline-flex items-center gap-1.5 rounded-xl bg-white/12 px-3 py-2 text-sm font-medium hover:bg-white/20"><Home size={17} />Thoát</button><span className="inline-flex items-center gap-2 font-display text-lg font-bold">{theme.title}</span><span className="absolute right-3 flex items-center gap-2">{streak >= 2 && <span className="hidden items-center gap-1 rounded-xl bg-gold/25 px-2.5 py-2 text-sm font-bold text-gold sm:inline-flex">🔥 x{streak}</span>}<span className="inline-flex items-center gap-1 rounded-xl bg-white/12 px-3 py-2 font-semibold tabular-nums"><Star size={17} className="fill-gold text-gold" />{stars}</span><button onClick={toggle} aria-label={muted ? 'Bật âm thanh' : 'Tắt âm thanh'} className="grid size-10 place-items-center rounded-xl hover:bg-white/15">{muted ? <VolumeX size={19} /> : <Volume2 size={19} />}</button></span></header>;
  if (i >= questions.length) return <div className="flex min-h-dvh flex-col bg-foam">{Header}<div className="grid flex-1 place-items-center p-6 text-center"><div><Lumi pose="cheer" className="mx-auto h-44" /><p className="mt-3 font-display text-3xl font-bold">Hoàn thành!</p><p className="mt-1 flex items-center justify-center gap-1.5 text-lg">Bạn được <b className="inline-flex items-center gap-1 font-bold text-gold-ink"><Star size={20} className="fill-gold text-gold" />{stars}</b> sao</p><div className="mt-6 flex justify-center gap-2"><Btn onClick={onReplay}><RefreshCw size={18} />Chơi lại</Btn><Btn v="soft" onClick={onExit}>Trò chơi khác</Btn></div></div></div></div>;
  // Dùng chung sân khấu panel của website gốc; mỗi trò chỉ có một chỉ báo tiến độ nhỏ.
  const stage = () => {
    // Giữ nguyên sân khấu của các trò chơi cũ; chỉ các trò mới dùng panel đồng bộ TEL.
    if (!theme.classic) {
      if (theme.source === 'vocab') return <div className={`relative mb-4 h-20 overflow-hidden rounded-2xl bg-gradient-to-br ${theme.bg}`}><div className="absolute bottom-2 left-0 h-1 w-full bg-white/30" /><div className="absolute bottom-1 text-4xl transition-all duration-500" style={{ left: `calc(${Math.min(pct * 100, 92)}% )` }}>{theme.mascot}</div><span className="absolute right-3 top-2 text-2xl">🏁</span></div>;
      if (theme.mascot === '🐉') return <div className={`mb-4 flex items-center gap-3 rounded-2xl bg-gradient-to-br ${theme.bg} p-3 text-white`}><div className={`text-5xl ${react === 'win' ? 'shake' : 'bob'}`}>{theme.mascot}</div><div className="flex-1"><div className="mb-1 text-sm font-semibold">Máu rồng</div><div className="h-3 w-full rounded-full bg-white/25"><div className="h-full rounded-full bg-[#ffd36e] transition-all duration-500" style={{ width: `${Math.max(100 - pct * 100, 6)}%` }} /></div></div>{react === 'win' && <span className="text-3xl">🔥</span>}</div>;
      return <div className={`mb-4 grid place-items-center rounded-2xl bg-gradient-to-br ${theme.bg} p-4`}><div className={`text-5xl ${react === 'win' ? 'popout' : 'bob'}`}>{theme.mascot}</div></div>;
    }
    const progress = Math.round((i / questions.length) * 100);
    const detail = theme.mascot === '✨' ? `Chặng ${i + 1}/${questions.length}`
      : theme.mascot === '🎈' ? `Độ cao ${progress}%`
      : theme.mascot === '🗝️' ? `Chìa khóa ${i}/${questions.length}`
      : theme.mascot === '🔎' ? `Manh mối ${i}/${questions.length}`
      : theme.mascot === '🌷' ? `Khu vườn hồi sinh ${progress}%`
      : `Tiến độ ${i}/${questions.length}`;
    const icon = theme.mascot === '🎈' ? '🎈' : theme.mascot;
    return <div className="panel mb-4 flex items-center gap-3 px-4 py-3">
      <span className={`grid size-11 shrink-0 place-items-center rounded-xl bg-mist text-2xl ${react === 'win' ? 'pop' : ''}`} aria-hidden>{icon}</span>
      <div className="min-w-0 flex-1">
        <div className="mb-1 flex items-center justify-between gap-3 text-sm"><span className="font-semibold text-deep">{detail}</span><span className="tabular-nums text-slate">{i}/{questions.length}</span></div>
        <div className="h-2 overflow-hidden rounded-full bg-mist"><div className="h-full rounded-full bg-ocean transition-all duration-500" style={{ width: `${progress}%` }} /></div>
      </div>
      {theme.mascot === '🗝️' && <span className="text-xl" aria-hidden>{progress >= 100 ? '💎' : '🔒'}</span>}
      {theme.mascot === '🌷' && <span className="text-xl" aria-hidden>{progress >= 100 ? '🌸' : '🌱'}</span>}
      {theme.mascot === '🔎' && <span className="text-xl" aria-hidden>{progress >= 100 ? '📜' : '🗂️'}</span>}
    </div>;
  };
  return <div className="flex min-h-dvh flex-col bg-foam">{Header}<div className="h-1.5 bg-deep/15"><div className="h-full bg-gold transition-all" style={{ width: `${pct * 100}%` }} /></div>
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col px-4 py-6"><p className="mb-2 text-center text-sm text-slate">Câu {i + 1}/{questions.length}</p>
      <p className="mx-auto mb-4 max-w-xl rounded-xl bg-lagoon/10 px-4 py-2 text-center text-sm font-semibold text-deep">{theme.inst}</p>
      {stage()}
      <div className="panel flex flex-col items-center p-6 text-center">{q.image && <img src={q.image} alt="" className="mb-3 h-24 rounded-xl object-contain" />}
        {q.text ? <p className="font-display text-xl font-bold leading-snug">{q.text}</p> : <Rich html={q.html!} className="text-[1.15rem] font-medium" />}
        <div data-opts className={`mt-6 grid w-full gap-3 ${cols}`}>{q.options.map((o) => { const isWrong = wrong.includes(o.id); const right = done && o.correct;
          return <button key={o.id} disabled={done || isWrong} onClick={(e) => pick(o, e.currentTarget)} className={`flex min-h-16 flex-col items-center justify-center gap-1 rounded-2xl border-2 px-4 py-3 font-medium transition ${right ? 'border-ok bg-ok-soft text-ok popout' : isWrong ? 'border-bad bg-bad-soft text-bad opacity-50 shake' : 'border-[#c6d6e0] bg-white hover:-translate-y-0.5 hover:border-lagoon'}`}><span className="text-2xl" aria-hidden>{right ? (theme.mascot === '🐹' ? '🔨' : theme.mascot === '🐟' ? '🪝' : '✅') : theme.oEmoji}</span><span className="[overflow-wrap:anywhere]">{o.label}</span></button>; })}</div>
        {done && <div data-done className="mt-6 w-full"><p className="mb-3 font-display text-lg font-bold text-ok">{theme.done}</p>{q.html && (() => { const ex = (questions[i] as any).explanation; return ex ? <Rich html={ex} className="mb-3 text-sm text-slate" /> : null; })()}<p className="text-sm text-slate">Tự chuyển sang câu tiếp theo… hoặc bấm <kbd className="rounded border border-silver bg-mist px-1.5 py-0.5 text-xs font-medium">Space</kbd> cho nhanh</p></div>}
        {!done && wrong.length > 0 && <div className="mt-4 flex items-center justify-center gap-2 rounded-xl bg-warn-soft px-4 py-3 text-sm font-medium text-warn"><span className="text-2xl" aria-hidden>😢</span><span>Chưa chính xác đâu, không sao nhé! Hãy thử một đáp án khác 🌷</span></div>}
      </div></main></div>;
}

import { useId } from 'react';
/** Biểu tượng TEL: sách mở, đôi tai thỏ vươn lên từ gáy sách, ánh sao ở giữa. */
export function Mark({ size = 40, className = '' }: { size?: number; className?: string }) {
  const i = useId();
  return <svg width={size} height={size} viewBox="0 0 96 96" className={className} role="img" aria-label="Biểu tượng TEL"><defs><linearGradient id={i + 'a'} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#4FA6CB" /><stop offset="1" stopColor="#114467" /></linearGradient><linearGradient id={i + 'b'} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff" /><stop offset="1" stopColor="#D3E9F4" /></linearGradient></defs>
    <circle cx="48" cy="48" r="47" fill={`url(#${i}a)`} />
    <path d="M45.5 60C36 48 29.500 31 33 18.500C34 14.500 38 14.500 40 18C45 27 47 44 47 60Z" fill={`url(#${i}b)`} /><path d="M50.500 60C60 48 66.500 31 63 18.500C62 14.500 58 14.500 56 18C51 27 49 44 49 60Z" fill={`url(#${i}b)`} />
    <path d="M43 52C38.500 43 35 32 36.200 23" stroke="#8CC3DA" strokeWidth="2.200" fill="none" strokeLinecap="round" /><path d="M53 52C57.500 43 61 32 59.800 23" stroke="#8CC3DA" strokeWidth="2.200" fill="none" strokeLinecap="round" />
    <path d="M48 62C39 54.500 26 53 15 56.500V77C26 73.500 39 75 48 82Z" fill="#fff" /><path d="M48 62C57 54.500 70 53 81 56.500V77C70 73.500 57 75 48 82Z" fill="#E3F1F8" /><path d="M21 62.500C29 61 37 62.500 43 66M21 68.500C29 67 37 68.500 43 72M75 62.500C67 61 59 62.500 53 66M75 68.500C67 67 59 68.500 53 72" stroke="#8DB9CF" strokeWidth="1.800" fill="none" strokeLinecap="round" />
    <path d="M48 24Q48.900 31.100 56 32Q48.900 32.900 48 40Q47.100 32.900 40 32Q47.100 31.100 48 24Z" fill="#E8CB88" />
  </svg>;
}
export function Logo({ light = false, size = 44, stacked = false }: { light?: boolean; size?: number; stacked?: boolean }) {
  return <span className={`inline-flex items-center gap-3 ${stacked ? 'flex-col text-center' : ''}`}><Mark size={size} /><span className={`font-display leading-[1.08] ${light ? 'text-white' : 'text-ink'}`} style={{ fontSize: size * 0.43 }}><span className="block font-semibold tracking-[0.02em]">THUY’S</span><span className="block font-semibold tracking-[0.02em] whitespace-nowrap">ENGLISH LAB</span></span></span>;
}
export type Pose = 'read' | 'sit' | 'cheer';
/** Lumi, chú thỏ trắng đồng hành (ảnh linh vật do giáo viên cung cấp). */
export function Lumi({ pose, className = '' }: { pose?: Pose; className?: string }) {
  void pose; return <img src="/lumi.webp" alt="Lumi, chú thỏ đồng hành" draggable={false} className={`pointer-events-none select-none object-contain ${className}`} />;
}

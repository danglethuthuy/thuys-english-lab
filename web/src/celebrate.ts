/** Âm thanh báo đúng/sai và hiệu ứng tung hô. Tất cả tạo bằng mã, không cần file âm thanh, chạy được khi ngoại tuyến. */
let actx: AudioContext | null = null;
const read = () => { try { return localStorage.getItem('tel:sound') !== 'off'; } catch { return true; } };
export const sound = { on: read() };
export function setSound(on: boolean) { sound.on = on; try { localStorage.setItem('tel:sound', on ? 'on' : 'off'); } catch { /* bộ nhớ bị chặn */ } }
function ctx(): AudioContext | null { try { actx ??= new (window.AudioContext || (window as any).webkitAudioContext)(); if (actx.state === 'suspended') void actx.resume(); return actx; } catch { return null; } }
function tone(a: AudioContext, freq: number, start: number, dur: number, gain = 0.26, type: OscillatorType = 'sine') { const o = a.createOscillator(), g = a.createGain(); o.type = type; o.frequency.value = freq; g.gain.setValueAtTime(0.0001, start); g.gain.exponentialRampToValueAtTime(gain, start + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, start + dur); o.connect(g).connect(a.destination); o.start(start); o.stop(start + dur + 0.02); }
/** Giai điệu đúng vui tươi: chuỗi nốt trưởng ngắn, sáng và có điểm nhấn khi trả lời liên tiếp. */
export function playCorrect(streak = 0) {
  if (!sound.on) return;
  const a = ctx(); if (!a) return;
  const t = a.currentTime; const lift = 1 + Math.min(streak, 8) * 0.025;
  [659.25, 783.99, 987.77, 1318.51].forEach((f, i) => tone(a, f * lift, t + i * 0.075, 0.24, 0.16, 'triangle'));
  tone(a, 1567.98 * lift, t + 0.34, 0.38, 0.12, 'sine');
  if (streak >= 3) tone(a, 1975.53 * lift, t + 0.42, 0.34, 0.09, 'triangle');
}
/** nhạc hiệu ngắn khi hoàn thành cả bài */
export function playWin() { if (!sound.on) return; const a = ctx(); if (!a) return; const t = a.currentTime; [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => tone(a, f, t + i * 0.1, 0.32, 0.17, 'triangle')); [523.25, 659.25, 783.99, 1046.5].forEach((f) => tone(a, f, t + 0.56, 0.7, 0.12)); }
/** Phản hồi sai kiểu giọng ngạc nhiên vui nhộn: “Ơ… ờ!”; fallback bằng hai nốt trượt xuống. */
export function playWrong() {
  if (!sound.on || typeof window === 'undefined') return;
  try {
    if ('speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined') {
      const voices = window.speechSynthesis.getVoices();
      const vi = voices.find((v) => v.lang.toLowerCase().startsWith('vi'));
      if (vi) {
        window.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance('Ơ… ờ!');
        u.lang = 'vi-VN'; u.voice = vi; u.rate = 1.08; u.pitch = 1.35; u.volume = 0.82;
        window.speechSynthesis.speak(u);
        return;
      }
    }
  } catch { /* dùng âm thanh tổng hợp nếu TTS không khả dụng */ }
  const a = ctx(); if (!a) return;
  const t = a.currentTime;
  tone(a, 520, t, 0.15, 0.12, 'triangle');
  tone(a, 350, t + 0.14, 0.24, 0.10, 'triangle');
}
const reduced = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };
const COLORS = ['#1f6e9c', '#5fb0d3', '#d9bc7a', '#1d7a55', '#f4b8c0', '#ffffff'];
/** bắn giấy màu từ vị trí một phần tử (hoặc giữa màn hình) */
export function confetti(el?: HTMLElement | null) {
  if (reduced() || typeof document === 'undefined') return;
  const r = el?.getBoundingClientRect(); const ox = r ? r.left + r.width / 2 : innerWidth / 2; const oy = r ? r.top + r.height / 2 : innerHeight / 3;
  const c = document.createElement('canvas'); c.setAttribute('data-confetti', ''); c.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:70'; const dpr = Math.min(devicePixelRatio || 1, 2); c.width = innerWidth * dpr; c.height = innerHeight * dpr; const g = c.getContext('2d')!; g.scale(dpr, dpr); document.body.appendChild(c);
  const N = 90; const P = Array.from({ length: N }, () => { const ang = -Math.PI / 2 + (Math.random() - 0.5) * 2.1; const sp = 6 + Math.random() * 9; return { x: ox, y: oy, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, g: 0.28 + Math.random() * 0.12, w: 5 + Math.random() * 6, h: 7 + Math.random() * 7, rot: Math.random() * 6.3, vr: (Math.random() - 0.5) * 0.5, col: COLORS[(Math.random() * COLORS.length) | 0], life: 0 }; });
  const start = performance.now(); const MAX = 1300;
  const frame = (now: number) => { const t = now - start; g.clearRect(0, 0, innerWidth, innerHeight); let alive = false; for (const p of P) { p.life = t; if (p.y > innerHeight + 20) continue; alive = true; p.vy += p.g; p.x += p.vx; p.y += p.vy; p.vx *= 0.99; p.rot += p.vr; const fade = Math.max(0, 1 - t / MAX); g.save(); g.globalAlpha = fade; g.translate(p.x, p.y); g.rotate(p.rot); g.fillStyle = p.col; g.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); g.restore(); } if (alive && t < MAX) requestAnimationFrame(frame); else c.remove(); };
  requestAnimationFrame(frame);
}
/** Mưa biểu tượng rơi từ trên xuống (hoa, tuyết, bong bóng… hoặc đá khi sai). */
function fall(glyphs: string[], count: number, opts: { size?: number; sway?: number; grav?: number; dur?: number } = {}) {
  if (reduced() || typeof document === 'undefined') return;
  const c = document.createElement('canvas'); c.setAttribute('data-confetti', ''); c.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:70'; const dpr = Math.min(devicePixelRatio || 1, 2); c.width = innerWidth * dpr; c.height = innerHeight * dpr; const g = c.getContext('2d')!; g.scale(dpr, dpr); g.textAlign = 'center'; g.textBaseline = 'middle'; document.body.appendChild(c);
  const size = opts.size ?? 30, grav = opts.grav ?? 0.08, sway = opts.sway ?? 1.1, DUR = opts.dur ?? 2600;
  const P = Array.from({ length: count }, () => ({ x: Math.random() * innerWidth, y: -20 - Math.random() * innerHeight * 0.5, vy: 1 + Math.random() * 2.2, ph: Math.random() * 6.3, amp: sway * (6 + Math.random() * 10), rot: Math.random() * 6.3, vr: (Math.random() - 0.5) * 0.14, sz: size * (0.7 + Math.random() * 0.7), gl: glyphs[(Math.random() * glyphs.length) | 0] }));
  const start = performance.now();
  const frame = (now: number) => { const t = now - start; g.clearRect(0, 0, innerWidth, innerHeight); let alive = false; for (const p of P) { p.vy += grav; p.y += p.vy; p.ph += 0.05; p.x += Math.sin(p.ph) * (p.amp * 0.06); p.rot += p.vr; if (p.y < innerHeight + 30) alive = true; const fade = Math.max(0, 1 - t / DUR); g.save(); g.globalAlpha = fade; g.translate(p.x, p.y); g.rotate(p.rot); g.font = `${p.sz}px serif`; g.fillText(p.gl, 0, 0); g.restore(); } if (alive && t < DUR) requestAnimationFrame(frame); else c.remove(); };
  requestAnimationFrame(frame);
}
const GOOD = ['🌸', '🌼', '🌷', '💮', '🌺', '🏵️'];
const BAD = ['😢', '😞', '🥺', '💧', '☁️'];
/** Rắc hoa khi trả lời đúng. */
export function rainGood() { fall(GOOD, 72, { size: 34, grav: 0.075, sway: 1.6, dur: 2600 }); }
/** Biểu tượng buồn rơi nhẹ khi trả lời sai, không dùng hình phạt gây áp lực. */
export function rainBad() { fall(BAD, 14, { size: 34, grav: 0.065, sway: 0.8, dur: 1700 }); }
/** Đáp án đúng: âm thanh vui + giấy màu + mưa hoa. */
export function celebrate(el?: HTMLElement | null, streak = 0) { playCorrect(streak); confetti(el); rainGood(); }
/** Đáp án sai: âm báo nhẹ + biểu tượng buồn. */
export function fail() { playWrong(); rainBad(); }

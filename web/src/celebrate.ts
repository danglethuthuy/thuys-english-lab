/** Âm thanh báo đúng/sai và hiệu ứng tung hô. Tất cả tạo bằng mã, không cần file âm thanh, chạy được khi ngoại tuyến. */
let actx: AudioContext | null = null;
const read = () => { try { return localStorage.getItem('tel:sound') !== 'off'; } catch { return true; } };
export const sound = { on: read() };
export function setSound(on: boolean) { sound.on = on; try { localStorage.setItem('tel:sound', on ? 'on' : 'off'); } catch { /* bộ nhớ bị chặn */ } }
function ctx(): AudioContext | null { try { actx ??= new (window.AudioContext || (window as any).webkitAudioContext)(); if (actx.state === 'suspended') void actx.resume(); return actx; } catch { return null; } }
function tone(a: AudioContext, freq: number, start: number, dur: number, gain = 0.18, type: OscillatorType = 'sine') { const o = a.createOscillator(), g = a.createGain(); o.type = type; o.frequency.value = freq; g.gain.setValueAtTime(0.0001, start); g.gain.exponentialRampToValueAtTime(gain, start + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, start + dur); o.connect(g).connect(a.destination); o.start(start); o.stop(start + dur + 0.02); }
/** hợp âm đi lên vui tai */
export function playCorrect() { if (!sound.on) return; const a = ctx(); if (!a) return; const t = a.currentTime; [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(a, f, t + i * 0.085, 0.3)); }
/** nốt trầm nhẹ, không gắt, báo chưa đúng */
export function playWrong() { if (!sound.on) return; const a = ctx(); if (!a) return; const t = a.currentTime; const o = a.createOscillator(), g = a.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(311, t); o.frequency.exponentialRampToValueAtTime(196, t + 0.22); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.14, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.26); o.connect(g).connect(a.destination); o.start(t); o.stop(t + 0.3); }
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
/** đáp án đúng: vừa reo vừa bắn giấy */
export function celebrate(el?: HTMLElement | null) { playCorrect(); confetti(el); }

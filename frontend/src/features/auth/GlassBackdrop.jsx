import { cn } from '@/lib/cn';

const STYLES = `
@keyframes edg-drift { 0%, 100% { transform: translate3d(0, 0, 0) scale(1); } 50% { transform: translate3d(4%, -3%, 0) scale(1.08); } }
@keyframes edg-twinkle { 0%, 100% { opacity: .15; transform: scale(.6); } 50% { opacity: .9; transform: scale(1); } }
@keyframes edg-welcome { from { opacity: 0; transform: scale(.92); filter: blur(6px); } to { opacity: 1; transform: none; filter: none; } }
@keyframes edg-reveal-out { from { opacity: 1; } to { opacity: 0; } }
.edg-drift { animation: edg-drift 14s ease-in-out infinite; }
.edg-twinkle { animation: edg-twinkle 3.2s ease-in-out infinite; }
.edg-welcome { animation: edg-welcome .55s cubic-bezier(.22,1,.36,1) both; }
.edg-reveal-out { animation: edg-reveal-out .7s ease .25s both; }
@media (prefers-reduced-motion: reduce) {
  .edg-drift, .edg-twinkle, .edg-welcome { animation: none; }
  .edg-reveal-out { animation-duration: .01s; animation-delay: 0s; }
}
`;

const TILES = {
  backgroundImage:
    'linear-gradient(rgba(148,197,255,.07) 1px, transparent 1px), linear-gradient(90deg, rgba(148,197,255,.07) 1px, transparent 1px), linear-gradient(135deg, rgba(255,255,255,.035) 0%, transparent 55%, rgba(0,0,0,.18) 100%)',
  backgroundSize: '72px 72px',
  maskImage: 'radial-gradient(90% 80% at 50% 45%, #000 35%, transparent 100%)',
  WebkitMaskImage: 'radial-gradient(90% 80% at 50% 45%, #000 35%, transparent 100%)',
};

const SPARKS = [
  [8, 14, 0],
  [22, 72, 1.1],
  [35, 28, 2.3],
  [48, 86, 0.6],
  [63, 12, 1.7],
  [74, 58, 2.8],
  [86, 32, 0.3],
  [92, 78, 1.4],
  [15, 46, 2],
  [56, 44, 2.6],
  [80, 92, 0.9],
  [40, 6, 1.9],
];

export function GlassStyles() {
  return <style>{STYLES}</style>;
}

export function GlassBackdrop({ className }) {
  return (
    <div
      className={cn('pointer-events-none absolute inset-0 overflow-hidden', className)}
      style={{ background: 'radial-gradient(120% 90% at 50% 0%, #17293b 0%, #0d1724 50%, #070d15 100%)' }}
      aria-hidden
    >
      <GlassStyles />
      <div className="absolute inset-0" style={TILES} />
      <div className="edg-drift absolute -top-1/4 left-1/2 size-[70vmax] -translate-x-1/2 rounded-full bg-cyan-400/10 blur-[90px]" />
      <div className="edg-drift absolute -bottom-1/3 -left-1/4 size-[55vmax] rounded-full bg-blue-500/10 blur-[100px]" style={{ animationDelay: '-7s' }} />
      {SPARKS.map(([left, top, wait]) => (
        <span
          key={`${left}-${top}`}
          className="edg-twinkle absolute size-1 rounded-full bg-cyan-200 shadow-[0_0_10px_3px_rgba(103,232,249,.55)]"
          style={{ left: `${left}%`, top: `${top}%`, animationDelay: `${wait}s` }}
        />
      ))}
    </div>
  );
}

export function GlassWelcome({ name, className, style }) {
  return (
    <div className={cn('pointer-events-none absolute inset-0 flex items-center justify-center px-6', className)} style={style} aria-hidden>
      <p className="text-center text-4xl font-semibold tracking-tight text-white drop-shadow-[0_0_24px_rgba(103,232,249,.55)] md:text-5xl">
        {name || 'EDUBIT'}
        <span className="mt-3 block text-sm font-semibold tracking-[0.35em] text-cyan-300 uppercase">Bienvenido</span>
      </p>
    </div>
  );
}

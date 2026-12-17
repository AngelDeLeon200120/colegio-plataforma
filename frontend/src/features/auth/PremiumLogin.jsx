import { useLayoutEffect, useRef, useState } from 'react';
import { AlertCircle, Eye, EyeOff, Loader2 } from 'lucide-react';
import logo from '@/assets/edubit-logo.png';
import { cn } from '@/lib/cn';
import { GlassBackdrop, GlassWelcome } from './GlassBackdrop';
import { shatterGlass } from './glassShatter';

const STYLES = `
@keyframes plg-card { from { opacity: 0; transform: translateY(24px) scale(.97); } to { opacity: 1; transform: none; } }
@keyframes plg-rise { from { opacity: 0; transform: translateY(12px); } to { opacity: 1; transform: none; } }
@keyframes plg-logo { from { opacity: 0; transform: translateY(-10px) scale(.94); } to { opacity: 1; transform: none; } }
@keyframes plg-glow { from { opacity: 0; } to { opacity: 1; } }
@keyframes plg-sheen { 0%, 62% { transform: translateX(-120%) skewX(-18deg); } 100% { transform: translateX(260%) skewX(-18deg); } }
@keyframes plg-ring { from { transform: translate(-50%, -50%) scale(.4); opacity: .95; } to { transform: translate(-50%, -50%) scale(9); opacity: 0; } }
@keyframes plg-core { from { transform: translate(-50%, -50%) scale(.6); opacity: .9; } to { transform: translate(-50%, -50%) scale(2.6); opacity: 0; } }
.plg-card { animation: plg-card .9s cubic-bezier(.16,1,.3,1) both; will-change: transform, opacity; }
.plg-rise { animation: plg-rise .7s cubic-bezier(.16,1,.3,1) both; }
.plg-logo { animation: plg-logo .9s cubic-bezier(.16,1,.3,1) both; }
.plg-glow { animation: plg-glow 1.1s ease-out both; }
.plg-sheen { animation: plg-sheen 7s cubic-bezier(.45,0,.25,1) 1.4s infinite; }
.plg-ring { animation: plg-ring .95s cubic-bezier(.2,.7,.3,1) both; }
.plg-core { animation: plg-core .5s ease-out both; }
@media (prefers-reduced-motion: reduce) {
  .plg-card, .plg-rise, .plg-logo, .plg-glow, .plg-sheen { animation: none; }
}
`;

const inputClass =
  'h-11 w-full rounded-xl border border-white/15 bg-white/[.06] px-3.5 text-[15px] text-white shadow-[inset_0_1px_0_rgba(255,255,255,.06)] transition placeholder:text-slate-400/70 focus:border-cyan-300/70 focus:bg-white/[.09] focus:ring-4 focus:ring-cyan-400/15 focus:outline-none aria-invalid:border-rose-400/70 aria-invalid:ring-4 aria-invalid:ring-rose-500/15';

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const delay = (ms) => ({ animationDelay: `${ms}ms` });

function GlassField({ id, label, error, wait, children }) {
  return (
    <div className="plg-rise space-y-1.5" style={delay(wait)}>
      <label htmlFor={id} className="block text-sm font-medium text-slate-200">
        {label}
      </label>
      {children}
      {error && <p className="text-xs text-rose-300">{error}</p>}
    </div>
  );
}

function Ripple({ x, y, onDone }) {
  return (
    <div className="pointer-events-none fixed z-50" style={{ left: x, top: y }} aria-hidden>
      <span className="plg-core absolute size-16 rounded-full bg-[radial-gradient(circle,rgba(165,243,252,.75)_0%,rgba(34,211,238,.25)_45%,transparent_70%)]" />
      {[0, 130, 260].map((wait) => (
        <span
          key={wait}
          className="plg-ring absolute size-8 rounded-full border-2 border-cyan-200 shadow-[0_0_14px_2px_rgba(34,211,238,.7),inset_0_0_10px_rgba(34,211,238,.6)]"
          style={{ animationDelay: `${wait}ms` }}
          onAnimationEnd={wait === 260 ? onDone : undefined}
        />
      ))}
    </div>
  );
}

export function PremiumLogin({ schoolName, form, leaving }) {
  const { hostSchool, ids, schoolSlug, setSchoolSlug, email, setEmail, password, setPassword, showPassword, setShowPassword } = form;
  const { submitting, onSubmit, fieldError, generalError } = form;
  const [ripples, setRipples] = useState([]);
  const cardRef = useRef(null);
  const canvasRef = useRef(null);
  const origin = useRef(null);

  useLayoutEffect(() => {
    if (!leaving || !cardRef.current || !canvasRef.current) return undefined;
    const rect = cardRef.current.getBoundingClientRect();
    const point = origin.current ?? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    return shatterGlass(canvasRef.current, rect, point);
  }, [leaving]);

  const pulse = (event) => {
    if (reducedMotion()) return;
    const box = event.currentTarget.getBoundingClientRect();
    const pointer = event.detail > 0 && (event.clientX || event.clientY);
    const x = pointer ? event.clientX : box.left + box.width / 2;
    const y = pointer ? event.clientY : box.top + box.height / 2;
    origin.current = { x, y };
    const id = `${Date.now()}-${Math.random()}`;
    setRipples((list) => [...list, { id, x, y }]);
  };

  return (
    <div className="relative isolate flex min-h-full items-center justify-center overflow-hidden px-4 py-10 text-slate-100">
      <style>{STYLES}</style>
      <GlassBackdrop className="-z-10" />

      <div
        ref={cardRef}
        className={cn(
          'relative w-full max-w-sm overflow-hidden rounded-[28px] border border-white/20 bg-white/[.07] p-7 shadow-[0_30px_80px_-20px_rgba(0,0,0,.65),inset_0_1px_0_rgba(255,255,255,.18)] backdrop-blur-xl sm:p-9',
          leaving ? 'invisible' : 'plg-card',
        )}
      >
        <div
          className="pointer-events-none absolute inset-0 rounded-[28px] bg-[linear-gradient(140deg,rgba(255,255,255,.14)_0%,transparent_38%,transparent_70%,rgba(103,232,249,.08)_100%)]"
          aria-hidden
        />

        <div className="plg-glow pointer-events-none absolute inset-x-0 top-0 h-56 overflow-hidden sm:h-60" aria-hidden>
          <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(244,251,255,.97)_0%,rgba(214,244,251,.9)_32%,rgba(56,204,236,.55)_60%,rgba(34,211,238,0)_100%)]" />
          <div className="absolute inset-x-0 bottom-6 mx-auto h-24 w-3/4 rounded-full bg-cyan-400/35 blur-2xl" />
          <div className="plg-sheen absolute inset-y-0 left-0 w-1/3 bg-[linear-gradient(90deg,transparent,rgba(255,255,255,.55),transparent)]" />
        </div>

        <div className="relative flex flex-col items-center text-center">
          <img src={logo} alt="EDUBIT · Educación inteligente" className="plg-logo h-auto w-56 max-w-full sm:w-64" style={delay(180)} />
          <h1
            className="plg-rise mt-6 text-[34px] leading-tight font-semibold tracking-tight text-white drop-shadow-[0_2px_10px_rgba(8,47,73,.55)] sm:text-4xl"
            style={delay(300)}
          >
            Iniciar sesión
          </h1>
        </div>

        <form onSubmit={onSubmit} noValidate className="relative mt-7 space-y-4">
          {generalError && (
            <p role="alert" className="flex items-start gap-2 rounded-xl bg-rose-500/10 px-3 py-2.5 text-sm text-rose-200 ring-1 ring-rose-400/30">
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              {generalError}
            </p>
          )}

          {!hostSchool && (
            <GlassField id={ids.school} label="Código del colegio" error={fieldError('schoolSlug')} wait={380}>
              <input
                id={ids.school}
                name="schoolSlug"
                value={schoolSlug}
                onChange={(event) => setSchoolSlug(event.target.value)}
                placeholder="ej. demo"
                autoComplete="organization"
                autoCapitalize="none"
                spellCheck={false}
                required
                aria-invalid={Boolean(fieldError('schoolSlug'))}
                className={inputClass}
              />
            </GlassField>
          )}

          <GlassField id={ids.email} label="Correo electrónico" error={fieldError('email')} wait={450}>
            <input
              id={ids.email}
              name="email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="nombre@colegio.edu"
              autoComplete="username"
              required
              aria-invalid={Boolean(fieldError('email'))}
              className={inputClass}
            />
          </GlassField>

          <GlassField id={ids.password} label="Contraseña" error={fieldError('password')} wait={520}>
            <div className="relative">
              <input
                id={ids.password}
                name="password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Contraseña"
                autoComplete="current-password"
                required
                aria-invalid={Boolean(fieldError('password'))}
                className={cn(inputClass, 'pr-11')}
              />
              <button
                type="button"
                onClick={() => setShowPassword((value) => !value)}
                aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-xl text-slate-300 hover:text-white"
              >
                {showPassword ? <EyeOff className="size-[18px]" /> : <Eye className="size-[18px]" />}
              </button>
            </div>
          </GlassField>

          <div className="plg-rise pt-2" style={delay(600)}>
            <button
              type="submit"
              disabled={submitting}
              onClick={pulse}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[linear-gradient(180deg,#5eead4_0%,#22d3ee_45%,#0ea5e9_100%)] text-base font-semibold text-[#06202b] shadow-[0_0_24px_-2px_rgba(34,211,238,.75),inset_0_1px_0_rgba(255,255,255,.55)] transition hover:shadow-[0_0_36px_2px_rgba(34,211,238,.85),inset_0_1px_0_rgba(255,255,255,.55)] hover:brightness-110 active:scale-[.98] focus-visible:ring-4 focus-visible:ring-cyan-300/40 focus-visible:outline-none disabled:opacity-85"
            >
              {submitting && <Loader2 className="size-5 animate-spin" aria-hidden />}
              Entrar
            </button>
          </div>
        </form>

        <p style={delay(680)} className="plg-rise relative mt-6 text-center text-xs leading-relaxed text-slate-300/80">
          ¿Olvidaste tu contraseña? Pide a la administración de tu colegio que la restablezca.
        </p>
      </div>

      {ripples.map((ripple) => (
        <Ripple key={ripple.id} x={ripple.x} y={ripple.y} onDone={() => setRipples((list) => list.filter((item) => item.id !== ripple.id))} />
      ))}

      <canvas ref={canvasRef} className="pointer-events-none fixed inset-0 z-40 size-full" aria-hidden />
      {leaving && <GlassWelcome name={schoolName} className="edg-welcome fixed z-30" style={{ animationDelay: '520ms' }} />}
    </div>
  );
}

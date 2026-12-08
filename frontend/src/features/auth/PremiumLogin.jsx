import { AlertCircle, Building2, Eye, EyeOff, Loader2, Mail } from 'lucide-react';
import { cn } from '@/lib/cn';
import whiteLogo from '@/assets/tecnoedu-logo-blanco.png';

const SERIF = { fontFamily: "Georgia, 'Times New Roman', serif" };

const STYLES = `
@keyframes plp-blade { 0% { transform: translateX(-100%); } 100% { transform: translateX(0); } }
@keyframes plp-cover { from { clip-path: polygon(50% 0, 100% 0, 100% 100%, 63% 100%); } to { clip-path: polygon(-30% 0, 100% 0, 100% 100%, -15% 100%); } }
@keyframes plp-fade { from { opacity: 0; } to { opacity: 1; } }
@keyframes plp-rise { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: translateY(0); } }
@keyframes plp-card { from { opacity: 0; transform: translateY(18px) scale(.985); } to { opacity: 1; transform: none; } }
.plp-card { animation: plp-card .7s cubic-bezier(.22,1,.36,1) both; }
.plp-blade { animation: plp-blade 1.25s cubic-bezier(.65,0,.25,1) .1s both; }
.plp-cover { animation: plp-cover .75s cubic-bezier(.65,0,.35,1) both; }
.plp-cover-text { animation: plp-fade .4s ease .3s both; }
.plp-rise { animation: plp-rise .7s cubic-bezier(.22,1,.36,1) both; }
@media (min-width: 768px) {
  .plp-blade-shape { clip-path: polygon(50% 0, 100% 0, 100% 100%, 63% 100%); }
  .plp-blade-edge { clip-path: polygon(49.3% 0, 50.5% 0, 63.5% 100%, 62.3% 100%); }
}
@media (prefers-reduced-motion: reduce) {
  .plp-card, .plp-blade, .plp-rise, .plp-cover, .plp-cover-text { animation: none; }
}
`;

const delay = (ms) => ({ animationDelay: `${ms}ms` });

function UnderlineField({ id, label, icon, error, children }) {
  return (
    <div className="plp-rise" style={delay(icon.delay)}>
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <div className={cn('flex items-center gap-3 border-b transition-colors focus-within:border-[#b07a2a]', error ? 'border-red-400' : 'border-[#cdbb9c]')}>
        {children}
        {icon.node}
      </div>
      {error && <p className="mt-1.5 text-xs text-red-700">{error}</p>}
    </div>
  );
}

const fieldClass = 'h-12 w-full min-w-0 flex-1 bg-transparent text-[15px] text-[#14261f] placeholder:text-[#8a7f6d] focus:outline-none';

export function PremiumLogin({ schoolName, form, leaving }) {
  const { hostSchool, ids, schoolSlug, setSchoolSlug, email, setEmail, password, setPassword, showPassword, setShowPassword } = form;
  const { submitting, onSubmit, fieldError, generalError } = form;

  return (
    <div
      className="flex min-h-full items-center justify-center px-4 py-10"
      style={{ background: 'radial-gradient(120% 90% at 50% 0%, #143a2e 0%, #0b1f19 45%, #050c0a 100%)' }}
    >
      <style>{STYLES}</style>
      <div className="plp-card relative grid w-full max-w-5xl overflow-hidden rounded-[28px] shadow-[0_40px_120px_-30px_rgba(0,0,0,.7)] md:min-h-[560px] md:grid-cols-[minmax(0,47%)_1fr]">
        <div
          className="absolute inset-0 hidden md:block"
          style={{ background: 'linear-gradient(135deg, #faf6ee 0%, #f2eadb 55%, #ece2cf 100%)' }}
          aria-hidden
        />

        <section className="plp-blade pointer-events-none relative z-10 order-first overflow-hidden md:absolute md:inset-0 md:order-none">
          <div
            className="plp-blade-edge absolute inset-0 hidden md:block"
            style={{ background: 'linear-gradient(180deg, #e2b25c 0%, #b07a2a 100%)' }}
            aria-hidden
          />
          <div
            className="plp-blade-shape relative flex h-full flex-col justify-center px-8 py-10 md:items-end md:px-0"
            style={{ background: 'radial-gradient(120% 120% at 85% 15%, #1d5a47 0%, #0f3a2e 45%, #08251d 100%)' }}
          >
            <div className="md:w-[40%] md:pr-10 lg:pr-14">
              <p className="plp-rise text-[11px] font-semibold tracking-[0.35em] text-[#e2b25c] uppercase" style={delay(1050)}>
                {schoolName}
              </p>
              <h2 className="plp-rise mt-5 text-5xl leading-[1.05] text-[#f6f1e7] md:text-6xl" style={{ ...SERIF, ...delay(1150) }}>
                Bienvenido
                <span className="block text-[#e2b25c] italic">de nuevo.</span>
              </h2>
              <p className="plp-rise mt-6 max-w-sm text-[15px] leading-relaxed text-[#d9e3dc]/80" style={delay(1250)}>
                Tus cursos, tareas y mensajes te esperan justo donde los dejaste.
              </p>
            </div>
          </div>
        </section>

        <div className="relative bg-[#faf6ee] px-8 py-10 md:bg-transparent md:px-10 md:py-16 lg:px-14">
          <div className="plp-rise" style={delay(650)}>
            <h1 className="text-3xl font-semibold tracking-tight text-[#14261f]">Iniciar sesión</h1>
            <span className="mt-3 block h-[3px] w-14 rounded-full bg-[#b07a2a]" aria-hidden />
          </div>

          <form onSubmit={onSubmit} noValidate className="mt-10 max-w-sm space-y-7">
            {generalError && (
              <p role="alert" className="flex items-start gap-2 rounded-xl bg-red-50 px-3 py-2.5 text-sm text-red-700 ring-1 ring-red-100">
                <AlertCircle className="mt-0.5 size-4 shrink-0" />
                {generalError}
              </p>
            )}

            {!hostSchool && (
              <UnderlineField
                id={ids.school}
                label="Código del colegio"
                error={fieldError('schoolSlug')}
                icon={{ delay: 730, node: <Building2 className="size-5 shrink-0 text-[#6f6656]" aria-hidden /> }}
              >
                <input
                  id={ids.school}
                  name="schoolSlug"
                  value={schoolSlug}
                  onChange={(event) => setSchoolSlug(event.target.value)}
                  placeholder="Código del colegio"
                  autoComplete="organization"
                  autoCapitalize="none"
                  spellCheck={false}
                  required
                  aria-invalid={Boolean(fieldError('schoolSlug'))}
                  className={fieldClass}
                />
              </UnderlineField>
            )}

            <UnderlineField
              id={ids.email}
              label="Correo electrónico"
              error={fieldError('email')}
              icon={{ delay: 810, node: <Mail className="size-5 shrink-0 text-[#6f6656]" aria-hidden /> }}
            >
              <input
                id={ids.email}
                name="email"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="Correo electrónico"
                autoComplete="username"
                required
                aria-invalid={Boolean(fieldError('email'))}
                className={fieldClass}
              />
            </UnderlineField>

            <UnderlineField
              id={ids.password}
              label="Contraseña"
              error={fieldError('password')}
              icon={{
                delay: 890,
                node: (
                  <button
                    type="button"
                    onClick={() => setShowPassword((value) => !value)}
                    aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                    className="rounded-md p-1 text-[#6f6656] hover:text-[#14261f]"
                  >
                    {showPassword ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
                  </button>
                ),
              }}
            >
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
                className={fieldClass}
              />
            </UnderlineField>

            <div className="plp-rise pt-2" style={delay(970)}>
              <button
                type="submit"
                disabled={submitting}
                className="flex h-14 w-full items-center justify-center gap-2 rounded-full text-[17px] font-semibold text-white shadow-[0_14px_30px_-12px_rgba(8,37,29,.8)] transition hover:brightness-110 focus-visible:ring-4 focus-visible:ring-[#e2b25c]/40 focus-visible:outline-none disabled:opacity-80"
                style={{ background: 'linear-gradient(180deg, #14483a 0%, #0a2a21 100%)' }}
              >
                {submitting && <Loader2 className="size-5 animate-spin" aria-hidden />}
                Entrar
              </button>
            </div>
          </form>

          <p className="plp-rise mt-8 max-w-sm text-sm text-[#5c5547]" style={delay(1050)}>
            <span className="font-semibold text-[#9a6a22] underline decoration-[#b07a2a] decoration-2 underline-offset-4">¿Olvidaste tu contraseña?</span> Pide
            a la administración de tu colegio que la restablezca.
          </p>
        </div>
      </div>
      {leaving && (
        <div className="fixed inset-0 z-50" aria-hidden>
          <div className="plp-cover absolute inset-0" style={{ background: 'linear-gradient(180deg, #e2b25c 0%, #b07a2a 100%)' }} />
          <div
            className="plp-cover absolute inset-0 flex items-center justify-center"
            style={{ background: 'radial-gradient(120% 120% at 70% 20%, #1d5a47 0%, #0f3a2e 45%, #08251d 100%)', animationDelay: '22ms' }}
          >
            <div className="plp-cover-text text-center">
              <img src={whiteLogo} alt="" className="mx-auto w-[min(50vw,12rem)]" />
              <span className="mt-5 block text-sm font-semibold tracking-[0.35em] text-[#e2b25c] uppercase" style={{ fontFamily: 'Roboto, ui-sans-serif, system-ui, sans-serif' }}>
                Bienvenido
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

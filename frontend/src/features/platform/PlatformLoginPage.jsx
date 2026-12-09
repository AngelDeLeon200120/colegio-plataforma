import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router';
import logo from '@/assets/tecnoedu-logo.png';
import { Button } from '@/components/ui/Button';
import { Field, FormError, inputClass } from '@/components/ui/Field';
import { FullScreenLoader } from '@/features/auth/RequireAuth';
import { platformApiClient } from './api';
import { usePlatformStore } from './store';
import { usePlatformSession } from './usePlatformSession';

export function PlatformLoginPage() {
  const status = usePlatformSession();
  const setSession = usePlatformStore((state) => state.setSession);
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  if (status === 'loading') return <FullScreenLoader />;
  if (status === 'authenticated') return <Navigate to="/plataforma" replace />;

  const onSubmit = async (event) => {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      setSession(await platformApiClient.login({ email, password }));
      navigate('/plataforma', { replace: true });
    } catch (err) {
      setError(err);
      setPassword('');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-full items-center justify-center bg-[#faf6ee] px-4 py-12">
      <div className="w-full max-w-sm">
        <img src={logo} alt="TecnoEdu · Educación inteligente" className="mx-auto mb-6 w-48" />
        <form onSubmit={onSubmit} className="space-y-4 rounded-xl border border-[#e2b25c]/60 bg-white p-6 shadow-sm">
          <div>
            <h1 className="text-lg font-semibold text-zinc-900">Panel de la plataforma</h1>
            <p className="mt-0.5 text-sm text-zinc-500">Solo para el equipo de TecnoEdu.</p>
          </div>
          <FormError error={error} />
          <Field label="Correo">
            {(id) => (
              <input id={id} type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} className={inputClass} />
            )}
          </Field>
          <Field label="Contraseña">
            {(id) => (
              <input
                id={id}
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className={inputClass}
              />
            )}
          </Field>
          <Button type="submit" variant="primary" loading={submitting} className="w-full">
            Entrar
          </Button>
        </form>
      </div>
    </div>
  );
}

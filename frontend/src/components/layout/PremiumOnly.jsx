import { Lock } from 'lucide-react';
import { Link } from 'react-router';
import { usePremium } from '@/features/auth/plan';

export function PremiumOnly({ children }) {
  const premium = usePremium();
  if (premium) return children;
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-6 py-16 text-center">
      <span className="flex size-14 items-center justify-center rounded-full bg-amber-50 text-amber-600 ring-1 ring-amber-200">
        <Lock className="size-6" />
      </span>
      <h1 className="mt-5 text-2xl text-zinc-900">Disponible en el plan Premium</h1>
      <p className="mt-2 max-w-md text-sm text-zinc-600">
        Tu colegio tiene el plan Estándar. Para usar esta sección, la administración del colegio puede solicitar el plan Premium.
      </p>
      <Link to="/home" className="mt-6 text-sm font-medium text-brand-700 hover:underline">
        Volver al inicio
      </Link>
    </div>
  );
}

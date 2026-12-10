import { useEffect, useRef } from 'react';
import logo from '@/assets/tecnoedu-logo.png';
import { cn } from '@/lib/cn';
import { ErrorAnimation } from './ErrorAnimation';
import { dropGravityLogo } from './gravityLogo';

export function ErrorScreen({ title, message, children, fullScreen = false, className }) {
  const screen = useRef(null);
  useEffect(() => dropGravityLogo(screen.current, logo, { label: 'TecnoEdu · Educación inteligente' }), []);

  return (
    <div
      ref={screen}
      role="alert"
      className={cn(
        'relative flex flex-col items-center justify-center overflow-hidden px-6 py-10 text-center',
        fullScreen ? 'min-h-dvh bg-white' : 'min-h-[60vh] flex-1',
        className,
      )}
    >
      <ErrorAnimation className="max-w-64 sm:max-w-72" />
      <h1 className="mt-2 text-xl font-semibold text-zinc-900">{title}</h1>
      {message && <p className="mt-2 max-w-md text-sm text-zinc-500">{message}</p>}
      {children && <div className="mt-6 flex flex-wrap items-center justify-center gap-2">{children}</div>}
    </div>
  );
}

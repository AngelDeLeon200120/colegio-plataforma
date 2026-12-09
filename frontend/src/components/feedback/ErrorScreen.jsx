import { cn } from '@/lib/cn';
import { ErrorAnimation } from './ErrorAnimation';

export function ErrorScreen({ title, message, children, fullScreen = false, className }) {
  return (
    <div
      role="alert"
      className={cn('flex flex-col items-center justify-center px-6 py-10 text-center', fullScreen ? 'min-h-dvh bg-white' : 'min-h-[60vh]', className)}
    >
      <ErrorAnimation className="max-w-64 sm:max-w-72" />
      <h1 className="mt-2 text-xl font-semibold text-zinc-900">{title}</h1>
      {message && <p className="mt-2 max-w-md text-sm text-zinc-500">{message}</p>}
      {children && <div className="mt-6 flex flex-wrap items-center justify-center gap-2">{children}</div>}
    </div>
  );
}

import { Home, RotateCw } from 'lucide-react';
import { isRouteErrorResponse, Link, useRouteError } from 'react-router';
import { Button } from '@/components/ui/Button';
import { ErrorScreen } from './ErrorScreen';

export function NotFoundPage({ fullScreen = false }) {
  return (
    <ErrorScreen fullScreen={fullScreen} title="Página no encontrada" message="La dirección no existe o cambió. Revisa el enlace o vuelve al inicio.">
      <Link to="/" className="inline-flex h-9 items-center gap-2 rounded-full bg-brand-600 px-5 text-sm font-medium text-white hover:bg-brand-700">
        <Home className="size-4" /> Ir al inicio
      </Link>
    </ErrorScreen>
  );
}

const isStaleBuild = (error) => /dynamically imported module|Importing a module script failed|Failed to fetch dynamically/i.test(String(error?.message ?? ''));

export function RouteErrorPage() {
  const error = useRouteError();
  if (isRouteErrorResponse(error) && error.status === 404) return <NotFoundPage fullScreen />;

  return (
    <ErrorScreen
      fullScreen
      title={isStaleBuild(error) ? 'Hay una versión nueva' : 'Algo salió mal'}
      message={
        isStaleBuild(error)
          ? 'La plataforma se actualizó mientras la tenías abierta. Vuelve a cargar para usar la versión nueva.'
          : 'No pudimos mostrar esta pantalla. Vuelve a cargar; si sigue pasando, avisa a la administración del colegio.'
      }
    >
      <Button variant="primary" onClick={() => window.location.reload()}>
        <RotateCw className="size-4" /> Volver a cargar
      </Button>
      <Button onClick={() => window.location.assign('/')}>
        <Home className="size-4" /> Ir al inicio
      </Button>
    </ErrorScreen>
  );
}

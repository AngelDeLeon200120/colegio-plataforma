import { useEffect, useState } from 'react';
import { RotateCw } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { checkServer, useServerStatus } from '@/lib/serverStatus';
import { preloadErrorAnimation } from './ErrorAnimation';
import { ErrorScreen } from './ErrorScreen';

function useOnline() {
  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);
  return online;
}

export function ServerDownOverlay({ onBack }) {
  const down = useServerStatus((state) => state.down);
  const checking = useServerStatus((state) => state.checking);
  const online = useOnline();

  useEffect(() => {
    const idle = window.requestIdleCallback ?? ((callback) => setTimeout(callback, 3000));
    idle(preloadErrorAnimation);
  }, []);

  useEffect(() => {
    window.addEventListener('server:back', onBack);
    return () => window.removeEventListener('server:back', onBack);
  }, [onBack]);

  useEffect(() => {
    if (online && down) checkServer();
  }, [online, down]);

  if (!down) return null;
  return (
    <div className="fixed inset-0 z-[100] overflow-y-auto bg-white">
      <ErrorScreen
        fullScreen
        title={online ? 'La plataforma no responde' : 'Sin conexión a internet'}
        message={
          online
            ? 'Estamos teniendo un problema con el servidor. Tu trabajo guardado no se pierde: en cuanto vuelva, la página se actualiza sola.'
            : 'Revisa tu Wi-Fi o tus datos. En cuanto vuelva la conexión, la página se actualiza sola.'
        }
      >
        <Button variant="primary" onClick={() => checkServer()} loading={checking}>
          {!checking && <RotateCw className="size-4" />} Reintentar ahora
        </Button>
      </ErrorScreen>
    </div>
  );
}

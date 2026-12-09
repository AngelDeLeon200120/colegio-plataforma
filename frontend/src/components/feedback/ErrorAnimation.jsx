import { useEffect, useRef, useState } from 'react';
import { CloudOff } from 'lucide-react';
import { cn } from '@/lib/cn';

let loaded = null;
let loading = null;

export function preloadErrorAnimation() {
  if (loaded) return Promise.resolve(loaded);
  loading ??= Promise.all([import('lottie-web/build/player/lottie_light'), import('@/assets/error-404.json')])
    .then(([player, data]) => {
      loaded = { lottie: player.default, animationData: data.default };
      return loaded;
    })
    .catch((error) => {
      loading = null;
      throw error;
    });
  return loading;
}

export function ErrorAnimation({ className }) {
  const container = useRef(null);
  const [assets, setAssets] = useState(loaded);

  useEffect(() => {
    if (assets) return undefined;
    let cancelled = false;
    const load = () =>
      preloadErrorAnimation()
        .then((result) => !cancelled && setAssets(result))
        .catch(() => {});
    load();
    window.addEventListener('online', load);
    return () => {
      cancelled = true;
      window.removeEventListener('online', load);
    };
  }, [assets]);

  useEffect(() => {
    if (!assets || !container.current) return undefined;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const animation = assets.lottie.loadAnimation({
      container: container.current,
      renderer: 'svg',
      loop: !still,
      autoplay: !still,
      animationData: assets.animationData,
    });
    if (still) animation.goToAndStop(0, true);
    return () => animation.destroy();
  }, [assets]);

  if (!assets) {
    return (
      <div aria-hidden="true" className={cn('flex aspect-square w-full max-w-72 items-center justify-center', className)}>
        <div className="flex size-28 items-center justify-center rounded-full bg-zinc-100">
          <CloudOff className="size-12 text-zinc-400" />
        </div>
      </div>
    );
  }
  return <div ref={container} aria-hidden="true" className={cn('aspect-square w-full max-w-72', className)} />;
}

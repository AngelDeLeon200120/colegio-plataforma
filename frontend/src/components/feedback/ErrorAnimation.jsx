import { useEffect, useRef } from 'react';
import { cn } from '@/lib/cn';

const loadAnimation = () => Promise.all([import('lottie-web/build/player/lottie_light'), import('@/assets/error-404.json')]);

export const preloadErrorAnimation = () => loadAnimation().catch(() => {});

export function ErrorAnimation({ className }) {
  const container = useRef(null);

  useEffect(() => {
    let animation;
    let cancelled = false;
    loadAnimation()
      .then(([{ default: lottie }, { default: animationData }]) => {
        if (cancelled || !container.current) return;
        const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        animation = lottie.loadAnimation({ container: container.current, renderer: 'svg', loop: !still, autoplay: !still, animationData });
        if (still) animation.goToAndStop(0, true);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      animation?.destroy();
    };
  }, []);

  return <div ref={container} aria-hidden="true" className={cn('aspect-square w-full max-w-72', className)} />;
}

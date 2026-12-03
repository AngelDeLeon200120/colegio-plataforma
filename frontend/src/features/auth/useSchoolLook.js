import { useEffect, useState } from 'react';
import { authApi } from './api';

const LOOK_KEY = 'last-school-look';

function readCachedLook() {
  try {
    return JSON.parse(localStorage.getItem(LOOK_KEY) ?? 'null');
  } catch {
    return null;
  }
}

function cacheLook(look) {
  try {
    localStorage.setItem(LOOK_KEY, JSON.stringify(look));
  } catch {
    return;
  }
}

export function useSchoolLook(schoolSlug) {
  const slug = schoolSlug.trim().toLowerCase();
  const [look, setLook] = useState(() => {
    const cached = readCachedLook();
    return cached?.slug === slug ? cached : null;
  });

  useEffect(() => {
    if (!slug) return undefined;
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const data = await authApi.schoolLook(slug);
        if (cancelled) return;
        const next = { slug, plan: data.plan, name: data.name ?? null };
        setLook(next);
        cacheLook(next);
      } catch {
        if (!cancelled) setLook({ slug, plan: 'STANDARD', name: null });
      }
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [slug]);

  return look?.slug === slug ? look : null;
}

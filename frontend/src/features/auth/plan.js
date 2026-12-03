import { useAuthStore } from './store';

export const PREMIUM_PAGES = ['/attendance', '/conduct', '/my/conduct', '/staff-chat', '/meetings', '/calendar', '/finance', '/admin/finance', '/dashboard'];

export const isPremiumPage = (path) => PREMIUM_PAGES.some((page) => path === page || path.startsWith(`${page}/`));

export const usePremium = () => useAuthStore((state) => state.user?.school.plan) === 'PREMIUM';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router';
import {
  Award,
  Bell,
  BookOpen,
  CalendarCheck,
  CalendarDays,
  ClipboardCheck,
  GraduationCap,
  Home,
  LayoutDashboard,
  Menu,
  MessageSquare,
  MessagesSquare,
  School,
  ShieldAlert,
  Table2,
  Users,
  Video,
  Wallet,
  Lock,
} from 'lucide-react';
import fondoEstandar from '@/assets/fondo-estandar.webp';
import logo from '@/assets/edubit-logo.png';
import { isPremiumPage } from '@/features/auth/plan';
import { useImageUrl } from '@/features/feed/hooks';
import { GlassBackdrop, GlassWelcome } from '@/features/auth/GlassBackdrop';
import { hasPremiumReveal, takePremiumReveal } from '@/features/auth/premiumReveal';
import { useAuthStore } from '@/features/auth/store';
import { useMessagesLive, useUnreadMessages } from '@/features/messages/hooks';
import { useStaffChatLive, useStaffChatUnread } from '@/features/staffchat/hooks';
import { useNotificationsLive } from '@/features/notifications/hooks';
import { NotificationBell } from '@/features/notifications/NotificationBell';
import { NotificationToasts } from '@/features/notifications/NotificationToasts';
import { useNotificationStore } from '@/features/notifications/store';
import { cn } from '@/lib/cn';
import { UserMenu } from './UserMenu';

const NOTIFICATIONS_PATH = '/notifications';
const MESSAGES_PATH = '/messages';
const messagesItem = { to: MESSAGES_PATH, label: 'Mensajes', icon: MessageSquare };
const homeItem = { to: '/home', label: 'Inicio', icon: Home };
const meetingsItem = { to: '/meetings', label: 'Reuniones', icon: Video };
const calendarItem = { to: '/calendar', label: 'Calendario', icon: CalendarDays };
const conductItem = { to: '/conduct', label: 'Reportes', icon: ShieldAlert };
const STAFF_CHAT_PATH = '/staff-chat';
const staffChatItem = { to: STAFF_CHAT_PATH, label: 'Chat docentes', icon: MessagesSquare };

const staffNavigation = [
  homeItem,
  // La página de un curso vive en /courses/:id, con sus actividades (y su revisión, en /activities/:id/review)
  { to: '/courses', label: 'Mis cursos', icon: BookOpen, end: true, alsoActive: (path) => /^\/courses\/\d+\/?$/.test(path) || path.startsWith('/activities/') },
  // La hoja de un curso vive en /courses/:id/gradebook
  { to: '/gradebook', label: 'Cuadro de notas', icon: Table2, alsoActive: (path) => path.endsWith('/gradebook') },
  meetingsItem,
  calendarItem,
  conductItem,
  messagesItem,
  staffChatItem,
  { to: NOTIFICATIONS_PATH, label: 'Notificaciones', icon: Bell },
];

// Pasar lista es solo del docente
const attendanceItem = { to: '/attendance', label: 'Asistencias', icon: CalendarCheck };
const teacherNavigation = staffNavigation.flatMap((item) => (item.to === '/gradebook' ? [item, attendanceItem] : [item]));

const NAVIGATION_BY_ROLE = {
  ADMIN: [
    ...staffNavigation.slice(0, -3),
    { to: '/admin/people', label: 'Personas', icon: Users },
    { to: '/admin/academic', label: 'Estructura académica', icon: School },
    { to: '/admin/finance', label: 'Finanzas', icon: Wallet },
    ...staffNavigation.slice(-3),
  ],
  TEACHER: teacherNavigation,
  STUDENT: [
    homeItem,
    { to: '/dashboard', label: 'Resumen', icon: LayoutDashboard },
    { to: '/my/activities', label: 'Mis tareas', icon: ClipboardCheck },
    { to: '/my/grades', label: 'Mis notas', icon: Award },
    { to: '/my/conduct', label: 'Mis reportes', icon: ShieldAlert },
    meetingsItem,
    calendarItem,
    messagesItem,
    { to: NOTIFICATIONS_PATH, label: 'Notificaciones', icon: Bell },
  ],
  PARENT: [
    homeItem,
    { to: '/my/activities', label: 'Tareas', icon: ClipboardCheck },
    { to: '/my/grades', label: 'Notas', icon: Award },
    { to: '/finance', label: 'Pagos', icon: Wallet },
    { to: '/my/conduct', label: 'Reportes', icon: ShieldAlert },
    meetingsItem,
    calendarItem,
    messagesItem,
    { to: NOTIFICATIONS_PATH, label: 'Notificaciones', icon: Bell },
  ],
};

function SchoolBadge({ name, premium, logoFileId }) {
  const { data: logoUrl } = useImageUrl(logoFileId);
  const [failedUrl, setFailedUrl] = useState(null);
  const showLogo = Boolean(logoUrl) && failedUrl !== logoUrl;
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <span
        className={cn(
          'flex shrink-0 items-center justify-center overflow-hidden rounded-full text-white',
          showLogo ? 'size-12' : 'size-8',
          showLogo
            ? premium
              ? 'border-2 border-cyan-300/70 bg-[#fff] shadow-[0_0_16px_-2px_rgba(34,211,238,.65)]'
              : 'border-2 border-brand-600 bg-white'
            : premium
              ? 'bg-[linear-gradient(180deg,#67e8f9_0%,#0891b2_100%)] text-[#04202b] shadow-[0_0_16px_-2px_rgba(34,211,238,.7)]'
              : 'bg-brand-600',
        )}
      >
        {showLogo ? (
          <img src={logoUrl} alt={`Logo de ${name}`} className="size-full object-cover" onError={() => setFailedUrl(logoUrl)} />
        ) : (
          <GraduationCap className="size-[18px]" />
        )}
      </span>
      <p className={cn('line-clamp-2 text-[17px] leading-tight break-words sm:text-lg', premium ? 'font-medium tracking-tight text-white' : 'text-zinc-700')}>
        {name}
      </p>
    </div>
  );
}

function PremiumReveal({ name }) {
  const [show, setShow] = useState(() => hasPremiumReveal());
  useEffect(() => {
    if (!show) return undefined;
    takePremiumReveal();
    const timer = setTimeout(() => setShow(false), 1600);
    return () => clearTimeout(timer);
  }, [show]);
  if (!show) return null;
  return (
    <div className="edg-reveal-out pointer-events-none fixed inset-0 z-[60]" onAnimationEnd={() => setShow(false)} aria-hidden>
      <GlassBackdrop />
      <GlassWelcome name={name} />
    </div>
  );
}

export function AppShell() {
  const schoolName = useAuthStore((state) => state.user?.school.name);
  const premium = useAuthStore((state) => state.user?.school.plan) === 'PREMIUM';
  const logoFileId = useAuthStore((state) => state.user?.school.logoFileId);
  const role = useAuthStore((state) => state.user?.role);
  const unreadCount = useNotificationStore((state) => state.unreadCount);
  const { pathname } = useLocation();
  // Escritorio: menú expandido o reducido a íconos. Celular: menú superpuesto.
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  useNotificationsLive();
  useMessagesLive();
  const { data: unreadMessages = 0 } = useUnreadMessages();
  useStaffChatLive();
  const { data: staffChat } = useStaffChatUnread();
  const unreadStaffChat = staffChat?.count ?? 0;
  const badges = { [NOTIFICATIONS_PATH]: unreadCount, [MESSAGES_PATH]: unreadMessages, [STAFF_CHAT_PATH]: unreadStaffChat };

  useEffect(() => setMobileOpen(false), [pathname]);

  const mainRef = useRef(null);
  const firstPath = useRef(pathname);
  useEffect(() => {
    if (!premium || pathname === firstPath.current || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    firstPath.current = null;
    mainRef.current?.animate(
      [
        { opacity: 0, transform: 'translateY(8px)' },
        { opacity: 1, transform: 'none' },
      ],
      { duration: 360, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
    );
  }, [premium, pathname]);

  useLayoutEffect(() => {
    const root = document.documentElement;
    if (premium) root.dataset.plan = 'premium';
    else delete root.dataset.plan;
    return () => {
      delete root.dataset.plan;
    };
  }, [premium]);

  // Si la administración sacó a este docente de la sala, la opción no aparece
  const allowed = (NAVIGATION_BY_ROLE[role] ?? []).filter((item) => item.to !== STAFF_CHAT_PATH || staffChat?.member !== false);
  const navigation = premium ? allowed : [...allowed.filter((item) => !isPremiumPage(item.to)), ...allowed.filter((item) => isPremiumPage(item.to))];
  const isActive = ({ to, end, alsoActive }) => (end ? pathname === to : pathname === to || pathname.startsWith(`${to}/`)) || Boolean(alsoActive?.(pathname));

  const itemRefs = useRef(new Map());
  const [clickedTo, setClickedTo] = useState(null);
  useEffect(() => setClickedTo(null), [pathname]);
  const activeTo = clickedTo ?? navigation.find(isActive)?.to ?? null;
  const [pill, setPill] = useState(null);
  useLayoutEffect(() => {
    const element = premium && activeTo ? itemRefs.current.get(activeTo) : null;
    setPill((previous) => (element ? { top: element.offsetTop, height: element.offsetHeight, animate: Boolean(previous) } : null));
  }, [premium, activeTo, navigation.length]);

  const toggleMenu = () => (window.matchMedia('(min-width: 768px)').matches ? setCollapsed((value) => !value) : setMobileOpen((value) => !value));

  return (
    <div className="flex h-full flex-col">
      <header
        className={cn(
          'relative z-30 flex h-16 shrink-0 items-center gap-2 border-b px-2 sm:px-4',
          premium
            ? 'premium-night premium-rise border-b-2 border-cyan-400 bg-[linear-gradient(90deg,#030b1c_0%,#041431_55%,#06214d_100%)] shadow-[0_2px_14px_-2px_rgba(34,211,238,.55)]'
            : 'border-zinc-300 bg-white',
        )}
      >
        <button
          type="button"
          onClick={toggleMenu}
          aria-label="Menú principal"
          className="flex size-11 shrink-0 items-center justify-center rounded-full text-zinc-600 transition-colors hover:bg-zinc-100"
        >
          <Menu className="size-5" />
        </button>
        <SchoolBadge name={schoolName} premium={premium} logoFileId={logoFileId} />
        <div className="ml-auto flex items-center gap-1">
          <NotificationBell align="right" />
          <UserMenu compact />
        </div>
      </header>

      <div className="relative flex min-h-0 flex-1">
        {mobileOpen && <div className="fixed inset-0 top-16 z-30 bg-zinc-900/30 md:hidden" onClick={() => setMobileOpen(false)} aria-hidden="true" />}

        <aside
          className={cn(
            'z-40 flex shrink-0 flex-col overflow-y-auto border-r transition-[width,transform]',
            premium
              ? 'premium-night border-r-2 border-cyan-400 bg-[radial-gradient(90%_55%_at_100%_35%,rgba(16,110,220,.6)_0%,transparent_70%),linear-gradient(180deg,#05112b_0%,#030a1d_100%)] shadow-[2px_0_14px_-2px_rgba(34,211,238,.45)] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]'
              : 'border-zinc-300 bg-[linear-gradient(180deg,#f7fafe_0%,#fdf9f3_55%,#fdf3e6_100%)] duration-200',
            'fixed top-16 bottom-0 left-0 w-72 md:static md:translate-x-0',
            mobileOpen ? 'translate-x-0 shadow-xl' : '-translate-x-full',
            collapsed ? 'md:w-[72px]' : 'md:w-72',
          )}
        >
          <nav className="relative flex-1 space-y-0.5 py-2 pr-3">
            {premium && pill && (
              <span
                aria-hidden="true"
                className={cn(
                  'pointer-events-none absolute right-3 left-0 rounded-r-full border border-l-0 border-cyan-300/30 bg-gradient-to-r from-cyan-400/25 via-white/10 to-white/5',
                  'shadow-[inset_3px_0_0_#22d3ee,inset_0_1px_0_rgba(255,255,255,0.18),0_0_22px_rgba(34,211,238,0.4)]',
                  pill.animate && 'transition-[top,height] duration-[420ms] ease-[cubic-bezier(0.22,1.2,0.36,1)] motion-reduce:transition-none',
                )}
                style={{ top: pill.top, height: pill.height }}
              />
            )}
            {navigation.map((item) => {
              const locked = !premium && isPremiumPage(item.to);
              const glowing = premium && activeTo === item.to;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={() => premium && setClickedTo(item.to)}
                  ref={(element) => {
                    if (element) itemRefs.current.set(item.to, element);
                    else itemRefs.current.delete(item.to);
                  }}
                  title={locked ? `${item.label}: disponible en el plan Premium` : collapsed ? item.label : undefined}
                  className={cn(
                    'relative flex h-12 items-center gap-5 rounded-r-full pr-4 pl-6 text-sm font-medium transition-colors',
                    locked
                      ? cn('text-zinc-400 hover:bg-white/70', isActive(item) && 'bg-zinc-100')
                      : premium
                        ? cn(
                            'text-slate-300 transition-[color,background-color,padding] duration-300',
                            glowing ? 'text-white' : 'hover:bg-white/5 hover:pl-7 hover:text-white',
                          )
                        : cn('text-zinc-700 hover:bg-white/70', isActive(item) && 'bg-brand-100/80 text-brand-700 hover:bg-brand-100'),
                  )}
                >
                  <span className="relative shrink-0">
                    <item.icon
                      className={cn('size-5 transition-[color,filter] duration-300', glowing && 'text-cyan-300 drop-shadow-[0_0_6px_rgba(34,211,238,0.9)]')}
                    />
                    {collapsed && badges[item.to] > 0 && <span className="absolute -top-1 -right-1 size-2 rounded-full bg-red-500 max-md:hidden" />}
                  </span>
                  <span className={cn('flex-1 truncate', collapsed && 'md:hidden')}>{item.label}</span>
                  {locked && (
                    <span
                      className={cn(
                        'flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700 ring-1 ring-amber-200',
                        collapsed && 'md:hidden',
                      )}
                    >
                      <Lock className="size-3" /> Premium
                    </span>
                  )}
                  {!locked && badges[item.to] > 0 && (
                    <span
                      className={cn(
                        'rounded-full px-2 text-[11px] font-medium tabular-nums',
                        premium ? 'bg-cyan-400 text-[#04202b] shadow-[0_0_10px_-1px_rgba(34,211,238,.8)]' : 'bg-brand-600 text-white',
                        collapsed && 'md:hidden',
                      )}
                    >
                      {badges[item.to]}
                    </span>
                  )}
                </NavLink>
              );
            })}
          </nav>
          <div
            className={cn(
              'flex shrink-0 items-center justify-center border-t px-8 py-5',
              premium ? 'border-t-2 border-cyan-400 bg-[#fdf6ea]' : 'border-zinc-200',
              collapsed && 'md:px-2 md:py-3',
            )}
          >
            <img src={logo} alt="EDUBIT · Educación inteligente" className="w-full max-w-36" />
          </div>
        </aside>

        <main
          ref={mainRef}
          className={cn('flex min-h-0 min-w-0 flex-1 flex-col', premium ? 'premium-rise' : 'bg-cover bg-center bg-no-repeat')}
          style={premium ? undefined : { backgroundImage: `url(${fondoEstandar})` }}
        >
          <Outlet />
        </main>
      </div>

      <NotificationToasts />
      {premium && <PremiumReveal name={schoolName} />}
    </div>
  );
}

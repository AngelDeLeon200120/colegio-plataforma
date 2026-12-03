import { useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router';
import { AlertTriangle, ChevronRight, ClipboardList, Copy, Plus, Table2, Users, Video } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/Skeleton';
import { useMyCourses } from '@/features/gradebook/hooks';
import { usePremium } from '@/features/auth/plan';
import { useMeetings, useMeetingsLive } from '@/features/meetings/hooks';
import { MeetingDialog } from '@/features/meetings/MeetingDialog';
import { MeetingList, meetingPhase } from '@/features/meetings/MeetingList';
import { cn } from '@/lib/cn';
import { ActivityFormDialog } from '../components/ActivityFormDialog';
import { ActivityRow } from '../components/ActivityRow';
import { DuplicateActivityDialog } from '../components/DuplicateActivityDialog';
import { useCourseReturn } from '../courseReturn';
import { useActivitiesLive, useTeacherActivities } from '../hooks';

const TABS = [
  { id: 'work', label: 'Actividades', icon: ClipboardList },
  { id: 'meetings', label: 'Reuniones', icon: Video },
];

const STATUS_GROUPS = [
  { status: 'PUBLISHED', title: 'Publicadas' },
  { status: 'DRAFT', title: 'Borradores' },
  { status: 'CLOSED', title: 'Cerradas' },
];

const STATUS_FILTERS = [
  { value: '', label: 'Todas' },
  { value: 'DRAFT', label: 'Borradores' },
  { value: 'PUBLISHED', label: 'Publicadas' },
  { value: 'CLOSED', label: 'Cerradas' },
];

/** Un curso estilo Classroom: sus actividades y sus reuniones virtuales en un solo lugar. */
export function CoursePage() {
  const { courseId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const premium = usePremium();
  const tab = premium && searchParams.get('tab') === 'meetings' ? 'meetings' : 'work';
  // Filtro de estado en la URL: se conserva al volver y se puede enlazar
  const requestedStatus = searchParams.get('status') ?? '';
  const status = STATUS_FILTERS.some((filter) => filter.value === requestedStatus) ? requestedStatus : '';
  const navigate = useNavigate();
  const [form, setForm] = useState(null);
  const [duplicating, setDuplicating] = useState(false);
  const [meetingDialog, setMeetingDialog] = useState(null);

  const { data: courses = [], isLoading: loadingCourses } = useMyCourses();
  const course = courses.find((item) => String(item.id) === courseId);
  const activities = useTeacherActivities({ courseId });
  const meetings = useMeetings(courseId, { enabled: premium });
  useMeetingsLive();
  useActivitiesLive(courseId);

  const { search } = useLocation();
  const scrollRef = useCourseReturn(courseId, search, Boolean(course && activities.data));

  const color = course?.color ?? '#1a73e8';
  const [section, subject] = course?.name.includes(' · ') ? course.name.split(' · ') : [null, course?.name];
  const upcomingMeetings = (meetings.data?.meetings ?? []).filter((meeting) => ['live', 'upcoming'].includes(meetingPhase(meeting)));
  const list = activities.data ?? [];
  // Grado y unidad en curso: una sola vez, en el primer grupo visible
  const gradeAndUnit = [section, course?.activeUnit].filter(Boolean).join(' · ');
  const visibleGroups = STATUS_GROUPS.map((group) => ({ ...group, items: list.filter((activity) => activity.status === group.status) })).filter(
    (group) => group.items.length && (!status || group.status === status),
  );
  const countOf = (value) => (value ? list.filter((activity) => activity.status === value).length : list.length);

  if (!loadingCourses && !course) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center">
        <AlertTriangle className="size-8 text-amber-500" />
        <p className="text-sm text-zinc-600">No encontramos este curso entre tus cursos del ciclo activo.</p>
        <Link to="/courses" className="text-sm font-medium text-brand-700 hover:underline">
          Volver a Mis cursos
        </Link>
      </div>
    );
  }

  return (
    <div ref={scrollRef} className="w-full overflow-y-auto">
      <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6">
        <nav className="mb-3 flex items-center gap-1 text-xs text-zinc-500" aria-label="Ruta">
          <Link to="/courses" className="hover:text-zinc-900">
            Mis cursos
          </Link>
          <ChevronRight className="size-3" />
          <span>{course?.name ?? '…'}</span>
        </nav>

        {course ? (
          <div className="relative overflow-hidden rounded-lg px-6 pt-10 pb-6 text-white" style={{ backgroundColor: color }}>
            <h1 className="text-3xl font-normal">{subject}</h1>
            {section && <p className="mt-1 text-lg text-white/90">{section}</p>}
            <p className="mt-3 flex items-center gap-1.5 text-sm text-white/90">
              <Users className="size-4" /> {course.studentCount} estudiantes
            </p>
            <Link
              to={`/courses/${course.id}/gradebook`}
              className="absolute top-4 right-4 inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1.5 text-xs font-medium hover:bg-white/30"
            >
              <Table2 className="size-4" /> Cuadro de notas
            </Link>
          </div>
        ) : (
          <Skeleton className="h-40 w-full rounded-lg" />
        )}

        <div className="mt-4 flex border-b border-zinc-200" role="tablist" aria-label="Secciones del curso">
          {TABS.filter((item) => premium || item.id !== 'meetings').map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              onClick={() => setSearchParams(item.id === 'work' ? {} : { tab: item.id })}
              className={cn(
                '-mb-px flex items-center gap-2 border-b-4 px-4 py-3 text-sm font-medium',
                tab === item.id ? 'border-brand-600 text-brand-700' : 'border-transparent text-zinc-600 hover:bg-zinc-50',
              )}
            >
              <item.icon className="size-4" /> {item.label}
              {item.id === 'meetings' && upcomingMeetings.length > 0 && (
                <span className="rounded-full bg-violet-100 px-1.5 text-[11px] text-violet-800">{upcomingMeetings.length}</span>
              )}
            </button>
          ))}
        </div>

        {tab === 'work' ? (
          <div className="mt-5 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-zinc-500">Actividades de este curso: crea, publica y revisa entregas.</p>
              <div className="flex items-center gap-2">
                <Button onClick={() => setDuplicating(true)} disabled={!list.length} title={list.length ? undefined : 'Primero crea una actividad'}>
                  <Copy className="size-4" /> Duplicar actividad
                </Button>
                <Button variant="primary" onClick={() => setForm({ activity: null })} disabled={!course}>
                  <Plus className="size-4" /> Nueva actividad
                </Button>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div role="tablist" aria-label="Estado" className="flex flex-wrap gap-1.5">
                {STATUS_FILTERS.map((filter) => (
                  <button
                    key={filter.label}
                    type="button"
                    role="tab"
                    aria-selected={status === filter.value}
                    onClick={() => setSearchParams(filter.value ? { status: filter.value } : {})}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                      status === filter.value ? 'border-brand-600 bg-brand-50 text-brand-700' : 'border-zinc-300 text-zinc-700 hover:bg-zinc-100',
                    )}
                  >
                    {filter.label}
                    {activities.data && <span className="text-[11px] tabular-nums opacity-70">{countOf(filter.value)}</span>}
                  </button>
                ))}
              </div>
              {course && courses.length > 1 && (
                <select
                  value={courseId}
                  onChange={(event) => navigate(`/courses/${event.target.value}${status ? `?status=${status}` : ''}`)}
                  aria-label="Cambiar de curso"
                  className="h-8 max-w-full rounded-md border border-zinc-200 bg-white px-2 text-sm shadow-xs focus:ring-2 focus:ring-zinc-200 focus:outline-none"
                >
                  {courses.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
            {activities.isError && <p className="text-sm text-red-600">{activities.error.message}</p>}
            {activities.isLoading && <Skeleton className="h-40 w-full rounded-lg" />}
            {activities.data && countOf(status) === 0 && (
              <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-zinc-300 py-12 text-center">
                <ClipboardList className="size-8 text-zinc-300" />
                <p className="text-sm text-zinc-500">
                  {list.length ? 'No hay actividades con este filtro.' : 'Este curso todavía no tiene actividades.'}
                </p>
                {list.length === 0 && (
                  <Button size="sm" onClick={() => setForm({ activity: null })} disabled={!course}>
                    <Plus className="size-3.5" /> Crear la primera
                  </Button>
                )}
              </div>
            )}
            {visibleGroups.map((group, index) => (
              <section key={group.status}>
                <div className="mb-2 grid grid-cols-[minmax(max-content,1fr)_minmax(0,auto)_1fr] items-baseline gap-x-2 border-b border-zinc-200 pb-2">
                  <h2 className="flex items-baseline gap-2 text-lg font-normal" style={{ color }}>
                    {group.title} <span className="text-xs text-zinc-400 tabular-nums">{group.items.length}</span>
                  </h2>
                  {index === 0 && <p className="truncate text-sm text-zinc-500">{gradeAndUnit}</p>}
                </div>
                <ul className="divide-y divide-zinc-100 rounded-lg border border-zinc-200 bg-white">
                  {group.items.map((activity) => (
                    <ActivityRow key={activity.id} activity={activity} onEdit={(item) => setForm({ activity: item })} />
                  ))}
                </ul>
              </section>
            ))}
          </div>
        ) : (
          <div className="mt-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-zinc-500">Cada reunión de esta clase tiene su propio código.</p>
              <Button variant="primary" onClick={() => setMeetingDialog({ meeting: null })} disabled={!course}>
                <Plus className="size-4" /> Programar reunión
              </Button>
            </div>
            {meetings.isLoading && <Skeleton className="h-32 w-full rounded-lg" />}
            {meetings.data && (
              <MeetingList meetings={upcomingMeetings} onEdit={(meeting) => setMeetingDialog({ meeting })} emptyText="No hay reuniones próximas para esta clase." />
            )}
            <Link to={`/meetings?course=${courseId}`} className="inline-block text-sm font-medium text-brand-700 hover:underline">
              Ver todas las reuniones, también las anteriores
            </Link>
          </div>
        )}
      </div>

      {form && course && (
        <ActivityFormDialog key={form.activity?.id ?? 'new'} activity={form.activity} courses={courses} defaultCourseId={course.id} onClose={() => setForm(null)} />
      )}
      {duplicating && list.length > 0 && <DuplicateActivityDialog activities={list} onClose={() => setDuplicating(false)} />}
      {meetingDialog && course && (
        <MeetingDialog key={meetingDialog.meeting?.id ?? 'new'} meeting={meetingDialog.meeting} courses={[course]} defaultCourseId={course.id} onClose={() => setMeetingDialog(null)} />
      )}
    </div>
  );
}

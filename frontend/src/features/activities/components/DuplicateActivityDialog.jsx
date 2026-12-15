import { useId, useState } from 'react';
import { Link } from 'react-router';
import { AlertCircle, CheckCircle2, Copy } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { inputClass } from '@/components/ui/Field';
import { useMyCourses } from '@/features/gradebook/hooks';
import { cn } from '@/lib/cn';
import { useDuplicateActivity } from '../hooks';

function toLocalInput(iso) {
  if (!iso) return '';
  const date = new Date(iso);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

export function DuplicateActivityDialog({ activities, onClose }) {
  const { data: courses = [], isLoading } = useMyCourses();
  const duplicate = useDuplicateActivity();
  const [activityId, setActivityId] = useState(activities[0]?.id);
  const activity = activities.find((item) => item.id === activityId) ?? activities[0];
  const [selected, setSelected] = useState([]);
  const [dueAt, setDueAt] = useState(toLocalInput(activity.dueAt));
  const [result, setResult] = useState(null);
  const dueId = useId();
  const activityFieldId = useId();

  const chooseActivity = (id) => {
    const next = activities.find((item) => item.id === id);
    setActivityId(id);
    setDueAt(toLocalInput(next?.dueAt));
  };

  const others = courses.filter((course) => course.id !== activity.course.id);
  const toggle = (courseId) =>
    setSelected((current) => (current.includes(courseId) ? current.filter((id) => id !== courseId) : [...current, courseId]));

  const run = (publish) =>
    duplicate.mutate(
      { activityId: activity.id, courseIds: selected, dueAt: dueAt ? new Date(dueAt).toISOString() : null, publish },
      { onSuccess: (created) => setResult({ created, publish }) },
    );

  if (result) {
    return (
      <Dialog
        open
        onClose={onClose}
        title="Actividad duplicada"
        description={activity.title}
        footer={
          <Button variant="primary" onClick={onClose}>
            Listo
          </Button>
        }
      >
        <p className="flex items-center gap-2 text-sm text-emerald-700">
          <CheckCircle2 className="size-4 shrink-0" />
          {result.publish ? 'Se publicó y se avisó a los estudiantes de:' : 'Quedó como borrador en:'}
        </p>
        <ul className="mt-2 divide-y divide-zinc-100 rounded-lg border border-zinc-200">
          {result.created.map((copy) => (
            <li key={copy.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
              <span className="font-medium text-zinc-900">{copy.course.name}</span>
              <Link to={`/courses/${copy.course.id}`} onClick={onClose} className="text-xs font-medium text-brand-700 hover:underline">
                Ver curso
              </Link>
            </li>
          ))}
        </ul>
      </Dialog>
    );
  }

  const canRun = selected.length > 0 && !duplicate.isPending;

  return (
    <Dialog
      open
      onClose={onClose}
      title="Duplicar actividad"
      description="Cópiala en otras secciones que das."
      footer={
        <>
          <Button className="max-sm:flex-1" onClick={onClose} disabled={duplicate.isPending}>
            Cancelar
          </Button>
          <Button className="max-sm:flex-1" onClick={() => run(false)} disabled={!canRun}>
            Duplicar como borrador
          </Button>
          <Button className="max-sm:flex-1" variant="primary" onClick={() => run(true)} disabled={!canRun} loading={duplicate.isPending}>
            Duplicar y publicar
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="space-y-1.5">
          <label htmlFor={activityFieldId} className="block text-sm font-medium text-zinc-700">
            ¿Qué actividad quieres duplicar?
          </label>
          <select
            id={activityFieldId}
            value={activity.id}
            onChange={(event) => chooseActivity(Number(event.target.value))}
            className={inputClass}
          >
            {activities.map((item) => (
              <option key={item.id} value={item.id}>
                {item.title}
              </option>
            ))}
          </select>
        </div>

        {duplicate.error && (
          <p role="alert" className="flex items-start gap-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 ring-1 ring-red-100">
            <AlertCircle className="mt-0.5 size-4 shrink-0" /> {duplicate.error.message}
          </p>
        )}

        <div>
          <p className="mb-1.5 text-sm font-medium text-zinc-700">¿En qué secciones quieres que aparezca?</p>
          {isLoading ? (
            <p className="text-sm text-zinc-500">Cargando tus cursos…</p>
          ) : others.length === 0 ? (
            <p className="rounded-lg border border-dashed border-zinc-200 px-3 py-4 text-center text-sm text-zinc-500">
              No tienes otras secciones asignadas en el ciclo activo.
            </p>
          ) : (
            <ul className="divide-y divide-zinc-100 rounded-lg border border-zinc-200">
              {others.map((course) => (
                <li key={course.id}>
                  <label
                    className={cn(
                      'flex cursor-pointer items-center gap-3 px-3 py-2.5 text-sm hover:bg-zinc-50',
                      selected.includes(course.id) && 'bg-brand-50',
                    )}
                  >
                    <input
                      type="checkbox"
                      checked={selected.includes(course.id)}
                      onChange={() => toggle(course.id)}
                      className="size-4 accent-zinc-900"
                    />
                    <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: course.color ?? '#a1a1aa' }} aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium text-zinc-900">{course.name}</span>
                      <span className="block text-xs text-zinc-500">
                        {course.studentCount} estudiantes{course.activeUnit ? ` · ${course.activeUnit}` : ' · sin unidad activa'}
                      </span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="space-y-1.5">
          <label htmlFor={dueId} className="block text-sm font-medium text-zinc-700">
            Fecha de entrega <span className="font-normal text-zinc-400">(puedes cambiarla para estas secciones)</span>
          </label>
          <input id={dueId} type="datetime-local" value={dueAt} onChange={(event) => setDueAt(event.target.value)} className={inputClass} />
        </div>

        <p className="flex items-start gap-2 text-xs text-zinc-500">
          <Copy className="mt-0.5 size-3.5 shrink-0" />
          Se copian el título, las instrucciones, el tipo, los puntos, el material adjunto y si suma al cuadro de notas. Las entregas y
          notas no se copian.
        </p>
      </div>
    </Dialog>
  );
}

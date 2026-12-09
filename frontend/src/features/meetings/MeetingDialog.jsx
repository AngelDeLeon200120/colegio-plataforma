import { useState } from 'react';
import { AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Field, FormError, inputClass } from '@/components/ui/Field';
import { useAcademicStructure } from '@/features/admin/hooks';
import { useAuthStore } from '@/features/auth/store';
import { toLocalInput } from '@/features/calendar/model';
import { cn } from '@/lib/cn';
import { useCreateMeeting, useCreateMeetingForAudience, useUpdateMeeting } from './hooks';

const DURATIONS = [15, 30, 45, 60, 90, 120];

const TARGETS = [
  { id: 'COURSE', label: 'Una clase' },
  { id: 'TEACHERS', label: 'Maestros' },
  { id: 'STUDENTS', label: 'Alumnos' },
];

const DESCRIPTIONS = {
  COURSE: 'Se genera un código único para esta clase y se avisa a estudiantes y familias.',
  TEACHERS: 'Se genera un código único y se avisa solo a los maestros invitados.',
  STUDENTS: 'Se genera un código único y se avisa a los alumnos del grado o la sección elegidos y a sus familias.',
};

function TeacherPicker({ mode, setMode, picked, setPicked }) {
  const { data: structure, isLoading } = useAcademicStructure();
  const teachers = structure?.teachers ?? [];
  const toggle = (teacherId) => setPicked(picked.includes(teacherId) ? picked.filter((id) => id !== teacherId) : [...picked, teacherId]);
  return (
    <fieldset className="space-y-2">
      <legend className="mb-1.5 text-sm font-medium text-zinc-700">Maestros</legend>
      <div className="flex flex-wrap gap-4 text-sm text-zinc-700">
        <label className="flex items-center gap-2">
          <input type="radio" name="teacher-mode" checked={mode === 'ALL'} onChange={() => setMode('ALL')} className="accent-brand-600" />
          Todos los maestros
        </label>
        <label className="flex items-center gap-2">
          <input type="radio" name="teacher-mode" checked={mode === 'PICK'} onChange={() => setMode('PICK')} className="accent-brand-600" />
          Elegir quiénes
        </label>
      </div>
      {mode === 'PICK' && (
        <div className="rounded-lg border border-zinc-200">
          <div className="flex items-center gap-3 border-b border-zinc-100 px-3 py-2 text-xs">
            <span className="mr-auto text-zinc-500">
              {picked.length} de {teachers.length} marcados
            </span>
            <button type="button" onClick={() => setPicked(teachers.map((teacher) => teacher.id))} className="font-medium text-brand-700 hover:underline">
              Marcar todos
            </button>
            <button type="button" onClick={() => setPicked([])} className="font-medium text-brand-700 hover:underline">
              Ninguno
            </button>
          </div>
          {isLoading && <p className="px-3 py-2 text-sm text-zinc-500">Cargando maestros…</p>}
          {!isLoading && teachers.length === 0 && <p className="px-3 py-2 text-sm text-zinc-500">No hay maestros activos.</p>}
          <ul className="max-h-44 overflow-y-auto py-1">
            {teachers.map((teacher) => (
              <li key={teacher.id}>
                <label className="flex cursor-pointer items-center gap-2 px-3 py-1.5 text-sm text-zinc-800 hover:bg-zinc-50">
                  <input type="checkbox" checked={picked.includes(teacher.id)} onChange={() => toggle(teacher.id)} className="accent-brand-600" />
                  {teacher.name}
                </label>
              </li>
            ))}
          </ul>
        </div>
      )}
    </fieldset>
  );
}

function AudienceFields({ gradeId, setGradeId, sectionId, setSectionId }) {
  const { data: structure, isLoading } = useAcademicStructure();
  const grades = structure?.gradeLevels ?? [];
  const sections = (structure?.sections ?? []).filter((section) => String(section.gradeLevelId) === gradeId);
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label="Grado">
        {(id) => (
          <select
            id={id}
            value={gradeId}
            onChange={(e) => {
              setGradeId(e.target.value);
              setSectionId('');
            }}
            disabled={isLoading}
            className={inputClass}
          >
            <option value="">Elige el grado</option>
            {grades.map((grade) => (
              <option key={grade.id} value={grade.id}>
                {grade.name}
              </option>
            ))}
          </select>
        )}
      </Field>
      <Field label="Sección">
        {(id) => (
          <select id={id} value={sectionId} onChange={(e) => setSectionId(e.target.value)} disabled={!gradeId} className={inputClass}>
            <option value="">Todas las secciones</option>
            {sections.map((section) => (
              <option key={section.id} value={section.id}>
                {section.label}
              </option>
            ))}
          </select>
        )}
      </Field>
    </div>
  );
}

function nextHalfHour() {
  const date = new Date(Date.now() + 30 * 60_000);
  date.setMinutes(date.getMinutes() < 30 ? 30 : 60, 0, 0);
  return date;
}

/** Programar o editar una reunión de una clase. El código lo genera el servidor (uno distinto por reunión). */
export function MeetingDialog({ meeting, courses, defaultCourseId, onClose, onSaved }) {
  const editing = Boolean(meeting);
  const isAdmin = useAuthStore((state) => state.user?.role) === 'ADMIN';
  const chooseTarget = isAdmin && !editing;
  const [target, setTarget] = useState(meeting?.audience ?? (chooseTarget && !courses.length && !defaultCourseId ? 'TEACHERS' : 'COURSE'));
  const [gradeId, setGradeId] = useState('');
  const [sectionId, setSectionId] = useState('');
  const [teacherMode, setTeacherMode] = useState('ALL');
  const [pickedTeachers, setPickedTeachers] = useState([]);
  const [courseId, setCourseId] = useState(String(meeting?.course.id ?? defaultCourseId ?? courses[0]?.id ?? ''));
  const [title, setTitle] = useState(meeting?.title ?? '');
  const [startsAt, setStartsAt] = useState(toLocalInput(meeting ? new Date(meeting.startsAt) : nextHalfHour()));
  const [duration, setDuration] = useState(String(meeting?.durationMinutes ?? 45));
  const [provider, setProvider] = useState(meeting?.provider ?? 'JITSI');
  const [externalUrl, setExternalUrl] = useState(meeting?.externalUrl ?? '');
  const [description, setDescription] = useState(meeting?.description ?? '');
  const [showProblems, setShowProblems] = useState(false);
  const create = useCreateMeeting();
  const createForAudience = useCreateMeetingForAudience();
  const update = useUpdateMeeting();
  const general = target !== 'COURSE';
  const mutation = editing ? update : general ? createForAudience : create;
  const effectiveCourseId = courseId || String(courses[0]?.id ?? '');

  const start = new Date(startsAt);
  const problems = [
    !editing && !general && !effectiveCourseId && 'Elige la clase.',
    !editing && target === 'STUDENTS' && !gradeId && 'Elige el grado.',
    !editing && target === 'TEACHERS' && teacherMode === 'PICK' && !pickedTeachers.length && 'Marca al menos un maestro.',
    title.trim().length < 3 && 'El título debe tener al menos 3 caracteres.',
    Number.isNaN(start.getTime()) && 'Indica la fecha y hora.',
    provider === 'EXTERNAL' && !/^https:\/\/\S+$/.test(externalUrl.trim()) && 'Pega un enlace que empiece con https://',
  ].filter(Boolean);

  const save = () => {
    if (problems.length) return setShowProblems(true);
    const body = {
      title: title.trim(),
      description: description.trim() || null,
      startsAt: start.toISOString(),
      durationMinutes: Number(duration),
      provider,
      externalUrl: provider === 'EXTERNAL' ? externalUrl.trim() : null,
    };
    const variables = editing
      ? { meetingId: meeting.id, ...body }
      : general
        ? target === 'TEACHERS'
          ? { ...body, audience: target, teacherIds: teacherMode === 'PICK' ? pickedTeachers : undefined }
          : { ...body, audience: target, gradeLevelId: Number(gradeId), sectionId: sectionId ? Number(sectionId) : null }
        : { courseId: Number(effectiveCourseId), ...body };
    mutation.mutate(variables, {
      onSuccess: (saved) => (onSaved ? onSaved(saved) : onClose()),
    });
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title={editing ? 'Editar reunión' : 'Programar reunión virtual'}
      description={editing ? `Código ${meeting.code} · se avisará ${general ? 'a los invitados' : 'a la clase'} del cambio.` : DESCRIPTIONS[target]}
      // Ancha y en dos columnas: cabe entera en la pantalla de una laptop, sin barra de desplazamiento
      className="max-w-2xl"
      footer={
        <>
          {showProblems && problems.length > 0 && (
            <p role="alert" className="mr-auto flex items-center gap-1.5 self-center text-xs text-red-600">
              <AlertCircle className="size-3.5 shrink-0" /> {problems[0]}
            </p>
          )}
          <Button onClick={onClose} disabled={mutation.isPending}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={save} loading={mutation.isPending}>
            {editing ? 'Guardar' : 'Programar'}
          </Button>
        </>
      }
    >
      <form onSubmit={(event) => event.preventDefault()} className="space-y-3">
        <FormError error={mutation.error} />
        {chooseTarget && (
          <fieldset>
            <legend className="mb-1.5 text-sm font-medium text-zinc-700">Para</legend>
            <div role="radiogroup" className="flex flex-wrap gap-1.5">
              {TARGETS.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  role="radio"
                  aria-checked={target === option.id}
                  onClick={() => setTarget(option.id)}
                  disabled={option.id === 'COURSE' && !courses.length}
                  className={cn(
                    'rounded-full border px-4 py-1.5 text-sm font-medium disabled:opacity-40',
                    target === option.id ? 'border-brand-600 bg-brand-50 text-brand-700' : 'border-zinc-300 text-zinc-700 hover:bg-zinc-100',
                  )}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </fieldset>
        )}
        {chooseTarget && target === 'STUDENTS' && (
          <AudienceFields gradeId={gradeId} setGradeId={setGradeId} sectionId={sectionId} setSectionId={setSectionId} />
        )}
        {chooseTarget && target === 'TEACHERS' && (
          <TeacherPicker mode={teacherMode} setMode={setTeacherMode} picked={pickedTeachers} setPicked={setPickedTeachers} />
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          {general ? (
            editing && <Field label="Para">{(id) => <input id={id} value={meeting.course.name} disabled className={inputClass} />}</Field>
          ) : (
            <Field label="Clase">
              {(id) => (
                <select id={id} value={effectiveCourseId} onChange={(e) => setCourseId(e.target.value)} disabled={editing} className={inputClass}>
                  {courses.map((course) => (
                    <option key={course.id} value={course.id}>
                      {course.name}
                    </option>
                  ))}
                </select>
              )}
            </Field>
          )}
          <Field label="Título">
            {(id) => (
              <input
                id={id}
                data-autofocus
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={150}
                className={inputClass}
                placeholder="Ej. Repaso para el examen"
              />
            )}
          </Field>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Fecha y hora">
            {(id) => <input id={id} type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} className={inputClass} />}
          </Field>
          <Field label="Duración">
            {(id) => (
              <select id={id} value={duration} onChange={(e) => setDuration(e.target.value)} className={inputClass}>
                {[...new Set([...DURATIONS, Number(duration)])]
                  .sort((a, b) => a - b)
                  .map((minutes) => (
                    <option key={minutes} value={minutes}>
                      {minutes < 60 ? `${minutes} minutos` : `${minutes / 60} hora${minutes === 60 ? '' : 's'}`}
                    </option>
                  ))}
              </select>
            )}
          </Field>
        </div>

        <fieldset>
          <legend className="mb-1.5 text-sm font-medium text-zinc-700">Sala</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="flex items-start gap-2 text-sm text-zinc-700">
              <input type="radio" name="provider" checked={provider === 'JITSI'} onChange={() => setProvider('JITSI')} className="mt-0.5 accent-brand-600" />
              <span>
                Sala automática de la plataforma
                <span className="block text-xs text-zinc-500">Se abre en el navegador con el código de la clase; no requiere cuenta.</span>
              </span>
            </label>
            <label className="flex items-start gap-2 text-sm text-zinc-700">
              <input
                type="radio"
                name="provider"
                checked={provider === 'EXTERNAL'}
                onChange={() => setProvider('EXTERNAL')}
                className="mt-0.5 accent-brand-600"
              />
              <span>Enlace propio (Google Meet, Zoom, Teams)</span>
            </label>
            {provider === 'EXTERNAL' && (
              <input
                value={externalUrl}
                onChange={(e) => setExternalUrl(e.target.value)}
                placeholder="https://meet.google.com/…"
                aria-label="Enlace de la reunión"
                className={`${inputClass} sm:col-span-2`}
              />
            )}
          </div>
        </fieldset>

        <Field label="Descripción" optional>
          {(id) => (
            <textarea
              id={id}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
              maxLength={1000}
              className="block w-full resize-y rounded-md border border-zinc-200 px-3 py-2 text-sm shadow-xs focus:border-zinc-400 focus:ring-2 focus:ring-zinc-200 focus:outline-none"
            />
          )}
        </Field>
      </form>
    </Dialog>
  );
}

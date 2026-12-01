import { useState } from 'react';
import { AlertCircle, AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Field, FormError, inputClass } from '@/components/ui/Field';
import { cn } from '@/lib/cn';
import { useConductStudents, useCreateReport, useUpdateReport } from './hooks';
import { CATEGORIES, SEVERITIES, stageFor } from './model';

const todayInput = () => new Date().toLocaleDateString('en-CA');

/** Nuevo reporte de conducta. La familia lo recibe como notificación. */
export function NewReportDialog({ report, defaultStudentId, onClose, onCreated }) {
  const editing = Boolean(report);
  const { data, isLoading } = useConductStudents({});
  const create = useCreateReport();
  const update = useUpdateReport();
  const mutation = editing ? update : create;
  const students = data?.students ?? [];
  const threshold = data?.threshold ?? 3;
  const sections = [...new Map(students.map((student) => [student.section.id, student.section])).values()];

  const initial = students.find((student) => String(student.id) === String(defaultStudentId));
  const [sectionId, setSectionId] = useState('');
  const [studentId, setStudentId] = useState(String(report?.student.id ?? defaultStudentId ?? ''));
  const [category, setCategory] = useState(report?.category ?? '');
  const [severity, setSeverity] = useState(report?.severity ?? '');
  const [description, setDescription] = useState(report?.description ?? '');
  const [incidentDate, setIncidentDate] = useState(report?.incidentDate?.slice(0, 10) ?? todayInput());
  const [showProblems, setShowProblems] = useState(false);

  const effectiveSection = sectionId || String(initial?.section.id ?? sections[0]?.id ?? '');
  const visible = students.filter((student) => String(student.section.id) === effectiveSection);
  const selected = students.find((student) => String(student.id) === studentId);
  const nextCount = selected ? selected.reportCount + 1 : null;
  const nextStage = severity === 'GRAVE' ? 'REUNION' : stageFor(nextCount);

  const problems = [
    !editing && !selected && 'Elige el estudiante.',
    !category && 'Elige el tipo de reporte.',
    !severity && 'Elige si es leve, moderado o grave.',
    description.trim().length < 5 && 'Escribe qué fue lo que pasó.',
    !incidentDate && 'Indica la fecha.',
  ].filter(Boolean);

  const save = () => {
    if (problems.length) return setShowProblems(true);
    if (editing) {
      update.mutate({ reportId: report.id, category, severity, description: description.trim(), incidentDate }, { onSuccess: onClose });
      return;
    }
    create.mutate(
      { studentId: Number(studentId), category, severity, description: description.trim(), incidentDate },
      { onSuccess: (result) => (onCreated ? onCreated(result, selected) : onClose()) },
    );
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title={editing ? 'Editar reporte de conducta' : 'Nuevo reporte de conducta'}
      description={
        editing
          ? `${report.student.lastName}, ${report.student.firstName} · Al guardar se avisa a la familia y al estudiante de la corrección.`
          : 'La familia del estudiante recibirá el reporte como notificación.'
      }
      className="max-w-lg"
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
            {editing ? 'Guardar cambios' : 'Enviar reporte'}
          </Button>
        </>
      }
    >
      <form onSubmit={(event) => event.preventDefault()} className="space-y-4">
        <FormError error={mutation.error} />

        <div className={cn('grid gap-3 sm:grid-cols-2', editing && 'hidden')}>
          <Field label="Sección">
            {(id) => (
              <select
                id={id}
                value={effectiveSection}
                onChange={(event) => {
                  setSectionId(event.target.value);
                  setStudentId('');
                }}
                disabled={isLoading}
                className={inputClass}
              >
                {sections.map((section) => (
                  <option key={section.id} value={section.id}>
                    {section.name}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field label="Estudiante">
            {(id) => (
              <select id={id} value={studentId} onChange={(event) => setStudentId(event.target.value)} disabled={isLoading} className={inputClass}>
                <option value="">{isLoading ? 'Cargando…' : 'Elige un estudiante'}</option>
                {visible.map((student) => (
                  <option key={student.id} value={student.id}>
                    {student.lastName}, {student.firstName} {student.reportCount > 0 ? `· ${student.reportCount} reporte${student.reportCount === 1 ? '' : 's'}` : ''}
                  </option>
                ))}
              </select>
            )}
          </Field>
        </div>

        {editing && severity === 'GRAVE' && report.severity !== 'GRAVE' && (
          <p className="flex items-start gap-2 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-800 ring-1 ring-red-100">
            <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
            Al pasarlo a GRAVE se abre el seguimiento para citar de inmediato a reunión con los tutores o la familia.
          </p>
        )}

        {!editing && selected && (
          <p
            className={cn(
              'flex items-start gap-2 rounded-lg px-3 py-2 text-xs ring-1',
              { AVISO: 'bg-blue-50 text-blue-800 ring-blue-100', ESCRITO: 'bg-amber-50 text-amber-900 ring-amber-200', REUNION: 'bg-red-50 text-red-800 ring-red-100' }[nextStage],
            )}
          >
            <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
            {severity === 'GRAVE'
              ? `Reporte GRAVE (será el ${nextCount} del ciclo): se cita de inmediato a REUNIÓN con los tutores o la familia.`
              : {
                  AVISO: `Será el reporte ${nextCount} del ciclo: aviso a la familia.`,
                  ESCRITO: `Será el reporte ${nextCount} del ciclo: queda como REPORTE ESCRITO y se notifica formalmente a la familia.`,
                  REUNION: `Será el reporte ${nextCount} del ciclo: se cita a REUNIÓN con los tutores o la familia (la administración programa la fecha).`,
                }[nextStage]}
          </p>
        )}

        <div>
          <p className="mb-1.5 text-sm font-medium text-zinc-700">Tipo de reporte</p>
          <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Tipo de reporte">
            {Object.entries(CATEGORIES).map(([key, item]) => (
              <button
                key={key}
                type="button"
                role="radio"
                aria-checked={category === key}
                onClick={() => setCategory(key)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                  category === key ? 'border-brand-600 bg-brand-50 text-brand-700' : 'border-zinc-300 text-zinc-700 hover:bg-zinc-100',
                )}
              >
                <item.icon className="size-3.5" style={{ color: category === key ? undefined : item.color }} /> {item.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <p className="mb-1.5 text-sm font-medium text-zinc-700">Nivel</p>
          <div className="grid grid-cols-3 gap-1.5" role="radiogroup" aria-label="Nivel">
            {Object.entries(SEVERITIES).map(([key, item]) => (
              <button
                key={key}
                type="button"
                role="radio"
                aria-checked={severity === key}
                onClick={() => setSeverity(key)}
                className={cn(
                  'rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors',
                  severity === key
                    ? { green: 'border-emerald-600 bg-emerald-50 text-emerald-800', amber: 'border-amber-500 bg-amber-50 text-amber-900', red: 'border-red-600 bg-red-50 text-red-700' }[item.tone]
                    : 'border-zinc-300 text-zinc-700 hover:bg-zinc-100',
                )}
              >
                {item.label}
              </button>
            ))}
          </div>
          {severity && <p className="mt-1.5 text-xs text-zinc-500">{SEVERITIES[severity].hint}</p>}
        </div>

        <Field label="¿Qué fue lo que pasó?">
          {(id) => (
            <textarea
              id={id}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              rows={4}
              maxLength={2000}
              placeholder="Describe lo ocurrido de forma objetiva: qué pasó, en qué clase y a qué hora"
              className="block w-full resize-y rounded-md border border-zinc-200 px-3 py-2 text-sm shadow-xs focus:border-zinc-400 focus:ring-2 focus:ring-zinc-200 focus:outline-none"
            />
          )}
        </Field>

        <Field label="Fecha">
          {(id) => <input id={id} type="date" value={incidentDate} max={todayInput()} onChange={(event) => setIncidentDate(event.target.value)} className={inputClass} />}
        </Field>
      </form>
    </Dialog>
  );
}

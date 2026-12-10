import { useEffect, useMemo, useRef } from 'react';
import { ImagePlus, Trash2, Undo2, X } from 'lucide-react';
import { cn } from '@/lib/cn';
import { formatBytes } from '@/lib/format';

const LOGO_EXTENSIONS = ['png', 'jpg', 'jpeg', 'webp'];
const MAX_LOGO_BYTES = 2 * 1024 * 1024;

const PLANS = [
  { value: 'STANDARD', label: 'Estándar', hint: 'Funciones básicas: cursos, notas, mensajes.' },
  { value: 'PREMIUM', label: 'Premium', hint: 'Todo: asistencia, reportes, calendario, pagos y estilo Premium.' },
];

export const logoProblem = (file) => {
  if (!LOGO_EXTENSIONS.includes(file.name.toLowerCase().split('.').pop())) return 'Usa una imagen PNG, JPG o WEBP.';
  if (file.size > MAX_LOGO_BYTES) return `La imagen pesa ${formatBytes(file.size)}; el máximo es 2 MB.`;
  return null;
};

export function PlanPicker({ value, onChange }) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-medium text-zinc-700">Plan</legend>
      <div className="grid grid-cols-2 gap-2">
        {PLANS.map((option) => (
          <label
            key={option.value}
            className={cn(
              'cursor-pointer rounded-lg border p-3 text-sm',
              value === option.value ? 'border-brand-600 bg-brand-50 ring-1 ring-brand-600' : 'border-zinc-200 hover:bg-zinc-50',
            )}
          >
            <input type="radio" name="plan" value={option.value} checked={value === option.value} onChange={() => onChange(option.value)} className="sr-only" />
            <span className="block font-medium text-zinc-900">{option.label}</span>
            <span className="mt-0.5 block text-xs text-zinc-500">{option.hint}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

const rowClass = 'flex items-center gap-3 rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm';
const iconButtonClass = 'rounded p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700';

export function LogoPicker({ file, onChange, problem, currentUrl, removed = false, onRemovedChange }) {
  const input = useRef(null);
  const preview = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
  useEffect(() => () => preview && URL.revokeObjectURL(preview), [preview]);
  const choose = () => input.current.click();

  let body;
  if (file) {
    body = (
      <div className={rowClass}>
        <img src={preview} alt="" className="size-10 shrink-0 rounded-full border border-zinc-200 object-cover" />
        <span className="min-w-0 flex-1 truncate font-medium text-zinc-700">{file.name}</span>
        <span className="shrink-0 text-xs text-zinc-400">{formatBytes(file.size)}</span>
        <button type="button" onClick={() => onChange(null)} className={iconButtonClass} aria-label="Descartar imagen elegida">
          <X className="size-4" />
        </button>
      </div>
    );
  } else if (currentUrl && !removed) {
    body = (
      <div className={rowClass}>
        <img src={currentUrl} alt="Logo actual" className="size-10 shrink-0 rounded-full border border-zinc-200 object-cover" />
        <span className="min-w-0 flex-1 text-zinc-700">Logo actual</span>
        <button type="button" onClick={choose} className="rounded-full px-2.5 py-1 text-xs font-medium text-brand-700 hover:bg-brand-50">
          Cambiar
        </button>
        <button type="button" onClick={() => onRemovedChange(true)} className={cn(iconButtonClass, 'hover:text-red-600')} aria-label="Quitar logo">
          <Trash2 className="size-4" />
        </button>
      </div>
    );
  } else {
    body = (
      <button
        type="button"
        onClick={choose}
        className="flex w-full items-center gap-2 rounded-md border border-dashed border-zinc-300 px-3 py-2 text-left text-sm text-zinc-600 hover:bg-zinc-50"
      >
        <ImagePlus className="size-4 shrink-0" />
        <span>
          Subir logo
          <span className="block text-xs text-zinc-400">PNG, JPG o WEBP · hasta 2 MB · se muestra en un círculo</span>
        </span>
      </button>
    );
  }

  return (
    <div className="space-y-1">
      <span className="block text-sm font-medium text-zinc-700">Logo (opcional)</span>
      <input
        ref={input}
        type="file"
        accept={LOGO_EXTENSIONS.map((extension) => `.${extension}`).join(',') + ',image/png,image/jpeg,image/webp'}
        className="hidden"
        onChange={(event) => {
          onChange(event.target.files[0] ?? null);
          event.target.value = '';
        }}
      />
      {body}
      {removed && !file && (
        <p className="flex items-center gap-2 text-xs text-zinc-500">
          Al guardar se quita el logo y vuelve el birrete.
          <button type="button" onClick={() => onRemovedChange(false)} className="inline-flex items-center gap-1 font-medium text-brand-700 hover:underline">
            <Undo2 className="size-3" /> Deshacer
          </button>
        </p>
      )}
      {problem && <p className="text-xs text-red-600">{problem}</p>}
    </div>
  );
}

import { useEffect, useMemo, useRef, useState } from 'react';
import { ImagePlus, X } from 'lucide-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Field, FormError, inputClass } from '@/components/ui/Field';
import { cn } from '@/lib/cn';
import { formatBytes } from '@/lib/format';
import { platformApiClient } from '../api';

const toSlug = (value) =>
  value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);

const LOGO_EXTENSIONS = ['png', 'jpg', 'jpeg', 'webp'];
const MAX_LOGO_BYTES = 2 * 1024 * 1024;

const logoProblem = (file) => {
  if (!LOGO_EXTENSIONS.includes(file.name.toLowerCase().split('.').pop())) return 'Usa una imagen PNG, JPG o WEBP.';
  if (file.size > MAX_LOGO_BYTES) return `La imagen pesa ${formatBytes(file.size)}; el máximo es 2 MB.`;
  return null;
};

async function createWithLogo({ logo, ...body }) {
  const result = await platformApiClient.createSchool(body);
  if (!logo) return result;
  try {
    await platformApiClient.uploadSchoolLogo(result.school.id, logo);
    return result;
  } catch (error) {
    return { ...result, logoError: error.message ?? 'No se pudo subir la imagen.' };
  }
}

function LogoPicker({ file, onChange, problem }) {
  const input = useRef(null);
  const preview = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
  useEffect(() => () => preview && URL.revokeObjectURL(preview), [preview]);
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
      {file ? (
        <div className="flex items-center gap-3 rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm">
          <img src={preview} alt="" className="size-10 shrink-0 rounded-full border border-zinc-200 object-cover" />
          <span className="min-w-0 flex-1 truncate font-medium text-zinc-700">{file.name}</span>
          <span className="shrink-0 text-xs text-zinc-400">{formatBytes(file.size)}</span>
          <button
            type="button"
            onClick={() => onChange(null)}
            className="rounded p-0.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
            aria-label="Quitar logo"
          >
            <X className="size-4" />
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => input.current.click()}
          className="flex w-full items-center gap-2 rounded-md border border-dashed border-zinc-300 px-3 py-2 text-left text-sm text-zinc-600 hover:bg-zinc-50"
        >
          <ImagePlus className="size-4 shrink-0" />
          <span>
            Subir logo
            <span className="block text-xs text-zinc-400">PNG, JPG o WEBP · hasta 2 MB · se muestra en un círculo</span>
          </span>
        </button>
      )}
      {problem && <p className="text-xs text-red-600">{problem}</p>}
    </div>
  );
}

const PLANS = [
  { value: 'STANDARD', label: 'Estándar', hint: 'Funciones básicas: cursos, notas, mensajes.' },
  { value: 'PREMIUM', label: 'Premium', hint: 'Todo: asistencia, reportes, calendario, pagos y estilo Premium.' },
];

export function NewSchoolDialog({ onClose, onCreated }) {
  const queryClient = useQueryClient();
  const year = new Date().getFullYear();
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [plan, setPlan] = useState('STANDARD');
  const [yearName, setYearName] = useState(String(year));
  const [startsOn, setStartsOn] = useState(`${year}-01-15`);
  const [endsOn, setEndsOn] = useState(`${year}-10-31`);
  const [admin, setAdmin] = useState({ firstName: '', lastName: '', email: '' });
  const [logo, setLogo] = useState(null);
  const logoError = logo && logoProblem(logo);

  const create = useMutation({
    mutationFn: createWithLogo,
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ['platform', 'schools'] });
      onCreated(result);
    },
  });

  const fieldError = (field) => create.error?.details?.find((detail) => detail.field === field)?.issue;
  const effectiveSlug = slugTouched ? slug : toSlug(name);

  const submit = (event) => {
    event.preventDefault();
    if (logoError) return;
    create.mutate({ name, slug: effectiveSlug, plan, year: { name: yearName, startsOn, endsOn }, admin, logo });
  };

  const setAdminField = (field) => (event) => setAdmin({ ...admin, [field]: event.target.value });

  return (
    <Dialog
      open
      onClose={onClose}
      title="Nuevo colegio"
      description="Se crea activo, con su ciclo lectivo y su primer administrador."
      className="max-w-lg"
      footer={
        <>
          <Button onClick={onClose} disabled={create.isPending}>
            Cancelar
          </Button>
          <Button variant="primary" type="submit" form="new-school" loading={create.isPending}>
            Crear colegio
          </Button>
        </>
      }
    >
      <form id="new-school" onSubmit={submit} className="space-y-5">
        <FormError
          error={
            create.error && { message: create.error.details?.length ? create.error.details.map((detail) => detail.issue).join(' · ') : create.error.message }
          }
        />

        <section className="space-y-3">
          <h3 className="text-xs font-semibold tracking-wide text-zinc-500 uppercase">Colegio</h3>
          <Field label="Nombre">
            {(id) => <input id={id} required minLength={3} value={name} onChange={(e) => setName(e.target.value)} data-autofocus className={inputClass} />}
          </Field>
          <Field label="Código de acceso" hint={fieldError('slug') ?? 'Lo escriben al iniciar sesión. Solo minúsculas, números y guiones.'}>
            {(id) => (
              <input
                id={id}
                required
                value={effectiveSlug}
                onChange={(e) => {
                  setSlugTouched(true);
                  setSlug(e.target.value.toLowerCase());
                }}
                className={cn(inputClass, 'font-mono', fieldError('slug') && 'border-red-300')}
              />
            )}
          </Field>
          <fieldset>
            <legend className="mb-1.5 text-sm font-medium text-zinc-700">Plan</legend>
            <div className="grid grid-cols-2 gap-2">
              {PLANS.map((option) => (
                <label
                  key={option.value}
                  className={cn(
                    'cursor-pointer rounded-lg border p-3 text-sm',
                    plan === option.value ? 'border-brand-600 bg-brand-50 ring-1 ring-brand-600' : 'border-zinc-200 hover:bg-zinc-50',
                  )}
                >
                  <input
                    type="radio"
                    name="plan"
                    value={option.value}
                    checked={plan === option.value}
                    onChange={() => setPlan(option.value)}
                    className="sr-only"
                  />
                  <span className="block font-medium text-zinc-900">{option.label}</span>
                  <span className="mt-0.5 block text-xs text-zinc-500">{option.hint}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <LogoPicker file={logo} onChange={setLogo} problem={logoError} />
        </section>

        <section className="space-y-3">
          <h3 className="text-xs font-semibold tracking-wide text-zinc-500 uppercase">Ciclo lectivo</h3>
          <div className="grid grid-cols-3 gap-3">
            <Field label="Nombre">
              {(id) => <input id={id} required value={yearName} onChange={(e) => setYearName(e.target.value)} className={inputClass} />}
            </Field>
            <Field label="Inicia">
              {(id) => <input id={id} type="date" required value={startsOn} onChange={(e) => setStartsOn(e.target.value)} className={inputClass} />}
            </Field>
            <Field label="Termina">
              {(id) => <input id={id} type="date" required value={endsOn} onChange={(e) => setEndsOn(e.target.value)} className={inputClass} />}
            </Field>
          </div>
        </section>

        <section className="space-y-3">
          <h3 className="text-xs font-semibold tracking-wide text-zinc-500 uppercase">Primer administrador</h3>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Nombre">
              {(id) => <input id={id} required value={admin.firstName} onChange={setAdminField('firstName')} className={inputClass} />}
            </Field>
            <Field label="Apellido">
              {(id) => <input id={id} required value={admin.lastName} onChange={setAdminField('lastName')} className={inputClass} />}
            </Field>
          </div>
          <Field label="Correo" hint="Recibirá una contraseña temporal que verás al crear el colegio.">
            {(id) => <input id={id} type="email" required value={admin.email} onChange={setAdminField('email')} className={inputClass} />}
          </Field>
        </section>
      </form>
    </Dialog>
  );
}

import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Field, FormError, inputClass } from '@/components/ui/Field';
import { cn } from '@/lib/cn';
import { platformApiClient } from '../api';
import { LogoPicker, logoProblem, PlanPicker } from './SchoolFields';

const toSlug = (value) =>
  value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);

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
          <PlanPicker value={plan} onChange={setPlan} />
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

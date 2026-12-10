import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Field, FormError, inputClass } from '@/components/ui/Field';
import { platformApiClient } from '../api';
import { LogoPicker, logoProblem, PlanPicker } from './SchoolFields';

async function saveSchool({ school, name, plan, logo, removeLogo }) {
  const changes = Object.fromEntries(Object.entries({ name, plan }).filter(([key, value]) => value !== school[key]));
  if (Object.keys(changes).length) await platformApiClient.updateSchool(school.id, changes);
  if (logo) await platformApiClient.uploadSchoolLogo(school.id, logo);
  else if (removeLogo) await platformApiClient.removeSchoolLogo(school.id);
}

export function EditSchoolDialog({ school, onClose }) {
  const queryClient = useQueryClient();
  const [name, setName] = useState(school.name);
  const [plan, setPlan] = useState(school.plan);
  const [logo, setLogo] = useState(null);
  const [removeLogo, setRemoveLogo] = useState(false);
  const logoError = logo && logoProblem(logo);

  const currentLogo = useQuery({
    queryKey: ['platform', 'school-logo', school.id, school.logoFileId],
    queryFn: () => platformApiClient.schoolLogo(school.id),
    enabled: Boolean(school.logoFileId),
    staleTime: Infinity,
  });
  const currentUrl = useMemo(() => (currentLogo.data ? URL.createObjectURL(currentLogo.data) : null), [currentLogo.data]);
  useEffect(() => () => currentUrl && URL.revokeObjectURL(currentUrl), [currentUrl]);

  const save = useMutation({
    mutationFn: saveSchool,
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['platform', 'schools'] }),
    onSuccess: onClose,
  });

  const unchanged = name.trim() === school.name && plan === school.plan && !logo && !removeLogo;
  const submit = (event) => {
    event.preventDefault();
    if (logoError || unchanged) return;
    save.mutate({ school, name: name.trim(), plan, logo, removeLogo });
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title="Editar colegio"
      description={`Código de acceso: ${school.slug} (no se puede cambiar).`}
      className="max-w-lg"
      footer={
        <>
          <Button onClick={onClose} disabled={save.isPending}>
            Cancelar
          </Button>
          <Button variant="primary" type="submit" form="edit-school" loading={save.isPending} disabled={unchanged || Boolean(logoError)}>
            Guardar cambios
          </Button>
        </>
      }
    >
      <form id="edit-school" onSubmit={submit} className="space-y-4">
        <FormError
          error={save.error && { message: save.error.details?.length ? save.error.details.map((detail) => detail.issue).join(' · ') : save.error.message }}
        />
        <Field label="Nombre" hint="Es el nombre que se ve en el encabezado del colegio.">
          {(id) => (
            <input
              id={id}
              required
              minLength={3}
              maxLength={150}
              value={name}
              onChange={(e) => setName(e.target.value)}
              data-autofocus
              className={inputClass}
            />
          )}
        </Field>
        <PlanPicker value={plan} onChange={setPlan} />
        {currentLogo.isError && <p className="text-xs text-red-600">No se pudo cargar el logo actual.</p>}
        <LogoPicker
          file={logo}
          onChange={(file) => {
            setLogo(file);
            if (file) setRemoveLogo(false);
          }}
          problem={logoError}
          currentUrl={currentUrl}
          removed={removeLogo}
          onRemovedChange={setRemoveLogo}
        />
      </form>
    </Dialog>
  );
}

import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Field, FormError, inputClass } from '@/components/ui/Field';
import { platformApiClient } from '../api';

export function ResetSchoolDialog({ school, onClose }) {
  const queryClient = useQueryClient();
  const [step, setStep] = useState('confirm');
  const [password, setPassword] = useState('');
  const reset = useMutation({
    mutationFn: () => platformApiClient.resetSchoolSettings(school.id, password),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['platform', 'schools'] });
      setStep('done');
    },
  });

  if (step === 'done') {
    return (
      <Dialog
        key="done"
        open
        onClose={onClose}
        title="Colegio restablecido"
        footer={
          <Button variant="primary" onClick={onClose}>
            Listo
          </Button>
        }
      >
        <p className="flex items-start gap-2 text-sm text-emerald-800">
          <CheckCircle2 className="mt-0.5 size-4 shrink-0" /> Se borró la actividad de {school.name} y quedó con la configuración de un colegio recién creado.
        </p>
      </Dialog>
    );
  }

  if (step === 'confirm') {
    return (
      <Dialog
        key="confirm"
        open
        onClose={onClose}
        title={`¿Restablecer ${school.name}?`}
        footer={
          <>
            <Button onClick={onClose} data-autofocus>
              Cancelar
            </Button>
            <Button variant="warning" onClick={() => setStep('password')}>
              Sí, restablecer
            </Button>
          </>
        }
      >
        <div className="flex items-start gap-3 rounded-lg bg-red-50 p-3 text-sm text-red-900 ring-1 ring-red-200">
          <AlertTriangle className="mt-0.5 size-5 shrink-0 text-red-600" />
          <div className="space-y-1.5">
            <p className="font-semibold">Se borrará para siempre toda la actividad del colegio y no se podrá recuperar:</p>
            <p>
              publicaciones de Inicio, mensajes, chat de docentes, notificaciones, tareas y entregas, notas, asistencia, reportes de conducta, reuniones,
              eventos del calendario, cobros y pagos, y los archivos subidos. También se quita el logo y los días de clase vuelven a ser de lunes a viernes.
            </p>
            <p>
              Se conservan las personas, los grados, las secciones, los cursos, las materias y los conceptos de cobro. El nombre, el plan y el estado no
              cambian.
            </p>
          </div>
        </div>
      </Dialog>
    );
  }

  return (
    <Dialog
      key="password"
      open
      onClose={onClose}
      title="Confirma con tu contraseña"
      description="Escribe la contraseña de tu usuario de super admin para restablecer el colegio."
      footer={
        <>
          <Button onClick={onClose} disabled={reset.isPending}>
            Cancelar
          </Button>
          <Button type="submit" form="reset-school" variant="primary" loading={reset.isPending} disabled={!password}>
            Restablecer
          </Button>
        </>
      }
    >
      <form
        id="reset-school"
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (password) reset.mutate();
        }}
      >
        <FormError error={reset.error} />
        <Field label="Tu contraseña">
          {(id) => (
            <input
              id={id}
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              data-autofocus
              className={inputClass}
            />
          )}
        </Field>
      </form>
    </Dialog>
  );
}

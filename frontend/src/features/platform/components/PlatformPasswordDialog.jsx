import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Field, FormError, inputClass } from '@/components/ui/Field';
import { platformApiClient } from '../api';
import { usePlatformStore } from '../store';

const MIN_LENGTH = 12;

export function PlatformPasswordDialog({ onClose }) {
  const setSession = usePlatformStore((state) => state.setSession);
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [repeat, setRepeat] = useState('');
  const change = useMutation({ mutationFn: platformApiClient.changePassword, onSuccess: setSession });

  const mismatch = repeat && next !== repeat;
  const valid = current && next.length >= MIN_LENGTH && next === repeat;

  const submit = (event) => {
    event.preventDefault();
    if (valid) change.mutate({ currentPassword: current, newPassword: next });
  };

  if (change.isSuccess) {
    return (
      <Dialog
        open
        onClose={onClose}
        title="Contraseña actualizada"
        footer={
          <Button variant="primary" onClick={onClose}>
            Listo
          </Button>
        }
      >
        <p className="flex items-start gap-2 text-sm text-emerald-800">
          <CheckCircle2 className="mt-0.5 size-4 shrink-0" /> Tu sesión sigue abierta aquí. Las sesiones que tenías en otros equipos se cerraron.
        </p>
      </Dialog>
    );
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title="Cambiar mi contraseña"
      footer={
        <>
          <Button onClick={onClose} disabled={change.isPending}>
            Cancelar
          </Button>
          <Button type="submit" form="platform-password" variant="primary" loading={change.isPending} disabled={!valid}>
            Cambiar
          </Button>
        </>
      }
    >
      <form id="platform-password" onSubmit={submit} className="space-y-4">
        <FormError error={change.error} />
        <Field label="Contraseña actual">
          {(id) => (
            <input
              id={id}
              type="password"
              autoComplete="current-password"
              value={current}
              onChange={(e) => setCurrent(e.target.value)}
              data-autofocus
              className={inputClass}
            />
          )}
        </Field>
        <Field label="Nueva contraseña" hint={`Mínimo ${MIN_LENGTH} caracteres.`}>
          {(id) => <input id={id} type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} className={inputClass} />}
        </Field>
        <Field label="Repite la nueva contraseña" hint={mismatch ? 'No coincide.' : undefined}>
          {(id) => (
            <input
              id={id}
              type="password"
              autoComplete="new-password"
              value={repeat}
              onChange={(e) => setRepeat(e.target.value)}
              aria-invalid={Boolean(mismatch)}
              className={inputClass}
            />
          )}
        </Field>
      </form>
    </Dialog>
  );
}

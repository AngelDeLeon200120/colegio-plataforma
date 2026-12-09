import { useMutation, useQuery } from '@tanstack/react-query';
import { KeyRound } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { FormError } from '@/components/ui/Field';
import { Skeleton } from '@/components/ui/Skeleton';
import { platformApiClient } from '../api';

export function SchoolAdminsDialog({ school, onClose, onReset }) {
  const admins = useQuery({ queryKey: ['platform', 'school-admins', school.id], queryFn: () => platformApiClient.schoolAdmins(school.id) });
  const reset = useMutation({ mutationFn: (userId) => platformApiClient.resetSchoolAdmin(school.id, userId), onSuccess: onReset });

  return (
    <Dialog open onClose={onClose} title="Administradores" description={`${school.name} · código ${school.slug}`}>
      <div className="space-y-3">
        <FormError error={admins.error ?? reset.error} />
        {admins.isLoading && <Skeleton className="h-16 w-full" />}
        {admins.data?.length === 0 && <p className="text-sm text-zinc-500">Este colegio no tiene administradores.</p>}
        <ul className="divide-y divide-zinc-100 rounded-lg border border-zinc-200">
          {admins.data?.map((admin) => (
            <li key={admin.id} className="flex items-center gap-3 px-3 py-2.5 text-sm">
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium text-zinc-900">
                  {admin.firstName} {admin.lastName}
                  {admin.status !== 'ACTIVE' && <span className="ml-2 text-xs font-normal text-zinc-400">deshabilitado</span>}
                </p>
                <p className="truncate font-mono text-xs text-zinc-500">{admin.email}</p>
              </div>
              <Button size="sm" loading={reset.isPending && reset.variables === admin.id} disabled={reset.isPending} onClick={() => reset.mutate(admin.id)}>
                <KeyRound className="size-3.5" /> Restablecer
              </Button>
            </li>
          ))}
        </ul>
        <p className="text-xs text-zinc-500">Restablecer genera una contraseña temporal nueva y cierra sus sesiones abiertas.</p>
      </div>
    </Dialog>
  );
}

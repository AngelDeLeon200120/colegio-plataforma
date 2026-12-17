import { useState } from 'react';
import { Navigate } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, KeyRound, LogOut, Pause, Pencil, Play, Plus, RotateCcw, ShieldCheck, Users } from 'lucide-react';
import logo from '@/assets/edubit-logo.png';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Field, FormError, inputClass } from '@/components/ui/Field';
import { Skeleton } from '@/components/ui/Skeleton';
import { FullScreenLoader } from '@/features/auth/RequireAuth';
import { cn } from '@/lib/cn';
import { platformApiClient } from './api';
import { CredentialsDialog } from './components/CredentialsDialog';
import { EditSchoolDialog } from './components/EditSchoolDialog';
import { NewSchoolDialog } from './components/NewSchoolDialog';
import { PlatformPasswordDialog } from './components/PlatformPasswordDialog';
import { ResetSchoolDialog } from './components/ResetSchoolDialog';
import { SchoolAdminsDialog } from './components/SchoolAdminsDialog';
import { usePlatformStore } from './store';
import { usePlatformSession } from './usePlatformSession';

const TABS = [
  { id: 'schools', label: 'Colegios', icon: Building2 },
  { id: 'admins', label: 'Super admins', icon: ShieldCheck },
];

const formatDate = (value) => (value ? new Date(value).toLocaleDateString('es-GT', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');

function PlanSelect({ school, onChange, disabled }) {
  return (
    <select
      value={school.plan}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value)}
      aria-label={`Plan de ${school.name}`}
      className={cn(
        'h-8 rounded-full border px-3 text-xs font-semibold focus:ring-2 focus:ring-zinc-200 focus:outline-none',
        school.plan === 'PREMIUM' ? 'border-[#e2b25c] bg-[#fdf5e4] text-[#7a5418]' : 'border-zinc-300 bg-white text-zinc-700',
      )}
    >
      <option value="STANDARD">Estándar</option>
      <option value="PREMIUM">Premium</option>
    </select>
  );
}

function SchoolsTab({ onCredentials }) {
  const queryClient = useQueryClient();
  const schools = useQuery({ queryKey: ['platform', 'schools'], queryFn: platformApiClient.schools });
  const update = useMutation({
    mutationFn: ({ id, ...body }) => platformApiClient.updateSchool(id, body),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['platform', 'schools'] }),
  });
  const [creating, setCreating] = useState(false);
  const [adminsOf, setAdminsOf] = useState(null);
  const [editing, setEditing] = useState(null);
  const [confirmSuspend, setConfirmSuspend] = useState(null);
  const [resetting, setResetting] = useState(null);

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-zinc-500">Cada colegio entra con su código de acceso. El plan y el estado se aplican al momento.</p>
        <Button variant="primary" onClick={() => setCreating(true)}>
          <Plus className="size-4" /> Nuevo colegio
        </Button>
      </div>
      <FormError error={schools.error ?? update.error} />
      {schools.isLoading && <Skeleton className="h-40 w-full rounded-lg" />}
      {schools.data && (
        <div className="overflow-x-auto rounded-lg border border-zinc-200 bg-white">
          <table className="w-full text-sm">
            <thead className="border-b border-zinc-200 bg-zinc-50 text-left text-xs text-zinc-500">
              <tr>
                <th className="px-4 py-2.5 font-medium">Colegio</th>
                <th className="px-4 py-2.5 font-medium">Plan</th>
                <th className="px-4 py-2.5 font-medium">Estado</th>
                <th className="px-4 py-2.5 font-medium">Personas</th>
                <th className="px-4 py-2.5 font-medium">Creado</th>
                <th className="px-4 py-2.5" />
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {schools.data.map((school) => {
                const suspended = school.status === 'SUSPENDED';
                const busy = update.isPending && update.variables?.id === school.id;
                return (
                  <tr key={school.id} className={cn(suspended && 'bg-zinc-50 text-zinc-500')}>
                    <td className="px-4 py-3">
                      <p className="font-medium text-zinc-900">{school.name}</p>
                      <p className="font-mono text-xs text-zinc-500">{school.slug}</p>
                    </td>
                    <td className="px-4 py-3">
                      <PlanSelect school={school} disabled={busy} onChange={(plan) => update.mutate({ id: school.id, plan })} />
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={cn(
                          'rounded-full px-2 py-0.5 text-xs font-medium',
                          suspended ? 'bg-red-50 text-red-700 ring-1 ring-red-200' : 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200',
                        )}
                      >
                        {suspended ? 'Suspendido' : 'Activo'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs whitespace-nowrap text-zinc-600">
                      <Users className="mr-1 inline size-3.5 text-zinc-400" />
                      {school.counts.admins} adm · {school.counts.teachers} doc · {school.counts.students} est
                    </td>
                    <td className="px-4 py-3 text-xs whitespace-nowrap text-zinc-500">{formatDate(school.createdAt)}</td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1">
                        <Button size="sm" variant="ghost" title="Editar colegio" onClick={() => setEditing(school)}>
                          <Pencil className="size-4" /> Editar
                        </Button>
                        <Button size="sm" variant="ghost" title="Administradores" onClick={() => setAdminsOf(school)}>
                          <KeyRound className="size-4" /> Admin
                        </Button>
                        {suspended ? (
                          <Button size="sm" variant="ghost" loading={busy} onClick={() => update.mutate({ id: school.id, status: 'ACTIVE' })}>
                            <Play className="size-4" /> Reactivar
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            variant={confirmSuspend === school.id ? 'warning' : 'ghost'}
                            loading={busy}
                            onClick={() => {
                              if (confirmSuspend !== school.id) return setConfirmSuspend(school.id);
                              update.mutate({ id: school.id, status: 'SUSPENDED' }, { onSettled: () => setConfirmSuspend(null) });
                            }}
                            onBlur={() => setConfirmSuspend(null)}
                          >
                            <Pause className="size-4" /> {confirmSuspend === school.id ? '¿Suspender? Nadie podrá entrar' : 'Suspender'}
                          </Button>
                        )}
                        <Button size="sm" variant="ghost" title="Restablecer configuración" onClick={() => setResetting(school)}>
                          <RotateCcw className="size-4" /> Restablecer
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {creating && (
        <NewSchoolDialog
          onClose={() => setCreating(false)}
          onCreated={({ school, admin, logoError }) => {
            setCreating(false);
            onCredentials({
              title: 'Colegio creado',
              intro:
                `Entrega estos datos al administrador de ${school.name}. Con ellos entra en la página de inicio de sesión de la plataforma.` +
                (logoError ? ` El colegio quedó sin logo: ${logoError}` : ''),
              rows: [
                ['Código', school.slug],
                ['Correo', admin.email],
                ['Contraseña', admin.temporaryPassword],
              ],
            });
          }}
        />
      )}
      {resetting && <ResetSchoolDialog school={resetting} onClose={() => setResetting(null)} />}
      {editing && <EditSchoolDialog school={editing} onClose={() => setEditing(null)} />}
      {adminsOf && (
        <SchoolAdminsDialog
          school={adminsOf}
          onClose={() => setAdminsOf(null)}
          onReset={({ email, temporaryPassword }) => {
            const school = adminsOf;
            setAdminsOf(null);
            onCredentials({
              title: 'Contraseña restablecida',
              intro: `Sus sesiones abiertas se cerraron. Entrega la contraseña nueva al administrador de ${school.name}.`,
              rows: [
                ['Código', school.slug],
                ['Correo', email],
                ['Contraseña', temporaryPassword],
              ],
            });
          }}
        />
      )}
    </section>
  );
}

function NewAdminDialog({ onClose, onCreated }) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState({ firstName: '', lastName: '', email: '' });
  const create = useMutation({
    mutationFn: platformApiClient.createAdmin,
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ['platform', 'admins'] });
      onCreated(result);
    },
  });
  const set = (field) => (event) => setForm({ ...form, [field]: event.target.value });

  return (
    <Dialog
      open
      onClose={onClose}
      title="Nuevo super admin"
      description="Tendrá acceso completo a este panel."
      footer={
        <>
          <Button onClick={onClose} disabled={create.isPending}>
            Cancelar
          </Button>
          <Button variant="primary" type="submit" form="new-admin" loading={create.isPending}>
            Crear
          </Button>
        </>
      }
    >
      <form
        id="new-admin"
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          create.mutate(form);
        }}
      >
        <FormError error={create.error} />
        <div className="grid grid-cols-2 gap-3">
          <Field label="Nombre">
            {(id) => <input id={id} required value={form.firstName} onChange={set('firstName')} data-autofocus className={inputClass} />}
          </Field>
          <Field label="Apellido">{(id) => <input id={id} required value={form.lastName} onChange={set('lastName')} className={inputClass} />}</Field>
        </div>
        <Field label="Correo">{(id) => <input id={id} type="email" required value={form.email} onChange={set('email')} className={inputClass} />}</Field>
      </form>
    </Dialog>
  );
}

function AdminsTab({ onCredentials }) {
  const myId = usePlatformStore((state) => state.admin?.id);
  const admins = useQuery({ queryKey: ['platform', 'admins'], queryFn: platformApiClient.admins });
  const reset = useMutation({
    mutationFn: platformApiClient.resetAdmin,
    onSuccess: ({ admin, temporaryPassword }) =>
      onCredentials({
        title: 'Contraseña restablecida',
        intro: `Sus sesiones abiertas se cerraron. Entrega la contraseña nueva a ${admin.firstName}; puede cambiarla con "Mi contraseña".`,
        rows: [
          ['Correo', admin.email],
          ['Contraseña', temporaryPassword],
        ],
      }),
  });
  const [creating, setCreating] = useState(false);
  const [confirmReset, setConfirmReset] = useState(null);

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-zinc-500">Cuentas del equipo de TecnoEdu con acceso a este panel.</p>
        <Button variant="primary" onClick={() => setCreating(true)}>
          <Plus className="size-4" /> Nuevo super admin
        </Button>
      </div>
      <FormError error={admins.error ?? reset.error} />
      {admins.isLoading && <Skeleton className="h-24 w-full rounded-lg" />}
      {admins.data && (
        <div className="overflow-x-auto rounded-lg border border-zinc-200 bg-white">
          <table className="w-full text-sm">
            <thead className="border-b border-zinc-200 bg-zinc-50 text-left text-xs text-zinc-500">
              <tr>
                <th className="px-4 py-2.5 font-medium">Nombre</th>
                <th className="px-4 py-2.5 font-medium">Correo</th>
                <th className="px-4 py-2.5 font-medium">Creado</th>
                <th className="px-4 py-2.5 font-medium">Último ingreso</th>
                <th className="px-4 py-2.5" />
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {admins.data.map((admin) => {
                const mine = admin.id === myId;
                const asking = confirmReset === admin.id;
                return (
                  <tr key={admin.id}>
                    <td className="px-4 py-3 font-medium whitespace-nowrap text-zinc-900">
                      {admin.firstName} {admin.lastName}
                      {mine && <span className="ml-2 rounded-full bg-zinc-100 px-2 py-0.5 text-xs font-normal text-zinc-600">Tú</span>}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-zinc-600">{admin.email}</td>
                    <td className="px-4 py-3 text-xs whitespace-nowrap text-zinc-500">{formatDate(admin.createdAt)}</td>
                    <td className="px-4 py-3 text-xs whitespace-nowrap text-zinc-500">{formatDate(admin.lastLoginAt)}</td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end">
                        {!mine && (
                          <Button
                            size="sm"
                            variant={asking ? 'warning' : 'ghost'}
                            loading={reset.isPending && reset.variables === admin.id}
                            onClick={() => {
                              if (!asking) return setConfirmReset(admin.id);
                              reset.mutate(admin.id, { onSettled: () => setConfirmReset(null) });
                            }}
                            onBlur={() => setConfirmReset(null)}
                          >
                            <KeyRound className="size-4" /> {asking ? '¿Restablecer? Se cerrarán sus sesiones' : 'Restablecer'}
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {creating && (
        <NewAdminDialog
          onClose={() => setCreating(false)}
          onCreated={({ admin, temporaryPassword }) => {
            setCreating(false);
            onCredentials({
              title: 'Super admin creado',
              intro: `Entrega estos datos a ${admin.firstName}. Entra en /plataforma.`,
              rows: [
                ['Correo', admin.email],
                ['Contraseña', temporaryPassword],
              ],
            });
          }}
        />
      )}
    </section>
  );
}

export function PlatformPage() {
  const status = usePlatformSession();
  const admin = usePlatformStore((state) => state.admin);
  const clear = usePlatformStore((state) => state.clear);
  const queryClient = useQueryClient();
  const [tab, setTab] = useState('schools');
  const [credentials, setCredentials] = useState(null);
  const [changingPassword, setChangingPassword] = useState(false);

  if (status === 'loading') return <FullScreenLoader />;
  if (status === 'anonymous') return <Navigate to="/plataforma/login" replace />;

  const logout = async () => {
    await platformApiClient.logout().catch(() => null);
    queryClient.removeQueries({ queryKey: ['platform'] });
    clear();
  };

  return (
    <div className="h-full overflow-y-auto bg-[#faf6ee]">
      <header className="border-b border-[#e2b25c]/60 bg-white">
        <div className="mx-auto flex max-w-6xl items-center gap-4 px-4 py-3 sm:px-6">
          <img src={logo} alt="EDUBIT" className="h-10" />
          <span className="rounded-full bg-[#0f3a2e] px-2.5 py-0.5 text-xs font-semibold text-[#f3d48f]">Plataforma</span>
          <div className="ml-auto flex items-center gap-3 text-sm">
            <span className="hidden text-zinc-600 sm:inline">
              {admin?.firstName} {admin?.lastName}
            </span>
            <Button size="sm" variant="ghost" onClick={() => setChangingPassword(true)}>
              <KeyRound className="size-4" /> Mi contraseña
            </Button>
            <Button size="sm" variant="ghost" onClick={logout}>
              <LogOut className="size-4" /> Salir
            </Button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        <div className="mb-5 flex border-b border-zinc-200" role="tablist">
          {TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              onClick={() => setTab(item.id)}
              className={cn(
                '-mb-px flex items-center gap-2 border-b-4 px-4 py-3 text-sm font-medium',
                tab === item.id ? 'border-[#0f3a2e] text-[#0f3a2e]' : 'border-transparent text-zinc-600 hover:bg-white/60',
              )}
            >
              <item.icon className="size-4" /> {item.label}
            </button>
          ))}
        </div>
        {tab === 'schools' ? <SchoolsTab onCredentials={setCredentials} /> : <AdminsTab onCredentials={setCredentials} />}
      </main>
      {changingPassword && <PlatformPasswordDialog onClose={() => setChangingPassword(false)} />}
      {credentials && <CredentialsDialog {...credentials} onClose={() => setCredentials(null)} />}
    </div>
  );
}

import { ApiError } from '@/lib/apiClient';
import { usePlatformStore } from './store';

const API_URL = import.meta.env.VITE_API_URL ?? '';

let refreshing = null;

export function refreshPlatformSession() {
  refreshing ??= fetch(`${API_URL}/api/v1/platform/auth/refresh`, { method: 'POST', credentials: 'include' })
    .then(async (res) => {
      if (!res.ok) throw new Error('refresh failed');
      usePlatformStore.getState().setSession((await res.json()).data);
      return true;
    })
    .catch(() => {
      usePlatformStore.getState().clear();
      return false;
    })
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

async function platformApi(path, { method = 'GET', body, retry = true } = {}) {
  const token = usePlatformStore.getState().accessToken;
  const isForm = body instanceof FormData;
  const res = await fetch(`${API_URL}/api/v1/platform${path}`, {
    method,
    credentials: 'include',
    headers: {
      Accept: 'application/json',
      ...(body !== undefined && !isForm && { 'Content-Type': 'application/json' }),
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: body === undefined || isForm ? body : JSON.stringify(body),
  });

  if (res.status === 204) return null;
  const payload = await res.json().catch(() => null);
  if (res.status === 401 && payload?.error?.code === 'TOKEN_EXPIRED' && retry && (await refreshPlatformSession())) {
    return platformApi(path, { method, body, retry: false });
  }
  if (res.status === 401 && !path.startsWith('/auth/')) usePlatformStore.getState().clear();
  if (!res.ok) throw new ApiError(res.status, payload?.error);
  return payload?.data;
}

async function platformBlob(path, retry = true) {
  const token = usePlatformStore.getState().accessToken;
  const res = await fetch(`${API_URL}/api/v1/platform${path}`, { credentials: 'include', headers: token ? { Authorization: `Bearer ${token}` } : {} });
  if (res.status === 401 && retry && (await refreshPlatformSession())) return platformBlob(path, false);
  if (!res.ok) throw new ApiError(res.status, (await res.json().catch(() => null))?.error);
  return res.blob();
}

export const platformApiClient = {
  login: (body) => platformApi('/auth/login', { method: 'POST', body }),
  changePassword: (body) => platformApi('/auth/password', { method: 'POST', body }),
  logout: () => platformApi('/auth/logout', { method: 'POST' }),
  schools: () => platformApi('/schools'),
  createSchool: (body) => platformApi('/schools', { method: 'POST', body }),
  uploadSchoolLogo(id, logo) {
    const form = new FormData();
    form.append('logo', logo);
    return platformApi(`/schools/${id}/logo`, { method: 'POST', body: form });
  },
  removeSchoolLogo: (id) => platformApi(`/schools/${id}/logo`, { method: 'DELETE' }),
  schoolLogo: (id) => platformBlob(`/schools/${id}/logo`),
  updateSchool: (id, body) => platformApi(`/schools/${id}`, { method: 'PATCH', body }),
  resetSchoolSettings: (id, password) => platformApi(`/schools/${id}/reset-settings`, { method: 'POST', body: { password } }),
  schoolAdmins: (id) => platformApi(`/schools/${id}/admins`),
  resetSchoolAdmin: (id, userId) => platformApi(`/schools/${id}/admins/${userId}/reset-password`, { method: 'POST' }),
  admins: () => platformApi('/admins'),
  resetAdmin: (id) => platformApi(`/admins/${id}/reset-password`, { method: 'POST' }),
  createAdmin: (body) => platformApi('/admins', { method: 'POST', body }),
};

import { io } from 'socket.io-client';
import { queryClient } from '@/app/providers';
import { useAuthStore } from '@/features/auth/store';
import { refreshSession } from '@/features/auth/session';

const RESYNC_AFTER_HIDDEN_MS = 15_000;

let socket = null;
let connectedBefore = false;
let hiddenAt = null;

const resync = () => queryClient.invalidateQueries();

function onVisibilityChange() {
  if (document.visibilityState === 'hidden') {
    hiddenAt = Date.now();
    return;
  }
  const wasAway = hiddenAt !== null && Date.now() - hiddenAt >= RESYNC_AFTER_HIDDEN_MS;
  hiddenAt = null;
  if (!socket?.active) return;
  if (!socket.connected) socket.disconnect().connect();
  else if (wasAway) resync();
}

export function getSocket() {
  if (!socket) {
    socket = io(import.meta.env.VITE_API_URL || undefined, {
      autoConnect: false,
      transports: ['websocket'],
      // Función: se reevalúa en cada reconexión, así toma el token renovado
      auth: (cb) => cb({ token: useAuthStore.getState().accessToken }),
    });

    socket.on('connect', () => {
      if (connectedBefore) resync();
      connectedBefore = true;
    });

    socket.on('connect_error', async (err) => {
      const code = err.data?.code;
      if (code === 'TOKEN_EXPIRED' && (await refreshSession())) socket.connect();
      else if (code === 'SESSION_REVOKED') useAuthStore.getState().clear();
    });

    // "Cerrar todas las sesiones" desde otro dispositivo
    socket.on('session:revoked', () => useAuthStore.getState().clear());

    document.addEventListener('visibilitychange', onVisibilityChange);
  }
  if (!socket.connected) socket.connect();
  return socket;
}

export function disconnectSocket() {
  connectedBefore = false;
  socket?.disconnect();
}

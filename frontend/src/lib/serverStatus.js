import { create } from 'zustand';

const API_URL = import.meta.env.VITE_API_URL ?? '';
const RETRY_MS = 5000;
const UNAVAILABLE = new Set([502, 503, 504, 520, 521, 522, 523, 524, 525, 526, 527, 530]);

export const useServerStatus = create(() => ({ down: false, checking: false }));

let timer = null;
let probing = null;

async function isServerUp() {
  try {
    const res = await fetch(`${API_URL}/api/v1/ready`, { cache: 'no-store', credentials: 'include' });
    return res.ok;
  } catch {
    return false;
  }
}

function scheduleRetry() {
  clearTimeout(timer);
  timer = setTimeout(() => checkServer(), RETRY_MS);
}

export function checkServer() {
  if (probing) return probing;
  useServerStatus.setState({ checking: true });
  probing = isServerUp().then((up) => {
    probing = null;
    const wasDown = useServerStatus.getState().down;
    useServerStatus.setState({ down: !up, checking: false });
    if (up) {
      clearTimeout(timer);
      if (wasDown) window.dispatchEvent(new Event('server:back'));
    } else {
      scheduleRetry();
    }
    return up;
  });
  return probing;
}

export function reportNetworkFailure() {
  if (!useServerStatus.getState().down) checkServer();
}

export function reportResponse(res) {
  if (UNAVAILABLE.has(res.status)) reportNetworkFailure();
}

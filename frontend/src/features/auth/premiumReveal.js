const REVEAL_KEY = 'premium-reveal';

export function markPremiumReveal() {
  try {
    sessionStorage.setItem(REVEAL_KEY, '1');
  } catch {
    return;
  }
}

export function takePremiumReveal() {
  try {
    const pending = sessionStorage.getItem(REVEAL_KEY) === '1';
    sessionStorage.removeItem(REVEAL_KEY);
    return pending;
  } catch {
    return false;
  }
}

export function hasPremiumReveal() {
  try {
    return sessionStorage.getItem(REVEAL_KEY) === '1';
  } catch {
    return false;
  }
}

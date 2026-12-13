let authToken = localStorage.getItem('finary_pin_token') || '';

export function setAuthToken(token: string) {
  authToken = token;
  if (token) {
    localStorage.setItem('finary_pin_token', token);
  } else {
    localStorage.removeItem('finary_pin_token');
  }
}

export async function apiFetch<T>(url: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers || {});
  if (!headers.has('Content-Type') && init.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (authToken) {
    headers.set('x-finary-token', authToken);
  }

  const res = await fetch(url, { ...init, headers });
  if (res.status === 401) {
    window.dispatchEvent(new CustomEvent('finary:pin-required'));
    throw new Error('Code PIN requis');
  }
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || `Erreur HTTP ${res.status}`);
  }
  return res.json() as Promise<T>;
}

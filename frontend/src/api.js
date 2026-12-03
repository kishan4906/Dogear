const BASE = import.meta.env.VITE_API_URL;

export const tokenStore = {
  get: () => localStorage.getItem('token'),
  set: (t) => localStorage.setItem('token', t),
  clear: () => localStorage.removeItem('token'),
};

// One place that adds the auth header and turns errors into exceptions.
// Pass `body` for JSON, `form` for file uploads (FormData), `raw: true` to get the Response itself.
export async function api(path, { method = 'GET', body, form, raw } = {}) {
  const headers = {};
  const token = tokenStore.get();
  if (token) headers.Authorization = `Bearer ${token}`;

  let payload;
  if (form) {
    payload = form; // the browser sets the multipart Content-Type itself
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }

  const res = await fetch(BASE + path, { method, headers, body: payload });

  // Expired/invalid token while logged in: log out. (A wrong password on the
  // login page is also a 401, but there is no token yet, so it is not caught here.)
  if (res.status === 401 && token) {
    tokenStore.clear();
    window.location.assign('/login');
    throw new Error('Session expired');
  }

  if (raw) return res;
  if (res.status === 204) return null;

  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Request failed');
  return data;
}

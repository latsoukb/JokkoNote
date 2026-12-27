/**
 * Connexion « Google » : le même compte que dans SeNote (Supabase Auth, PKCE), et les classes SeNia.
 * Les droits sont vérifiés par la base et par le serveur sync, jamais ici.
 */
const URL_BASE = 'https://yftgvqbqrflqcikmotcm.supabase.co';
const ANON_KEY = 'sb_publishable_dxf6-BIHZCtdYbtbBOeQsA_Rx3hNzqu'; // publique par conception
const SESSION = 'jokko-google-session';
const VERIFIER = 'jokko-google-verifier';

const b64url = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

const request = async (path, body, token) => {
  const res = await fetch(URL_BASE + path, {
    method: 'POST',
    headers: { apikey: ANON_KEY, 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body || {}),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.message || data?.error_description || data?.msg || 'Impossible pour le moment.');
  return data;
};

export const startGoogleLogin = async () => {
  const verifier = b64url(crypto.getRandomValues(new Uint8Array(48)));
  sessionStorage.setItem(VERIFIER, verifier);
  const challenge = b64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
  const params = new URLSearchParams({
    provider: 'google',
    redirect_to: `${window.location.origin}${process.env.PUBLIC_URL || ''}/`,
    code_challenge: challenge,
    code_challenge_method: 's256',
    prompt: 'select_account',
  });
  window.location.assign(`${URL_BASE}/auth/v1/authorize?${params}`);
};

const keep = (data) => {
  const session = {
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    expires_at: Date.now() + (data.expires_in || 3600) * 1000,
  };
  sessionStorage.setItem(SESSION, JSON.stringify(session));
  return session;
};

export const googleSession = () => {
  try {
    return JSON.parse(sessionStorage.getItem(SESSION) || 'null');
  } catch {
    return null;
  }
};

let pending = null;
/** Au retour de Google (`?code=` dans l'adresse) : la session, ou null s'il n'y a rien à traiter. */
export const finishGoogleLogin = () => {
  if (pending) return pending;
  const url = new URL(window.location.href);
  const code = url.searchParams.get('code');
  const verifier = sessionStorage.getItem(VERIFIER);
  if (!code || !verifier) return Promise.resolve(null);
  sessionStorage.removeItem(VERIFIER);
  url.searchParams.delete('code');
  window.history.replaceState(null, '', url.pathname + url.search);
  pending = request('/auth/v1/token?grant_type=pkce', { auth_code: code, code_verifier: verifier }).then(keep);
  return pending;
};

/** Jeton à jour (renouvelé cinq minutes avant la fin). */
export const freshGoogleSession = async () => {
  const session = googleSession();
  if (!session || session.expires_at - Date.now() > 5 * 60_000) return session;
  return keep(await request('/auth/v1/token?grant_type=refresh_token', { refresh_token: session.refresh_token }));
};

export const endGoogleSession = () => {
  const session = googleSession();
  sessionStorage.removeItem(SESSION);
  if (session) request('/auth/v1/logout?scope=local', {}, session.access_token).catch(() => {});
};

const rpc = async (name, args) => {
  const session = await freshGoogleSession();
  return request(`/rest/v1/rpc/${name}`, args, session?.access_token);
};

export const teacherClasses = () => rpc('teacher_classes');
export const saveSeniaClass = ({ syncId, name, level, series }) =>
  rpc('teacher_save_class', { p_sync_id: syncId, p_name: name, p_level: level || null, p_series: series || null });
export const removeSeniaMember = (classUuid, userId) => rpc('teacher_remove_member', { p_class: classUuid, p_user: userId });
/** « teacher_delete_class » archive : élèves, devoirs, copies et notes sont gardés. */
export const archiveSeniaClass = (syncId) => rpc('teacher_delete_class', { p_sync_id: syncId });
export const restoreSeniaClass = (syncId) => rpc('teacher_restore_class', { p_sync_id: syncId });

/**
 * Le compte Google de SeNote (Supabase Auth, PKCE) et sa base : classes, devoirs, copies, notes.
 * Tous les droits sont vérifiés par la base (SeNote : supabase/roles.sql, devoirs.sql), jamais ici.
 */
import { fromServer, safeFetch, UserError } from './errors';

export const URL_BASE = 'https://yftgvqbqrflqcikmotcm.supabase.co';
export const ANON_KEY = 'sb_publishable_dxf6-BIHZCtdYbtbBOeQsA_Rx3hNzqu'; // publique par conception
const SESSION = 'jokko-google-session';
const VERIFIER = 'jokko-google-verifier';
const BUCKET = 'devoirs';
export const MAX_FILE_BYTES = 20 * 1024 * 1024;

const b64url = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

const request = async (path, body, token) => {
  const res = await safeFetch(URL_BASE + path, {
    method: 'POST',
    headers: { apikey: ANON_KEY, 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body || {}),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw Object.assign(fromServer(data?.message || data?.error_description || data?.msg, res.status), { status: res.status });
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
    user_id: data.user?.id,
    name: data.user?.user_metadata?.full_name || data.user?.email || 'Enseignant',
    email: data.user?.email || '',
    photo: data.user?.user_metadata?.avatar_url || data.user?.user_metadata?.picture || '',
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

/** Session refusée par Google ou par le serveur : l'écran de connexion revient, avec ce message. */
export const SESSION_LOST = 'jokko-session-lost';
const lost = () => {
  sessionStorage.removeItem(SESSION);
  const error = new UserError('Ta session a expiré : reconnecte-toi. Tes corrections en cours sont gardées sur cet appareil.', 'session');
  window.dispatchEvent(new CustomEvent(SESSION_LOST, { detail: error.message }));
  return error;
};

let renewing = null;
const renew = (session) => {
  // Un seul renouvellement à la fois : le jeton de renouvellement ne sert qu'une fois.
  renewing = renewing || request('/auth/v1/token?grant_type=refresh_token', { refresh_token: session.refresh_token })
    .then(keep)
    // Un refus net seulement : une coupure, une panne ou trop de demandes ne déconnectent personne.
    .catch((e) => { throw [400, 401, 403].includes(e.status) ? lost() : e; })
    .finally(() => { renewing = null; });
  return renewing;
};
/** Jeton à jour (renouvelé cinq minutes avant la fin). */
export const freshGoogleSession = async () => {
  const session = googleSession();
  return !session || session.expires_at - Date.now() > 5 * 60_000 ? session : renew(session);
};

export const endGoogleSession = () => {
  const session = googleSession();
  sessionStorage.removeItem(SESSION);
  pending = null;
  if (session) request('/auth/v1/logout?scope=local', {}, session.access_token).catch(() => {});
};

const token = async () => {
  const session = await freshGoogleSession();
  if (!session) throw lost();
  return session.access_token;
};
export const rpc = async (name, args) => {
  const path = `/rest/v1/rpc/${name}`;
  const used = await token();
  try {
    return await request(path, args, used);
  } catch (e) {
    // Jeton refusé avant l'heure prévue : renouvelé une fois. S'il est refusé aussi, la session est finie.
    if (e.status !== 401 || !googleSession()) throw e;
    const now = googleSession();
    return request(path, args, (now.access_token === used ? await renew(now) : now).access_token);
  }
};

/* Compte */
export const myAccount = () => rpc('my_account');
/** Demande d'accès enseignant : l'administrateur est prévenu et décide. Le rôle du compte dans SeNote n'y change rien. */
export const askTeacher = () => rpc('ask_teacher');
/** Nom affiché du compte (le même que dans SeNote) ; null s'il n'a jamais été choisi. */
export const displayName = () => rpc('my_display_name');
export const setDisplayName = (name) => rpc('set_display_name', { p_name: name });

/* Administration : la base refuse tout compte qui n'est pas administrateur. */
export const adminOverview = () => rpc('admin_overview');
export const decideTeacher = (userId, approve) => rpc('admin_decide_teacher', { p_user: userId, p_approve: approve });
export const revokeTeacher = (userId) => rpc('admin_revoke_teacher', { p_user: userId });

/* Classes */
export const teacherClasses = () => rpc('teacher_classes');
export const archivedClasses = () => rpc('teacher_archived_classes');
export const classDetails = () => rpc('teacher_class_details');
export const saveClass = ({ syncId, name, level, series }) =>
  rpc('teacher_save_class', { p_sync_id: syncId, p_name: name, p_level: level || null, p_series: series || null });
export const removeMember = (classUuid, userId) => rpc('teacher_remove_member', { p_class: classUuid, p_user: userId });
/** Demande d'adhésion : acceptée ou refusée. Sans acceptation, l'élève n'est pas dans la classe. */
export const decideJoin = (classUuid, userId, accept) =>
  rpc('teacher_decide_join', { p_class: classUuid, p_user: userId, p_accept: accept });
/* Notifications du bureau */
export const savePush = (endpoint, p256dh, auth) =>
  rpc('save_jokko_push_subscription', { p_endpoint: endpoint, p_p256dh: p256dh, p_auth: auth });
export const removePush = (endpoint) => rpc('remove_push_subscription', { p_endpoint: endpoint });
/** « teacher_delete_class » archive : élèves, devoirs, copies et notes sont gardés. */
export const archiveClass = (syncId) => rpc('teacher_delete_class', { p_sync_id: syncId });
export const restoreClass = (syncId) => rpc('teacher_restore_class', { p_sync_id: syncId });

/* Devoirs */
export const listDevoirs = () => rpc('devoirs_list');
export const copiesOf = (id) => rpc('devoir_copies_of', { p_id: id });
export const updateDevoir = (id, { title, instructions, due }) =>
  rpc('devoir_update', { p_id: id, p_title: title, p_instructions: instructions, p_due: due });
export const deleteDevoir = (id) => rpc('devoir_delete', { p_id: id });
export const restoreDevoir = (id) => rpc('devoir_restore', { p_id: id });
export const returnCopies = (id, student = null) => rpc('devoir_return', { p_id: id, p_student: student });

const upload = async (path, blob) => {
  if (blob.size > MAX_FILE_BYTES) throw new UserError('Le fichier dépasse 20 Mo.', 'too_big');
  const res = await safeFetch(`${URL_BASE}/storage/v1/object/${BUCKET}/${path}`, {
    method: 'POST',
    headers: { apikey: ANON_KEY, Authorization: `Bearer ${await token()}`, 'Content-Type': 'application/pdf' },
    body: blob,
  }, 180_000);
  if (!res.ok) throw new UserError('Le fichier n’a pas pu être envoyé. Réessaie.', 'upload');
  return path;
};

export const downloadFile = async (path) => {
  const res = await safeFetch(`${URL_BASE}/storage/v1/object/authenticated/${BUCKET}/${path}`, {
    headers: { apikey: ANON_KEY, Authorization: `Bearer ${await token()}` },
  }, 180_000);
  if (!res.ok) throw new UserError('Le document n’a pas pu être ouvert. Réessaie.', 'download');
  return res.blob();
};

export const createDevoir = async ({ classId, title, instructions, due, file, fileName, max, students = null }) => {
  const userId = googleSession()?.user_id;
  const path = file ? await upload(`sujets/${userId}/${crypto.randomUUID()}.pdf`, file) : null;
  return rpc('devoir_create', {
    p_class: classId, p_title: title, p_instructions: instructions, p_due: due,
    p_path: path, p_file_name: fileName || null, p_max: max,
    // Seulement si on a choisi : une base plus ancienne refuse alors, au lieu de donner le devoir à toute la classe.
    ...(students ? { p_students: students } : {}),
  });
};

export const gradeCopy = async (devoirId, studentId, { version, mark, comment, corrected }) => {
  const path = corrected ? await upload(`corriges/${devoirId}/${studentId}/${crypto.randomUUID()}.pdf`, corrected) : null;
  await rpc('devoir_grade', { p_id: devoirId, p_student: studentId, p_version: version, p_mark: mark, p_comment: comment, p_corrected: path });
  return path;
};

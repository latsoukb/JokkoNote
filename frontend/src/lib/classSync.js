/**
 * Messages aux tablettes, dans Supabase (SeNote : `supabase/messages.sql`). Les classes et les devoirs
 * n'en dépendent pas (voir senote.js) : si la messagerie est en panne, seuls les messages le sont.
 */
import { safeFetch, UserError } from './errors';
import { ANON_KEY, URL_BASE } from './senote';

export const COMM_TYPES = { MESSAGE: 'message', PDF: 'pdf', IMAGE: 'image' };
export const MESSAGING_DOWN = 'La messagerie est momentanément indisponible. Réessaie dans quelques minutes.';

// Jeton Google (un JWT) ou jeton d'un ancien compte (24 h) — gardé pour l'onglet seulement.
const TOKEN_KEY = 'jokko-teacher-token';
export const setAuthToken = (token) => {
  try {
    if (token) sessionStorage.setItem(TOKEN_KEY, token);
    else sessionStorage.removeItem(TOKEN_KEY);
  } catch {
    /* ignore */
  }
};
const authToken = () => {
  try {
    return sessionStorage.getItem(TOKEN_KEY) || '';
  } catch {
    return '';
  }
};

// Ce que la base refuse, dit simplement. `status` sert aux écrans (403 : classe à créer ; 409 : code pris).
const REFUSALS = {
  invalid: [400, 'Demande incomplète : vérifie les champs.'],
  bad_device: [400, 'Ce code de tablette est trop court : il en faut 8 caractères.'],
  no_session: [401, 'Ta session a expiré : reconnecte-toi.'],
  not_teacher: [403, 'Ce compte n’a pas l’accès enseignant.'],
  not_owner: [403, 'Cette classe n’est pas à toi, ou n’existe pas pour les messages.'],
  not_found: [404, 'Ce message n’existe plus.'],
  bad_students: [400, 'Un élève choisi n’est plus dans la classe : recommence le choix.'],
  exists: [409, 'Ce code de classe est déjà pris : choisis-en un autre.'],
  archived: [409, 'Classe archivée : restaure-la d’abord.'],
  rate_limited: [429, 'Beaucoup de classes créées aujourd’hui : réessaie demain.'],
  no_code: [409, 'Le code n’a pas pu être tiré. Réessaie.'],
  too_big: [413, 'Les fichiers sont trop lourds.'],
};

const rpc = async (name, args = {}) => {
  const token = authToken();
  const google = token.split('.').length === 3;
  let res;
  try {
    res = await safeFetch(`${URL_BASE}/rest/v1/rpc/${name}`, {
      method: 'POST',
      headers: { apikey: ANON_KEY, 'Content-Type': 'application/json', ...(google ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({ ...args, p_session: google || !token ? null : token }),
    }, 60_000);
  } catch {
    throw new UserError(MESSAGING_DOWN, 'down');
  }
  if (res.status === 204) return null;
  const data = await res.json().catch(() => null);
  if (res.ok) return data;
  const known = (data?.code === 'PGRST202' && [404, 'Cette nouveauté n’est pas encore activée sur le serveur. Rien n’a été envoyé.']) || REFUSALS[data?.message] || (res.status === 401 ? REFUSALS.no_session : null);
  if (!known) throw new UserError(MESSAGING_DOWN, 'down');
  throw Object.assign(new UserError(known[1], 'refused'), { status: known[0] });
};

export const loginTeacher = async (login, password) => {
  let res;
  try {
    res = await safeFetch(`${URL_BASE}/functions/v1/jokko-login`, {
      method: 'POST',
      headers: { apikey: ANON_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ login, password }),
    });
  } catch {
    throw new UserError(MESSAGING_DOWN, 'down');
  }
  const data = await res.json().catch(() => null);
  if (res.status === 401 || res.status === 400) throw new UserError('Identifiant ou mot de passe incorrect.', 'login');
  if (res.status === 429) throw new UserError('Trop d’essais : attends quinze minutes.', 'login');
  if (!res.ok || !data?.token) throw new UserError(MESSAGING_DOWN, 'down');
  setAuthToken(data.token);
  return data.teacher;
};

/** { classes, archived } */
export const fetchSyncClasses = () => rpc('jokko_classes_list');
export const createSyncClass = (classId, name) => rpc('jokko_class_create', { p_class: classId, p_name: name });
/** École, matière, classe : le serveur donne le code, unique pour toutes les écoles. */
export const newClass = ({ school, subject, group, level, series }) =>
  rpc('jokko_class_new', { p_school: school, p_subject: subject, p_class: group, p_level: level || null, p_series: series || null });
export const renameSyncClass = (classId, name) => rpc('jokko_class_rename', { p_class: classId, p_name: name });
export const archiveSyncClass = (classId, archive) => rpc('jokko_class_archive', { p_class: classId, p_archive: archive });
export const fetchClassDetails = (classId) => rpc('jokko_class', { p_class: classId });
export const removeStudent = (classId, deviceId) => rpc('jokko_unenroll', { p_class: classId, p_device: deviceId });
export const enrollStudent = (classId, deviceId, displayName) =>
  rpc('jokko_enroll', { p_class: classId, p_device: normalizeDeviceId(deviceId), p_name: displayName });
export const pushClassCommunication = (classId, payload) => rpc('jokko_send', { p_class: classId, p_payload: payload });
/** À des élèves choisis, par leur compte. Fonction à part : une base plus ancienne refuse, au lieu d'écrire à toute la classe. */
export const messageStudents = (classId, payload, users) => rpc('jokko_send_to', { p_class: classId, p_payload: payload, p_users: users });
export const deleteCommunication = (classId, commId) => rpc('jokko_message_delete', { p_class: classId, p_id: commId });

export const fileToAttachment = (file) =>
  new Promise((resolve, reject) => {
    const type = file.type === 'application/pdf' ? COMM_TYPES.PDF : file.type.startsWith('image/') ? COMM_TYPES.IMAGE : null;
    if (!type) return reject(new UserError(`« ${file.name} » : choisis un PDF ou une image.`, 'bad_file'));
    if (file.size > 10 * 1024 * 1024) return reject(new UserError(`« ${file.name} » dépasse 10 Mo.`, 'too_big'));
    const reader = new FileReader();
    reader.onload = () => resolve({ type, dataUrl: reader.result, fileName: file.name, mimeType: file.type });
    reader.onerror = () => reject(new UserError(`« ${file.name} » n’a pas pu être lu.`, 'bad_file'));
    reader.readAsDataURL(file);
    return undefined;
  });

export const resolveCommType = (attachments) => {
  const types = new Set((attachments || []).map((a) => a.type));
  return types.size === 1 ? [...types][0] : COMM_TYPES.MESSAGE;
};

export const buildCommPayload = ({ title, body, attachments, teacherId, teacherName, deadlineAt, targetDeviceIds }) => {
  const list = attachments || [];
  return {
    type: resolveCommType(list),
    title: title?.trim() || 'Sans titre',
    body: body?.trim() || '',
    teacherId,
    teacherName,
    attachments: list.length ? list : null,
    attachment: list[0] || null,
    deadlineAt: deadlineAt || null,
    targetDeviceIds: targetDeviceIds?.length ? targetDeviceIds : null,
  };
};

export const normalizeDeviceId = (input) => {
  const raw = (input || '').trim();
  if (!raw) return '';
  return raw.startsWith('dev-') ? raw : `dev-${raw.toUpperCase()}`;
};

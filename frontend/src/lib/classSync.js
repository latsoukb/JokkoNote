/**
 * Serveur de messagerie (Render) : messages aux tablettes et anciens comptes à mot de passe.
 * Les classes et les devoirs n'en dépendent pas (voir senote.js) : s'il est en panne, seuls les messages le sont.
 */
import { safeFetch, UserError } from './errors';

export const COMM_TYPES = { MESSAGE: 'message', PDF: 'pdf', IMAGE: 'image' };
export const MESSAGING_DOWN = 'La messagerie est momentanément indisponible. Réessaie dans quelques minutes.';

const syncBase = () => (process.env.REACT_APP_JOKKO_SYNC_URL || '').replace(/\/$/, '');
export const isSyncConfigured = () => Boolean(syncBase());

// Token de session prof (sessionStorage, 24 h côté serveur).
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

const REFUSED = {
  400: 'Demande incomplète : vérifie les champs.',
  401: 'Ta session a expiré : reconnecte-toi.',
  403: 'Cette classe n’est pas à toi, ou n’existe pas pour les messages.',
  409: 'Ce code de classe est déjà pris : choisis-en un autre.',
  413: 'Les fichiers sont trop lourds.',
};

const call = async (path, { method = 'GET', body, auth = true } = {}) => {
  if (!syncBase()) throw new UserError(MESSAGING_DOWN, 'down');
  let res;
  try {
    res = await safeFetch(syncBase() + path, {
      method,
      headers: {
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(auth && authToken() ? { Authorization: `Bearer ${authToken()}` } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new UserError(MESSAGING_DOWN, 'down');
  }
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) {
    const message = REFUSED[res.status] || MESSAGING_DOWN;
    throw Object.assign(new UserError(message, REFUSED[res.status] ? 'refused' : 'down'), { status: res.status });
  }
  return data;
};

const room = (classId) => `/classes/${encodeURIComponent(classId)}`;

export const loginTeacher = async (login, password) => {
  try {
    const data = await call('/auth/login', { method: 'POST', body: { login, password }, auth: false });
    setAuthToken(data.token);
    return data.teacher;
  } catch (e) {
    if (e.status === 401) throw new UserError('Identifiant ou mot de passe incorrect.', 'login');
    throw e;
  }
};

/** { classes, archived } */
export const fetchSyncClasses = async (teacherId) => {
  const data = await call(`/teachers/${encodeURIComponent(teacherId)}/classes`);
  return { classes: data.classes || [], archived: data.archived || [] };
};
export const createSyncClass = (classId, name) => call('/classes', { method: 'POST', body: { classId, name } });
export const renameSyncClass = (classId, name) => call(room(classId), { method: 'PATCH', body: { name } });
export const archiveSyncClass = (classId, archive) => call(`${room(classId)}/${archive ? 'archive' : 'restore'}`, { method: 'POST' });
export const fetchClassDetails = (classId) => call(room(classId));
export const removeStudent = (classId, deviceId) =>
  call(`${room(classId)}/students/${encodeURIComponent(deviceId)}`, { method: 'DELETE' });
export const enrollStudent = (classId, deviceId, displayName) =>
  call(`${room(classId)}/students`, { method: 'POST', body: { deviceId: normalizeDeviceId(deviceId), displayName } });
export const pushClassCommunication = (classId, payload) =>
  call(`${room(classId)}/communications`, { method: 'POST', body: payload });
export const deleteCommunication = (classId, commId) =>
  call(`${room(classId)}/communications/${encodeURIComponent(commId)}`, { method: 'DELETE' });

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

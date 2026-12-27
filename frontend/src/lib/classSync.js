/**
 * Sync prof → élève entre JokkoNote (prof) et SeNote (élève).
 */

export const COMM_TYPES = {
  MESSAGE: 'message',
  PDF: 'pdf',
  IMAGE: 'image',
};

const syncBase = () => (process.env.REACT_APP_JOKKO_SYNC_URL || '').replace(/\/$/, '');

// Token de session prof (sessionStorage, 24 h cote serveur).
const TOKEN_KEY = 'jokko-teacher-token';

export const getAuthToken = () => {
  try {
    return sessionStorage.getItem(TOKEN_KEY) || '';
  } catch {
    return '';
  }
};

export const setAuthToken = (token) => {
  try {
    if (token) sessionStorage.setItem(TOKEN_KEY, token);
    else sessionStorage.removeItem(TOKEN_KEY);
  } catch {
    /* ignore */
  }
};

export const clearAuthToken = () => setAuthToken('');

const authHeaders = () => {
  const token = getAuthToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
};

const readFile = async (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });

export const fileToAttachment = async (file) => {
  const dataUrl = await readFile(file);
  const type = file.type === 'application/pdf'
    ? COMM_TYPES.PDF
    : file.type.startsWith('image/')
      ? COMM_TYPES.IMAGE
      : COMM_TYPES.MESSAGE;
  return { type, dataUrl, fileName: file.name, mimeType: file.type };
};

export const filesToAttachments = async (fileList) => {
  const files = Array.from(fileList || []);
  return Promise.all(files.map(fileToAttachment));
};

export const resolveCommType = (attachments, body) => {
  if (!attachments?.length) return COMM_TYPES.MESSAGE;
  if (attachments.length === 1) return attachments[0].type;
  const types = new Set(attachments.map((a) => a.type));
  if (types.size === 1 && types.has(COMM_TYPES.PDF)) return COMM_TYPES.PDF;
  if (types.size === 1 && types.has(COMM_TYPES.IMAGE)) return COMM_TYPES.IMAGE;
  return COMM_TYPES.MESSAGE;
};

const stripAttachmentForSend = (att) => ({
  type: att.type,
  dataUrl: att.dataUrl,
  fileName: att.fileName,
  mimeType: att.mimeType,
});

export const buildCommPayload = ({
  title,
  body,
  attachments,
  teacherId,
  teacherName,
  deadlineAt,
  targetDeviceIds,
}) => {
  const list = (attachments || []).map(stripAttachmentForSend);
  return {
    type: resolveCommType(list, body),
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
  if (raw.startsWith('dev-')) return raw;
  return `dev-${raw.toUpperCase()}`;
};

const authApiError = (res, data, fallback) => {
  if (res.status === 404) {
    return 'Authentification indisponible — le serveur sync doit être mis à jour (Render).';
  }
  return data.error || fallback;
};

export const registerTeacher = async (login, password, displayName) => {
  const base = syncBase();
  if (!base) throw new Error('Sync non configuré');
  const res = await fetch(`${base}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ login, password, displayName }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(authApiError(res, data, 'Inscription impossible'));
  if (data.token) setAuthToken(data.token);
  return { teacher: data.teacher, token: data.token || null };
};

export const loginTeacher = async (login, password) => {
  const base = syncBase();
  if (!base) throw new Error('Sync non configuré');
  const res = await fetch(`${base}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ login, password }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(authApiError(res, data, 'Connexion impossible'));
  if (data.token) setAuthToken(data.token);
  return { teacher: data.teacher, token: data.token || null };
};

export const loginWithGoogle = async (accessToken) => {
  const base = syncBase();
  if (!base) throw new Error('Sync non configuré');
  const res = await fetch(`${base}/auth/google`, { method: 'POST', headers: { Authorization: `Bearer ${accessToken}` } });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(authApiError(res, data, 'Connexion impossible'));
  return data.teacher;
};

/** { classes, archived } */
export const fetchTeacherClasses = async (teacherId) => {
  const base = syncBase();
  if (!base) return { classes: [], archived: [] };
  const res = await fetch(`${base}/teachers/${encodeURIComponent(teacherId)}/classes`, {
    headers: { ...authHeaders() },
  });
  if (!res.ok) return { classes: [], archived: [] };
  const data = await res.json();
  return { classes: data.classes || [], archived: data.archived || [] };
};

export const createClass = async (teacherId, { classId, name }) => {
  const base = syncBase();
  if (!base) throw new Error('Sync non configuré');
  const res = await fetch(`${base}/classes`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify({ classId, name, teacherId }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Création impossible');
  return data.class;
};

export const updateClass = async (classId, { name, teacherId }) => {
  const base = syncBase();
  if (!base) throw new Error('Sync non configuré');
  const res = await fetch(`${base}/classes/${encodeURIComponent(classId)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify({ name, teacherId }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Modification impossible');
  return data.class;
};

/** `action` : « archive » ou « restore ». Un serveur pas encore à jour répond 404 : rien n'est effacé. */
export const setClassArchivedApi = async (classId, action) => {
  const base = syncBase();
  if (!base) throw new Error('Sync non configuré');
  const res = await fetch(`${base}/classes/${encodeURIComponent(classId)}/${action}`, {
    method: 'POST',
    headers: { ...authHeaders() },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(res.status === 404 ? 'Serveur pas encore à jour : réessayez dans quelques minutes.' : data.error || 'Impossible pour le moment');
  return data;
};

export const fetchClassDetails = async (classId) => {
  const base = syncBase();
  if (!base) throw new Error('Sync non configuré');
  const res = await fetch(`${base}/classes/${encodeURIComponent(classId)}`, {
    headers: { ...authHeaders() },
  });
  if (!res.ok) throw new Error('Classe introuvable');
  return res.json();
};

export const enrollStudent = async (classId, deviceId, displayName) => {
  const base = syncBase();
  if (!base) throw new Error('Sync non configuré');
  const res = await fetch(`${base}/classes/${encodeURIComponent(classId)}/students`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify({ deviceId: normalizeDeviceId(deviceId), displayName }),
  });
  if (!res.ok) throw new Error('Inscription impossible');
  return res.json();
};

export const removeStudent = async (classId, deviceId) => {
  const base = syncBase();
  if (!base) return;
  await fetch(
    `${base}/classes/${encodeURIComponent(classId)}/students/${encodeURIComponent(normalizeDeviceId(deviceId))}`,
    { method: 'DELETE', headers: { ...authHeaders() } },
  );
};

export const pushClassCommunication = async (classId, payload) => {
  const base = syncBase();
  if (!base) throw new Error('REACT_APP_JOKKO_SYNC_URL non configuré');
  const res = await fetch(`${base}/classes/${encodeURIComponent(classId)}/communications`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error('Envoi impossible');
  return res.json();
};

export const deleteCommunication = async (classId, commId) => {
  const base = syncBase();
  if (!base) throw new Error('Sync non configuré');
  const res = await fetch(
    `${base}/classes/${encodeURIComponent(classId)}/communications/${encodeURIComponent(commId)}`,
    { method: 'DELETE', headers: { ...authHeaders() } },
  );
  if (!res.ok) throw new Error('Suppression impossible');
  return res.json();
};

export const isSyncConfigured = () => Boolean(syncBase());

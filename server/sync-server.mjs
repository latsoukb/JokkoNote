#!/usr/bin/env node
import crypto from 'node:crypto';
import http from 'node:http';
import {
  emptyClass,
  listClassIds,
  readClass,
  storageMode,
  writeClass,
} from './store.mjs';
import {
  createTeacherRecord,
  findTeacherByLogin,
  publicTeacher,
  removeDemoTeacherIfPresent,
  saveTeacher,
  seedDemoTeacherIfEmpty,
  teachersStorageMode,
  verifyTeacherPassword,
} from './teachers.mjs';
import { REFUSALS, senoteAccount } from './senote.mjs';

const SERVER_VERSION = 6;

// Inscription ouverte uniquement si JOKKO_ALLOW_REGISTER=true (creation du 1er compte).
const ALLOW_REGISTER = process.env.JOKKO_ALLOW_REGISTER === 'true';
// Origines autorisees : apps SeNote / JokkoNote (GitHub Pages), APK (https://localhost), dev local.
const ALLOWED_ORIGINS = (process.env.JOKKO_ALLOWED_ORIGINS || '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);
if (!ALLOWED_ORIGINS.length) {
  ALLOWED_ORIGINS.push(
    'https://latsoukb.github.io',
    'https://localhost',
    'http://localhost:3000',
    'http://localhost:3001'
  );
}

try {
  // Dev local uniquement : compte demo. Sinon on le supprime s'il existe.
  if (process.env.JOKKO_SEED_DEMO === 'true') {
    await seedDemoTeacherIfEmpty();
  } else {
    await removeDemoTeacherIfPresent();
  }
} catch (err) {
  console.error('Compte démo ignoré:', err.message);
}

const PORT = Number(process.env.PORT || 8787);

const readBody = async (req) => {
  let body = '';
  for await (const chunk of req) body += chunk;
  return body ? JSON.parse(body) : {};
};

const cors = (req, res) => {
  // Origine refletee uniquement si autorisee (plus de Allow-Origin: *).
  const origin = req.headers.origin;
  if (origin && ALLOWED_ORIGINS.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,DELETE,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
};

/* ── Sessions prof (token aleatoire, 24 h, en memoire) ── */

const sessions = new Map();

const createSession = (teacherId) => {
  const token = crypto.randomBytes(32).toString('hex');
  sessions.set(token, { teacherId, expiresAt: Date.now() + 24 * 60 * 60 * 1000 });
  return token;
};

const bearer = (req) => {
  const auth = req.headers.authorization || '';
  return auth.startsWith('Bearer ') ? auth.slice(7) : '';
};

const verifySession = (token) => {
  const session = sessions.get(token);
  if (!session) return null;
  if (session.expiresAt < Date.now()) {
    sessions.delete(token);
    return null;
  }
  return session.teacherId;
};

// Ancien compte (identifiant et mot de passe) ou compte Google SeNote valide. 401 sans session,
// 403 pour un compte Google qui n'est pas un enseignant valide. Renvoie le teacherId ou null (reponse envoyee).
const requireTeacher = async (req, res) => {
  const token = bearer(req);
  const teacherId = token ? verifySession(token) : null;
  if (teacherId) return teacherId;
  const account = await senoteAccount(token);
  if (account?.status === 'approved') return account.id;
  if (account) send(req, res, 403, { error: REFUSALS[account.status] });
  else send(req, res, 401, { error: 'Session prof requise — reconnectez-vous.' });
  return null;
};

// 403 si la classe n'appartient pas au prof connecte, 409 si elle est archivee (sauf archiver et restaurer).
const requireClassOwner = async (req, res, classId, teacherId, { archived = false } = {}) => {
  const store = await readClass(classId);
  // Proprietaire exact : une classe inconnue ou sans proprietaire n'est a personne.
  if (store.teacherId !== teacherId) {
    send(req, res, 403, { error: 'Non autorisé' });
    return null;
  }
  if (store.archivedAt && !archived) {
    send(req, res, 409, { error: 'Classe archivée : restaurez-la d’abord.' });
    return null;
  }
  return store;
};

const send = (req, res, status, body) => {
  cors(req, res);
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
};

const bareDeviceId = (id) => (id || '').replace(/^dev-/i, '').toUpperCase();

const deviceIdsMatch = (a, b) => {
  const A = bareDeviceId(a);
  const B = bareDeviceId(b);
  if (!A || !B) return false;
  if (A === B) return true;
  // Code de tablette : 8 caracteres au moins, sinon « A » lirait les messages de toutes les tablettes en « A… ».
  if (A.length < 8 || B.length < 8) return false;
  if (A.startsWith(B) || B.startsWith(A)) return true;
  if (A.slice(0, 8) === B.slice(0, 8)) return true;
  return false;
};

const normalizeDeviceId = (input) => {
  const raw = (input || '').trim();
  if (!raw) return '';
  if (raw.startsWith('dev-')) return raw;
  return `dev-${raw.toUpperCase()}`;
};

const liteAttachment = (att) =>
  att
    ? {
        type: att.type,
        fileName: att.fileName,
        mimeType: att.mimeType,
        hasData: Boolean(att.dataUrl),
      }
    : null;

const normalizeCommAttachments = (comm) => {
  const list = Array.isArray(comm.attachments) && comm.attachments.length
    ? comm.attachments
    : comm.attachment
      ? [comm.attachment]
      : [];
  return list;
};

const liteComm = (comm, classId) => {
  const attachments = normalizeCommAttachments(comm).map(liteAttachment);
  return {
    ...comm,
    classId,
    attachments,
    attachment: attachments[0] || null,
  };
};

const commVisibleToDevice = (comm, deviceId) => {
  const targets = comm.targetDeviceIds;
  if (!targets?.length) return true;
  return targets.some((t) => deviceIdsMatch(deviceId, t));
};

const findClassesForDevice = async (deviceId) => {
  const matches = [];
  const ids = await listClassIds();
  for (const id of ids) {
    const store = await readClass(id);
    if (!store.archivedAt && store.students?.some((s) => deviceIdsMatch(deviceId, s.deviceId))) {
      matches.push(store.classId);
    }
  }
  return matches;
};

const server = http.createServer(async (req, res) => {
  try {
    if (req.method === 'OPTIONS') {
      cors(req, res);
      res.writeHead(204);
      res.end();
      return;
    }

    const url = new URL(req.url, `http://localhost:${PORT}`);
    const parts = url.pathname.split('/').filter(Boolean);

    // Une adresse de classe ne contient que des lettres, chiffres et tirets : rien d'autre n'atteint le stockage.
    if (parts[0] === 'classes' && parts[1] && !/^[A-Za-z0-9-]{1,60}$/.test(parts[1])) {
      send(req, res, 404, { error: 'Classe introuvable' });
      return;
    }

    if (req.method === 'GET' && url.pathname === '/health') {
      // Toujours 200 (Render s'en sert pour déployer) ; `storageOk` dit si la base répond vraiment.
      const storageOk = await (async () => listClassIds())().then(() => true, () => false);
      send(req, res, 200, {
        ok: true,
        storageOk,
        storage: storageMode,
        teachers: teachersStorageMode(),
        auth: true,
        version: SERVER_VERSION,
      });
      return;
    }

    if (parts[0] === 'students' && parts[2] === 'inbox' && req.method === 'GET') {
      const deviceId = decodeURIComponent(parts[1]);
      const lite = url.searchParams.get('lite') === '1';
      const classIds = await findClassesForDevice(deviceId);
      const communications = [];
      for (const classId of classIds) {
        const store = await readClass(classId);
        for (const comm of store.communications || []) {
          if (!commVisibleToDevice(comm, deviceId)) continue;
          communications.push(lite ? liteComm(comm, classId) : { ...comm, classId });
        }
      }
      communications.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      send(req, res, 200, { enrolled: classIds.length > 0, classIds, communications });
      return;
    }

    if (parts[0] === 'auth' && parts[1] === 'register' && req.method === 'POST') {
      // Inscriptions fermees par defaut : JOKKO_ALLOW_REGISTER=true pour creer un compte.
      if (!ALLOW_REGISTER) {
        send(req, res, 403, { error: 'Inscriptions fermées — contactez l’administrateur.' });
        return;
      }
      const { login, password, displayName } = await readBody(req);
      if (!login?.trim() || !password || password.length < 6) {
        send(req, res, 400, { error: 'Identifiant et mot de passe (6 car. min.) requis' });
        return;
      }
      if (await findTeacherByLogin(login)) {
        send(req, res, 409, { error: 'Identifiant déjà utilisé' });
        return;
      }
      const teacher = createTeacherRecord(login, password, displayName);
      await saveTeacher(teacher);
      send(req, res, 201, { teacher: publicTeacher(teacher) });
      return;
    }

    if (parts[0] === 'auth' && parts[1] === 'google' && req.method === 'POST') {
      const account = await senoteAccount(bearer(req));
      if (!account) {
        send(req, res, 401, { error: 'Connexion Google refusée — recommencez.' });
      } else if (account.status !== 'approved') {
        send(req, res, 403, { error: REFUSALS[account.status] });
      } else {
        send(req, res, 200, { teacher: { id: account.id, displayName: account.displayName, google: true } });
      }
      return;
    }

    if (parts[0] === 'auth' && parts[1] === 'login' && req.method === 'POST') {
      const { login, password } = await readBody(req);
      const teacher = await findTeacherByLogin(login);
      if (!teacher || !verifyTeacherPassword(teacher, password)) {
        send(req, res, 401, { error: 'Identifiant ou mot de passe incorrect' });
        return;
      }
      const token = createSession(teacher.id);
      send(req, res, 200, { teacher: publicTeacher(teacher), token });
      return;
    }

    if (parts[0] === 'teachers' && parts[2] === 'classes' && req.method === 'GET') {
      const sessionTeacherId = await requireTeacher(req, res);
      if (!sessionTeacherId) return;
      const teacherId = decodeURIComponent(parts[1]);
      if (teacherId !== sessionTeacherId) {
        send(req, res, 403, { error: 'Non autorisé' });
        return;
      }
      const ids = await listClassIds();
      const classes = [];
      const archived = [];
      for (const id of ids) {
        const store = await readClass(id);
        if (store.teacherId === teacherId) {
          (store.archivedAt ? archived : classes).push({
            id: store.classId,
            name: store.name || store.classId,
            studentCount: store.students?.length || 0,
            ...(store.archivedAt ? { archivedAt: store.archivedAt } : {}),
          });
        }
      }
      for (const list of [classes, archived]) list.sort((a, b) => a.name.localeCompare(b.name, 'fr'));
      send(req, res, 200, { classes, archived });
      return;
    }

    if (parts[0] === 'classes' && parts.length === 1 && req.method === 'POST') {
      const sessionTeacherId = await requireTeacher(req, res);
      if (!sessionTeacherId) return;
      const { classId, name } = await readBody(req);
      const teacherId = sessionTeacherId;
      const rawId = (classId || `CLS-${Date.now().toString(36).toUpperCase()}`)
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9-]/g, '');
      if (!rawId) {
        send(req, res, 400, { error: 'classId requis' });
        return;
      }
      const ids = await listClassIds();
      if (ids.includes(rawId)) {
        send(req, res, 409, { error: 'Cette classe existe déjà' });
        return;
      }
      const store = {
        ...emptyClass(rawId),
        name: (name || rawId).trim(),
        teacherId,
      };
      await writeClass(rawId, store);
      send(req, res, 201, { class: { id: store.classId, name: store.name } });
      return;
    }

    if (parts[0] === 'classes' && parts.length === 2 && req.method === 'GET') {
      const sessionTeacherId = await requireTeacher(req, res);
      if (!sessionTeacherId) return;
      const classId = decodeURIComponent(parts[1]);
      const store = await requireClassOwner(req, res, classId, sessionTeacherId);
      if (!store) return;
      send(req, res, 200, store);
      return;
    }

    if (parts[0] === 'classes' && parts.length === 2 && req.method === 'PATCH') {
      const sessionTeacherId = await requireTeacher(req, res);
      if (!sessionTeacherId) return;
      const classId = decodeURIComponent(parts[1]);
      const { name } = await readBody(req);
      const store = await requireClassOwner(req, res, classId, sessionTeacherId);
      if (!store) return;
      if (name?.trim()) store.name = name.trim();
      await writeClass(classId, store);
      send(req, res, 200, { class: { id: store.classId, name: store.name } });
      return;
    }

    // Une classe ne s'efface jamais : elle s'archive (messages et inscrits gardés) puis se restaure.
    // DELETE reste accepté pour les pages JokkoNote déjà ouvertes : il archive aussi.
    const archiving =
      parts[0] === 'classes' &&
      ((parts.length === 2 && req.method === 'DELETE') ||
        (parts.length === 3 && parts[2] === 'archive' && req.method === 'POST'));
    if (archiving || (parts[0] === 'classes' && parts.length === 3 && parts[2] === 'restore' && req.method === 'POST')) {
      const sessionTeacherId = await requireTeacher(req, res);
      if (!sessionTeacherId) return;
      const classId = decodeURIComponent(parts[1]);
      const store = await requireClassOwner(req, res, classId, sessionTeacherId, { archived: true });
      if (!store) return;
      store.archivedAt = archiving ? store.archivedAt || Date.now() : null;
      await writeClass(classId, store);
      send(req, res, 200, { ok: true });
      return;
    }

    if (parts[0] === 'classes' && parts[2] === 'students' && parts.length === 3 && req.method === 'POST') {
      const sessionTeacherId = await requireTeacher(req, res);
      if (!sessionTeacherId) return;
      const classId = decodeURIComponent(parts[1]);
      const store = await requireClassOwner(req, res, classId, sessionTeacherId);
      if (!store) return;
      const { deviceId, displayName } = await readBody(req);
      const normalizedId = normalizeDeviceId(deviceId);
      if (!normalizedId) {
        send(req, res, 400, { error: 'deviceId requis' });
        return;
      }
      const existing = store.students.find((s) => deviceIdsMatch(normalizedId, s.deviceId));
      if (existing) {
        existing.displayName = displayName?.trim() || existing.displayName;
        existing.updatedAt = Date.now();
      } else {
        store.students.push({
          deviceId: normalizedId,
          displayName: displayName?.trim() || 'Élève',
          enrolledAt: Date.now(),
        });
      }
      await writeClass(classId, store);
      send(req, res, 201, { ok: true });
      return;
    }

    if (parts[0] === 'classes' && parts[2] === 'students' && parts.length === 4 && req.method === 'DELETE') {
      const sessionTeacherId = await requireTeacher(req, res);
      if (!sessionTeacherId) return;
      const classId = decodeURIComponent(parts[1]);
      const deviceId = decodeURIComponent(parts[3]);
      const store = await requireClassOwner(req, res, classId, sessionTeacherId);
      if (!store) return;
      store.students = store.students.filter((s) => !deviceIdsMatch(deviceId, s.deviceId));
      await writeClass(classId, store);
      send(req, res, 200, { ok: true });
      return;
    }

    if (
      parts[0] === 'classes' &&
      parts[2] === 'communications' &&
      parts.length === 4 &&
      req.method === 'DELETE'
    ) {
      const sessionTeacherId = await requireTeacher(req, res);
      if (!sessionTeacherId) return;
      const classId = decodeURIComponent(parts[1]);
      const commId = decodeURIComponent(parts[3]);
      const store = await requireClassOwner(req, res, classId, sessionTeacherId);
      if (!store) return;
      const before = store.communications.length;
      store.communications = store.communications.filter((c) => c.id !== commId);
      if (store.communications.length === before) {
        send(req, res, 404, { error: 'Message introuvable' });
        return;
      }
      await writeClass(classId, store);
      send(req, res, 200, { ok: true });
      return;
    }

    if (
      parts[0] === 'classes' &&
      parts[2] === 'communications' &&
      parts.length === 4 &&
      req.method === 'GET'
    ) {
      const classId = decodeURIComponent(parts[1]);
      const commId = decodeURIComponent(parts[3]);
      const store = await readClass(classId);
      const comm = store.archivedAt ? null : store.communications.find((c) => c.id === commId);
      if (!comm) {
        send(req, res, 404, { error: 'Message introuvable' });
        return;
      }
      send(req, res, 200, { ...comm, classId });
      return;
    }

    if (parts[0] === 'classes' && parts[2] === 'communications' && parts.length === 3) {
      const classId = decodeURIComponent(parts[1]);
      if (req.method === 'GET') {
        const sessionTeacherId = await requireTeacher(req, res);
        if (!sessionTeacherId) return;
        const store = await requireClassOwner(req, res, classId, sessionTeacherId);
        if (!store) return;
        send(req, res, 200, { communications: store.communications });
        return;
      }
      if (req.method === 'POST') {
        const sessionTeacherId = await requireTeacher(req, res);
        if (!sessionTeacherId) return;
        const payload = await readBody(req);
        const store = await requireClassOwner(req, res, classId, sessionTeacherId);
        if (!store) return;
        const targets = Array.isArray(payload.targetDeviceIds)
          ? payload.targetDeviceIds.map(normalizeDeviceId).filter(Boolean)
          : null;
        const attachments = Array.isArray(payload.attachments) && payload.attachments.length
          ? payload.attachments
          : payload.attachment
            ? [payload.attachment]
            : [];
        const comm = {
          id: `comm-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          createdAt: Date.now(),
          readBy: [],
          ...payload,
          attachments,
          attachment: attachments[0] || null,
          targetDeviceIds: targets?.length ? targets : null,
        };
        store.communications.unshift(comm);
        await writeClass(classId, store);
        send(req, res, 201, comm);
        return;
      }
    }

    if (
      parts[0] === 'classes' &&
      parts[2] === 'communications' &&
      parts[4] === 'seen' &&
      req.method === 'POST'
    ) {
      const classId = decodeURIComponent(parts[1]);
      const commId = decodeURIComponent(parts[3]);
      const { deviceId, displayName } = await readBody(req);
      const store = await readClass(classId);
      const comm = store.communications.find((c) => c.id === commId);
      if (comm && deviceId) {
        comm.readBy = comm.readBy || [];
        const idx = comm.readBy.findIndex((r) => deviceIdsMatch(r.deviceId, deviceId));
        const entry = {
          deviceId,
          displayName: displayName || 'Élève',
          seenAt: Date.now(),
        };
        if (idx >= 0) comm.readBy[idx] = entry;
        else comm.readBy.push(entry);
        await writeClass(classId, store);
      }
      send(req, res, 200, { ok: true });
      return;
    }

    send(req, res, 404, { error: 'Not found' });
  } catch (err) {
    // Le détail reste dans les journaux : jamais de texte technique à l'écran.
    console.error(err);
    if (err instanceof SyntaxError) send(req, res, 400, { error: 'Demande illisible.' });
    else send(req, res, 503, { error: 'La messagerie est momentanément indisponible.' });
  }
});

server.listen(PORT, () => {
  console.log(`Jokko sync → http://localhost:${PORT} (stockage: ${storageMode})`);
});

/**
 * Les classes d'un enseignant Google vivent dans la base SeNote ; la messagerie en garde un double.
 * Chaque action réussit même si la messagerie est en panne.
 */
import * as db from './senote';
import * as sync from './classSync';
import { UserError } from './errors';

const fromDb = (c) => ({
  id: c.sync_id, uuid: c.id, name: c.name, level: c.level, series: c.series, joinCode: c.join_code, members: c.members,
});

/** { classes, archived, messaging } — `messaging` : false si le serveur de messages ne répond pas. */
export const loadClasses = async (teacherId) => {
  const [mine, gone, messages] = await Promise.all([
    db.teacherClasses(),
    db.archivedClasses(),
    sync.fetchSyncClasses(teacherId).catch(() => null),
  ]);
  let classes = mine.map(fromDb);
  const archived = gone.map((c) => ({ id: c.sync_id, name: c.name }));
  if (messages) {
    // Classes connues de la seule messagerie (créées avant) : reprises dans SeNote, rien n'est perdu.
    const known = new Set([...classes, ...archived].map((c) => c.id));
    const orphans = messages.classes.filter((c) => !known.has(c.id));
    if (orphans.length) {
      for (const c of orphans) await db.saveClass({ syncId: c.id, name: c.name }).catch(() => {});
      classes = (await db.teacherClasses()).map(fromDb);
    }
  }
  classes.sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  return { classes, archived, messaging: Boolean(messages) };
};

export const createClass = async ({ code, name, level, series }, existing) => {
  if (!code) throw new UserError('Donne un code à la classe (lettres et chiffres).', 'code');
  if (existing.some((c) => c.id === code)) throw new UserError('Tu as déjà une classe avec ce code (regarde aussi les classes archivées).', 'code');
  try {
    await sync.createSyncClass(code, name);
  } catch (e) {
    // Messagerie en panne : la classe est quand même créée. Code pris par un collègue : on le dit.
    if (e.status === 409) throw e;
  }
  return db.saveClass({ syncId: code, name, level, series });
};

export const editClass = async (klass, { name, level, series }) => {
  await db.saveClass({ syncId: klass.id, name, level, series });
  await sync.renameSyncClass(klass.id, name).catch(() => {});
};

export const setArchived = async (classId, archive) => {
  await (archive ? db.archiveClass(classId) : db.restoreClass(classId));
  await sync.archiveSyncClass(classId, archive).catch(() => {});
};

/** La classe côté messagerie, créée au besoin (créée pendant une panne, par exemple). */
export const messagingRoom = async (klass) => {
  try {
    return await sync.fetchClassDetails(klass.id);
  } catch (e) {
    if (e.status !== 403) throw e;
    await sync.createSyncClass(klass.id, klass.name);
    return sync.fetchClassDetails(klass.id);
  }
};

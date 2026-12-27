/**
 * Les classes d'un enseignant Google vivent dans la base SeNote ; la messagerie en garde un double.
 * Chaque action réussit même si la messagerie est en panne.
 */
import * as db from './senote';
import * as sync from './classSync';

const fromDb = (c) => ({
  id: c.sync_id, uuid: c.id, name: c.name, level: c.level, series: c.series, members: c.members, requests: c.requests || [],
  // Classe récente : un seul code, montré avec ses tirets. Ancienne : son code élève d'origine.
  joinCode: c.join_code === c.sync_id.replace(/-/g, '') ? c.sync_id : c.join_code,
});

/** { classes, archived, messaging } — `messaging` : false si le serveur de messages ne répond pas. */
export const loadClasses = async (teacherId) => {
  const [mine, gone, details, messages] = await Promise.all([
    db.teacherClasses(),
    db.archivedClasses(),
    db.classDetails().catch(() => []),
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
  const about = new Map(details.map((d) => [d.sync_id, d]));
  classes = classes.map((c) => ({ ...c, school: about.get(c.id)?.school }));
  classes.sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  return { classes, archived, messaging: Boolean(messages) };
};

/** La base crée la classe et son code en une fois (messagerie comprise). */
export const createClass = (data) => sync.newClass(data);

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

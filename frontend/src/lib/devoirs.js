/** Devoirs : calculs purs (année scolaire, état, note). */
const HOUR = 3600_000;
const DAY = 24 * HOUR;

/** Année scolaire sénégalaise (octobre à juillet), comptée à partir du 1er septembre. Dakar est à UTC+0. */
export const schoolYear = (at) => {
  const d = new Date(at);
  return d.getUTCMonth() >= 8 ? d.getUTCFullYear() : d.getUTCFullYear() - 1;
};
export const schoolYearLabel = (year) => `${year}-${year + 1}`;

export const duration = (ms) => {
  const min = Math.max(1, Math.ceil(Math.abs(ms) / 60_000));
  const d = Math.floor(min / 1440);
  const h = Math.floor((min % 1440) / 60);
  if (d) return h ? `${d} j ${h} h` : `${d} j`;
  if (h) return min % 60 ? `${h} h ${min % 60} min` : `${h} h`;
  return `${min} min`;
};

/** `tone` : gray, orange, red, green. */
export const devoirState = (devoir, now) => {
  if (devoir.removed) return { tone: 'gray', label: 'Supprimé' };
  if (devoir.archived) return { tone: 'gray', label: 'Classe archivée' };
  const left = Date.parse(devoir.due_at) - now;
  if (left <= 0) return { tone: 'gray', label: 'Date passée' };
  return { tone: left <= DAY ? 'red' : left <= 3 * DAY ? 'orange' : 'green', label: `Reste ${duration(left)}` };
};

export const copyState = (copy) => {
  if (!copy.file_path) return { tone: 'gray', label: 'Pas remis' };
  if (copy.returned_at) return { tone: 'green', label: 'Renvoyée' };
  if (copy.graded_at) return { tone: 'orange', label: 'Notée, à renvoyer' };
  return copy.late ? { tone: 'red', label: 'Remise en retard' } : { tone: 'orange', label: 'À corriger' };
};

export const toCorrect = (devoir) => (devoir.removed || devoir.archived ? 0 : Math.max(0, devoir.submitted - devoir.graded));

export const formatDate = (at) =>
  new Date(at).toLocaleString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/** « 15,5 » → 15.5 ; null si vide ; NaN si ce n'est pas une note entre 0 et `max`. */
export const parseMark = (text, max) => {
  const raw = String(text ?? '').trim().replace(',', '.');
  if (!raw) return null;
  const value = /^\d+(\.\d{1,2})?$/.test(raw) ? Number(raw) : NaN;
  return value >= 0 && value <= max ? value : NaN;
};
export const formatMark = (mark, max) => `${String(mark).replace('.', ',')} / ${max}`;

const pad = (n) => String(n).padStart(2, '0');
/** Valeur d'un champ `datetime-local`, à l'heure de l'appareil. */
export const localInput = (date) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;

export const LEVELS = [
  ['ci', 'CI'], ['cp', 'CP'], ['ce1', 'CE1'], ['ce2', 'CE2'], ['cm1', 'CM1'], ['cm2', 'CM2'],
  ['6e', '6e'], ['5e', '5e'], ['4e', '4e'], ['3e', '3e'], ['2nde', '2nde'], ['1re', '1re'], ['tle', 'Terminale'],
  ['l1', 'Licence 1'], ['l2', 'Licence 2'], ['l3', 'Licence 3'], ['m1', 'Master 1'], ['m2', 'Master 2'], ['doctorat', 'Doctorat'],
];
export const SERIES = ['L', 'S1', 'S2', 'S3'];
export const LYCEE = ['2nde', '1re', 'tle'];
export const levelLabel = (level, series) => [LEVELS.find(([id]) => id === level)?.[1], series].filter(Boolean).join(' ') || 'Niveau libre';

/** « Mathématiques 6ème A » → « MATHEMATIQUES-6EME-A » (code court d'une classe). */
export const codeFrom = (name) =>
  name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '');

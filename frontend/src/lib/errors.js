/** Ce que l'on montre à un enseignant : toujours une phrase, jamais le texte technique. */
const CODES = {
  not_a_teacher: 'Ton compte enseignant n’est pas validé.',
  class_not_found: 'Classe introuvable.',
  class_archived: 'Cette classe est archivée : restaure-la d’abord.',
  devoir_archived: 'Ce devoir est supprimé : restaure-le d’abord.',
  title_missing: 'Donne un titre.',
  due_in_past: 'La date limite doit être dans le futur.',
  copy_changed: 'L’élève a remis une nouvelle copie. Reviens à la liste, puis rouvre-la avant de la noter.',
  copy_not_found: 'Cette copie n’existe plus.',
  bad_students: 'Un élève choisi n’est plus dans la classe : recommence le choix.',
  // Application plus récente que la base.
  'Could not find the function': 'Cette nouveauté n’est pas encore activée sur le serveur. Rien n’a été envoyé.',
  request_not_found: 'Cette demande a déjà été traitée.',
  not_a_school_admin: 'Ton accès à l’administration de l’école n’est pas validé.',
  request_changed: 'Cette demande vient de changer. Relis-la avant de valider.',
  school_missing: 'Écris le nom de l’école.',
  group_missing: 'Écris le nom de la classe.',
  group_exists: 'Cette classe existe déjà.',
  group_not_found: 'Cette classe n’existe plus dans l’école.',
  lessons_overlap: 'Deux cours se chevauchent. Rien n’a été enregistré.',
  day_too_long: 'Une journée dure 14 heures au plus, du premier au dernier cours. Rien n’a été enregistré.',
  class_detached: 'L’école a détaché cette classe : elle seule peut la rattacher.',
  teacher_gone: 'Cet enseignant n’est plus validé par SeNote, ou n’a pas fait de demande.',
  school_not_found: 'Cette école n’existe plus.',
  reason_missing: 'Écris un motif.',
  serials_missing: 'Il manque des numéros de série : un par tablette.',
  tablet_replaced: 'Sa remplaçante est déjà créée ou activée : une seule des deux peut avoir le Premium.',
  bad_lesson: 'Un cours a une heure ou un jour impossible. Rien n’a été enregistré.',
  bad_dates: 'Ces dates ne sont pas possibles.',
  account_unknown: 'Aucun compte SeNote avec cette adresse. L’élève doit s’être connecté une fois.',
  tablet_unknown: 'Cette tablette n’est plus dans la liste.',
  bad_mark: 'La note dépasse le barème.',
  not_allowed: 'Tu n’as pas accès à ce devoir.',
  request_gone: 'Cette demande a été retirée.',
  invalid_name: 'Choisis un nom de 2 à 40 caractères, sans adresse e-mail.',
  rate_limited: 'Beaucoup de changements aujourd’hui : réessaie demain.',
  role_changed_elsewhere: 'Ton rôle a changé sur un autre appareil. Recharge la page.',
};

export const OFFLINE = 'Connexion impossible. Vérifie ton réseau, puis réessaie.';
export const GENERIC = 'Impossible pour le moment. Réessaie dans un instant.';

/** Erreur dont le message peut être montré tel quel. `code` sert aux décisions de l'app. */
export class UserError extends Error {
  constructor(message, code) {
    super(message);
    this.name = 'UserError';
    this.code = code;
  }
}

export const fromServer = (text, status) => {
  const code = Object.keys(CODES).find((c) => String(text || '').includes(c));
  if (code) return new UserError(CODES[code], code);
  if (status === 401) return new UserError('Ta session a expiré : reconnecte-toi.', 'session');
  return new UserError(GENERIC, 'server');
};

export const human = (err, fallback = GENERIC) => (err?.name === 'UserError' ? err.message : fallback);

/** `fetch` avec une limite de temps ; une panne de réseau devient une phrase. */
export const safeFetch = async (url, options = {}, timeout = 60_000) => {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), timeout);
  try {
    return await fetch(url, { ...options, signal: abort.signal });
  } catch {
    throw new UserError(OFFLINE, 'offline');
  } finally {
    clearTimeout(timer);
  }
};

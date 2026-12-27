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

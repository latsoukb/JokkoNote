/** SeNia pré-corrige : elle propose, l'enseignant décide (SeNote : fonction `correction-assist`). */
import { freshGoogleSession } from './senote';
import { askGemini, geminiFirst, loadKey } from './gemini';
import { buildText, parseSuggestion, SYSTEM } from './correctionPrompt';
import { copySheets, subjectSheets } from './sheets';
import { safeFetch, UserError } from './errors';

const URL_AI = 'https://yftgvqbqrflqcikmotcm.supabase.co/functions/v1/correction-assist';
const ANON_KEY = 'sb_publishable_dxf6-BIHZCtdYbtbBOeQsA_Rx3hNzqu';
/** Même message que SeNia dans SeNote. */
const REST = 'SeNia se repose, reviens demain ou connecte Gemini';

/** SeNia gratuite : fournisseurs en chaîne et quota du jour, côté serveur. */
const askServer = async (devoir, copy, { images, subject, subjectImages, bareme, missing }) => {
  const session = await freshGoogleSession();
  const res = await safeFetch(URL_AI, {
    method: 'POST',
    headers: { apikey: ANON_KEY, Authorization: `Bearer ${session?.access_token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ devoir: devoir.id, student: copy.student_id, images, subject, subjectImages, bareme, missing }),
  }, 150_000);
  const data = await res.json().catch(() => null);
  if (res.status === 401) throw new UserError('Ta session a expiré : reconnecte-toi.', 'session');
  if (res.status === 403) throw new UserError('SeNia ne peut pas lire cette copie avec ce compte.', 'denied');
  if (res.status === 429 && data?.error === 'quota') {
    throw new UserError(`Tu as utilisé tes ${data.limit} messages SeNia du jour. Reviens demain ou connecte Gemini.`, 'quota');
  }
  // Toute autre panne est présentée comme un repos : jamais d'erreur technique à l'écran.
  if (!res.ok || !data?.suggestion) throw new UserError(REST, 'rest');
  return { suggestion: data.suggestion, left: data.limit ? Math.max(0, data.limit - data.used) : null };
};

const askOwn = async (devoir, { images, subject, subjectImages, bareme, missing }) => {
  const text = buildText({ title: devoir.title, instructions: devoir.instructions, max: devoir.max_mark, subject, subjectImages, bareme });
  const suggestion = parseSuggestion(await askGemini({ system: SYSTEM, text, images, subjectImages }), devoir.max_mark, {
    source: [devoir.title, devoir.instructions, subject, bareme].join('\n'),
    images: subjectImages.length > 0,
    missing,
  });
  if (!suggestion) throw new UserError('Gemini n’a pas rendu de correction lisible. Réessaie.', 'gemini');
  return { suggestion, viaGemini: true };
};

/**
 * Serveur pas encore mis à jour : il ignore l'image du sujet et rend la note annoncée par l'IA. On ne garde alors
 * la note que si elle tient debout ; sinon elle est retirée et on dit pourquoi.
 */
export const checkOld = (s, max, { textRead, missing }) => {
  if (s.version >= 2) return s;
  const points = s.points || [];
  const sum = (k) => points.reduce((n, p) => n + p[k], 0);
  const reasons = [];
  if (!textRead) reasons.push('Le sujet est une image que SeNia n’a pas pu lire.');
  if (missing) reasons.push(missing);
  if (s.unreadable) reasons.push('Une partie de la copie n’a pas été lue.');
  if (!points.length) reasons.push('Aucun détail des points.');
  else if (Math.abs(sum('of') - max) > 0.01 || points.some((p) => p.got > p.of)) reasons.push('Les points des questions ne correspondent pas au barème.');
  else if (s.mark !== null && Math.abs(sum('got') - s.mark) > 0.01) reasons.push('La note ne correspond pas aux points.');
  // Sujet jamais lu : ses « erreurs » seraient inventées.
  return textRead
    ? { ...s, questions: [], reasons, mark: reasons.length ? null : s.mark }
    : { ...s, questions: [], errors: [], points: [], comment: '', reasons, mark: null };
};

/**
 * { suggestion, viaGemini?, left?, pagesRead, pagesTotal } — la copie ORIGINALE, jamais le nom du compte.
 * Le sujet est toujours lu avec la copie : s'il ne s'ouvre pas, SeNia ne corrige pas à l'aveugle.
 * Mêmes règles que SeNia dans SeNote : le service gratuit d'abord ; la clé Gemini en secours, ou toujours si
 * « Passer à Gemini » est allumé.
 */
export const askSenia = async (devoir, copy, bareme) => {
  const [work, sujet] = await Promise.all([
    copySheets(copy.file_path),
    subjectSheets(devoir.file_path).catch(() => {
      throw new UserError('Le sujet du devoir ne s’ouvre pas : SeNia ne corrige pas sans l’avoir lu. Réessaie.', 'subject');
    }),
  ]);
  const missing = [
    work.read < work.total && `Seules ${work.read} pages de la copie sur ${work.total} ont été lues.`,
    sujet.read < sujet.total && `Seules ${sujet.read} pages du sujet sur ${sujet.total} ont été lues.`,
  ].filter(Boolean).join(' ');
  const input = { images: work.images, subject: sujet.text, subjectImages: sujet.images, bareme, missing };
  const read = { pagesRead: work.read, pagesTotal: work.total };
  if (geminiFirst()) return { ...(await askOwn(devoir, input)), ...read };
  try {
    const reply = await askServer(devoir, copy, input);
    const textRead = !devoir.file_path || sujet.text.length > 40;
    return { ...reply, suggestion: checkOld(reply.suggestion, devoir.max_mark, { textRead, missing }), ...read };
  } catch (e) {
    if (!loadKey() || !['quota', 'rest'].includes(e.code)) throw e;
    // Clé refusée ou épuisée : le message de SeNia reste, sans détail technique.
    return { ...(await askOwn(devoir, input).catch(() => { throw e; })), ...read };
  }
};

/** SeNia pré-corrige : elle propose, l'enseignant décide (SeNote : fonction `correction-assist`). */
import { downloadFile, freshGoogleSession } from './senote';
import { askGemini, geminiFirst, loadKey } from './gemini';
import { buildText, parseSuggestion, SYSTEM } from './correctionPrompt';
import { openPdf, renderPage } from './pdfDoc';
import { safeFetch, UserError } from './errors';

const URL_AI = 'https://yftgvqbqrflqcikmotcm.supabase.co/functions/v1/correction-assist';
const ANON_KEY = 'sb_publishable_dxf6-BIHZCtdYbtbBOeQsA_Rx3hNzqu';
export const MAX_PAGES = 4;
/** Même message que SeNia dans SeNote. */
const REST = 'SeNia se repose, reviens demain ou connecte Gemini';

const images = async (path) => {
  const doc = await openPdf(await downloadFile(path));
  const out = [];
  for (let n = 1; n <= Math.min(doc.numPages, MAX_PAGES); n += 1) {
    const { canvas } = await renderPage(doc, n, 1000);
    out.push(canvas.toDataURL('image/jpeg', 0.7));
  }
  const total = doc.numPages;
  await doc.destroy();
  return { out, total };
};

/** Le texte du sujet ; vide si c'est une photo ou un scan. */
const subjectText = async (path) => {
  if (!path) return '';
  const doc = await openPdf(await downloadFile(path));
  let text = '';
  for (let n = 1; n <= doc.numPages && text.length < 8000; n += 1) {
    const content = await (await doc.getPage(n)).getTextContent();
    text += `${content.items.map((i) => i.str).join(' ')}\n`;
  }
  await doc.destroy();
  return text.trim().slice(0, 8000);
};

/** SeNia gratuite : fournisseurs en chaîne et quota du jour, côté serveur. */
const askServer = async (devoir, copy, { out, subject, bareme }) => {
  const session = await freshGoogleSession();
  const res = await safeFetch(URL_AI, {
    method: 'POST',
    headers: { apikey: ANON_KEY, Authorization: `Bearer ${session?.access_token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ devoir: devoir.id, student: copy.student_id, images: out, subject, bareme }),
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

const askOwn = async (devoir, { out, subject, bareme }) => {
  const text = buildText({ title: devoir.title, instructions: devoir.instructions, max: devoir.max_mark, subject, bareme });
  const suggestion = parseSuggestion(await askGemini({ system: SYSTEM, text, images: out }), devoir.max_mark);
  if (!suggestion) throw new UserError('Gemini n’a pas rendu de correction lisible. Réessaie.', 'gemini');
  return { suggestion, viaGemini: true };
};

/**
 * { suggestion, viaGemini?, left?, pagesRead, pagesTotal, subjectRead } — la copie ORIGINALE, jamais le nom du compte.
 * Mêmes règles que SeNia dans SeNote : le service gratuit d'abord ; la clé Gemini en secours, ou toujours si
 * « Passer à Gemini » est allumé.
 */
export const askSenia = async (devoir, copy, bareme) => {
  const [{ out, total }, subject] = await Promise.all([images(copy.file_path), subjectText(devoir.file_path).catch(() => '')]);
  const input = { out, subject, bareme };
  const read = { pagesRead: out.length, pagesTotal: total, subjectRead: !devoir.file_path || Boolean(subject) };
  if (geminiFirst()) return { ...(await askOwn(devoir, input)), ...read };
  try {
    return { ...(await askServer(devoir, copy, input)), ...read };
  } catch (e) {
    if (!loadKey() || !['quota', 'rest'].includes(e.code)) throw e;
    // Clé refusée ou épuisée : le message de SeNia reste, sans détail technique.
    return { ...(await askOwn(devoir, input).catch(() => { throw e; })), ...read };
  }
};

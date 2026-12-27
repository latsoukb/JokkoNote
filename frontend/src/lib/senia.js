/** SeNia pré-corrige : elle propose, l'enseignant décide (SeNote : fonction `correction-assist`). */
import { downloadFile, freshGoogleSession } from './senote';
import { openPdf, renderPage } from './pdfDoc';
import { safeFetch, UserError } from './errors';

const URL_AI = 'https://yftgvqbqrflqcikmotcm.supabase.co/functions/v1/correction-assist';
const ANON_KEY = 'sb_publishable_dxf6-BIHZCtdYbtbBOeQsA_Rx3hNzqu';
export const MAX_PAGES = 4;
const DOWN = 'SeNia n’est pas disponible pour le moment. Corrige comme d’habitude, ou réessaie plus tard.';

const ERRORS = {
  429: 'Tu as atteint le nombre d’aides SeNia du jour. Il repart demain.',
  403: 'SeNia ne peut pas lire cette copie avec ce compte.',
  503: 'SeNia est très demandée. Réessaie dans une minute.',
};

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

/** { suggestion, pagesRead, pagesTotal, subjectRead } — la copie ORIGINALE, jamais le nom de l'élève. */
export const askSenia = async (devoir, copy, bareme) => {
  const [{ out, total }, subject] = await Promise.all([images(copy.file_path), subjectText(devoir.file_path).catch(() => '')]);
  const session = await freshGoogleSession();
  let res;
  try {
    res = await safeFetch(URL_AI, {
      method: 'POST',
      headers: { apikey: ANON_KEY, Authorization: `Bearer ${session?.access_token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ devoir: devoir.id, student: copy.student_id, images: out, subject, bareme }),
    }, 150_000);
  } catch {
    throw new UserError(DOWN, 'down');
  }
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.suggestion) throw new UserError(ERRORS[res.status] || DOWN, 'down');
  return { suggestion: data.suggestion, pagesRead: out.length, pagesTotal: total, subjectRead: !devoir.file_path || Boolean(subject) };
};

/** Une copie et ses traits rouges : pages lues, PDF corrigé fabriqué, note envoyée. */
import * as db from './senote';
import { canvasesToPdf, openPdf, renderPage } from './pdfDoc';
import { drawStroke } from './ink';
import { saveDraft } from './drafts';

/** Assez fin pour lire et pour renvoyer, sans saturer la mémoire d'une tablette. */
export const PAGE_WIDTH = 1240;

export const loadPages = async (path) => {
  const doc = await openPdf(await db.downloadFile(path));
  const pages = [];
  for (let n = 1; n <= doc.numPages; n += 1) pages.push(await renderPage(doc, n, PAGE_WIDTH));
  await doc.destroy();
  return pages;
};

export const flatten = (pages, strokes) => canvasesToPdf(pages.map(({ canvas, size }, i) => {
  if (!strokes[i]?.length) return { canvas, size };
  const out = document.createElement('canvas');
  out.width = canvas.width;
  out.height = canvas.height;
  const g = out.getContext('2d');
  g.drawImage(canvas, 0, 0);
  strokes[i].forEach((s) => drawStroke(g, s, out.width));
  return { canvas: out, size };
}));

/** Enregistre la note ; la copie corrigée n'est refaite que si les traits ont changé. */
export const sendCorrection = async (devoirId, copy, draft, { mark, comment }, pages = null) => {
  const corrected = draft.dirty ? flatten(pages || await loadPages(draft.base), draft.pages) : null;
  const path = await db.gradeCopy(devoirId, copy.student_id, { version: copy.file_path, mark, comment, corrected });
  // Enregistrées : la base fait foi. Une saisie différente, pas encore enregistrée, reste dans le brouillon.
  const next = { ...draft, sent: path || draft.sent, dirty: false };
  const typed = String(next.mark ?? '').trim().replace(',', '.');
  if (next.mark !== undefined && (typed ? Number(typed) : null) === mark) delete next.mark;
  if (next.comment === comment) delete next.comment;
  saveDraft(devoirId, copy.student_id, next);
  return next;
};

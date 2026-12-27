/** Pages d'un PDF réunies en images pour SeNia : assez grandes pour être lues, assez peu pour les services gratuits. */
import { downloadFile } from './senote';
import { openPdf, renderPage } from './pdfDoc';

const sheet = (canvases, columns) => {
  const w = Math.max(...canvases.map((c) => c.width));
  const h = Math.max(...canvases.map((c) => c.height));
  const out = document.createElement('canvas');
  out.width = w * Math.min(columns, canvases.length);
  out.height = h * Math.ceil(canvases.length / columns);
  const g = out.getContext('2d');
  g.fillStyle = '#fff';
  g.fillRect(0, 0, out.width, out.height);
  canvases.forEach((c, i) => g.drawImage(c, (i % columns) * w, Math.floor(i / columns) * h));
  return out;
};

/** Cinq images doivent tenir ensemble dans une demande (4 Mo chez le plus strict). */
const MAX_CHARS = 700_000;
const encode = (canvas) => {
  for (const quality of [0.7, 0.55, 0.4]) {
    const url = canvas.toDataURL('image/jpeg', quality);
    if (url.length <= MAX_CHARS) return url;
  }
  const small = document.createElement('canvas');
  small.width = Math.round(canvas.width * 0.7);
  small.height = Math.round(canvas.height * 0.7);
  small.getContext('2d').drawImage(canvas, 0, 0, small.width, small.height);
  return small.toDataURL('image/jpeg', 0.5);
};

const pagesOf = async (doc, max, width) => {
  const out = [];
  for (let n = 1; n <= Math.min(doc.numPages, max); n += 1) out.push((await renderPage(doc, n, width)).canvas);
  return out;
};

export const COPY_PAGES = 8;
export const SUBJECT_PAGES = 4;

/** La copie : quatre images au plus ; au-delà de quatre pages, deux pages l'une sous l'autre. */
export const copySheets = async (path) => {
  const doc = await openPdf(await downloadFile(path));
  const pages = await pagesOf(doc, COPY_PAGES, 1000);
  const total = doc.numPages;
  await doc.destroy();
  const per = pages.length > 4 ? 2 : 1;
  const images = [];
  for (let i = 0; i < pages.length; i += per) {
    images.push(encode(per === 1 ? pages[i] : sheet(pages.slice(i, i + per), 1)));
  }
  return { images, read: pages.length, total };
};

/** Le sujet : son texte s'il en a, et toujours son image (scan, photo, figures, tableaux). */
export const subjectSheets = async (path) => {
  if (!path) return { text: '', images: [], read: 0, total: 0 };
  const doc = await openPdf(await downloadFile(path));
  let text = '';
  for (let n = 1; n <= doc.numPages && text.length < 8000; n += 1) {
    const content = await (await doc.getPage(n)).getTextContent();
    text += `${content.items.map((i) => i.str).join(' ')}\n`;
  }
  const pages = await pagesOf(doc, SUBJECT_PAGES, 1000);
  const total = doc.numPages;
  await doc.destroy();
  return { text: text.trim().slice(0, 8000), images: [encode(pages.length > 1 ? sheet(pages, 2) : pages[0])], read: pages.length, total };
};

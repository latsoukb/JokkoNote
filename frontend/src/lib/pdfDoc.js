/** PDF : lire les pages (pdf.js), et fabriquer ceux qu'on envoie (jsPDF). */
import { jsPDF } from 'jspdf';
import { getDocument } from './pdfjs';
import { UserError } from './errors';

const UNREADABLE = 'Ce document ne peut pas être lu. Vérifie que c’est bien un PDF ou une image.';

export const openPdf = async (blob) => {
  try {
    return await getDocument({ data: new Uint8Array(await blob.arrayBuffer()) }).promise;
  } catch {
    throw new UserError(UNREADABLE, 'unreadable');
  }
};

/** Une page dans un canvas, à la largeur demandée (en pixels). `size` : la page en points. */
export const renderPage = async (doc, number, width) => {
  const page = await doc.getPage(number);
  const size = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({ scale: width / size.width });
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(viewport.width);
  canvas.height = Math.round(viewport.height);
  await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
  return { canvas, size: { width: size.width, height: size.height } };
};

const orientation = (w, h) => (w > h ? 'landscape' : 'portrait');

/** `pages` : [{ canvas, size }] → un PDF d'images, aux mêmes formats de page. */
export const canvasesToPdf = (pages) => {
  let doc;
  pages.forEach(({ canvas, size }) => {
    const format = [size.width, size.height];
    if (!doc) doc = new jsPDF({ unit: 'pt', format, orientation: orientation(...format), compress: true });
    else doc.addPage(format, orientation(...format));
    doc.addImage(canvas.toDataURL('image/jpeg', 0.82), 'JPEG', 0, 0, size.width, size.height);
  });
  return doc.output('blob');
};

/** Document joint à un devoir : un PDF tel quel, une photo mise sur une page. */
export const toPdfFile = async (file) => {
  if (file.type === 'application/pdf') return file;
  if (!/^image\/(jpeg|png)$/.test(file.type)) throw new UserError('Choisis un PDF, ou une image JPEG ou PNG.', 'bad_file');
  let image;
  try {
    image = await createImageBitmap(file);
  } catch {
    throw new UserError(UNREADABLE, 'unreadable');
  }
  const scale = Math.min(1, 1600 / image.width);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  const g = canvas.getContext('2d');
  g.fillStyle = '#fff';
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvasesToPdf([{ canvas, size: { width: 595, height: (595 * canvas.height) / canvas.width } }]);
};

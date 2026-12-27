import { loadDraft, saveDraft } from './drafts';
import { sendCorrection } from './correction';

jest.mock('./senote', () => ({ gradeCopy: async () => null }));
jest.mock('./pdfDoc', () => ({}));

const copy = { student_id: 's', file_path: 'copies/1.pdf', corrected_path: null };

beforeEach(() => localStorage.clear());

test('brouillon repris tant que la copie et la correction envoyée sont les mêmes', () => {
  const draft = { ...loadDraft('d', copy), pages: { 1: [{ points: [[0, 0]] }] }, dirty: true };
  saveDraft('d', 's', draft);
  expect(loadDraft('d', copy)).toEqual(draft);
  // Nouvelle copie de l'élève, ou correction venue d'un autre appareil : on repart proprement.
  expect(loadDraft('d', { ...copy, file_path: 'copies/2.pdf' }).pages).toEqual({});
  expect(loadDraft('d', { ...copy, corrected_path: 'corriges/x.pdf' })).toMatchObject({ base: 'corriges/x.pdf', pages: {} });
});

test('note et appréciation tapées : gardées jusqu’à l’enregistrement, puis rendues à la base', async () => {
  const typed = { ...loadDraft('d', copy), mark: '15,5', comment: 'Bien.' };
  saveDraft('d', 's', typed);
  expect(loadDraft('d', copy)).toMatchObject({ mark: '15,5', comment: 'Bien.' });
  // « Renvoyer les copies notées » avec l'ancienne note : la nouvelle saisie n'est pas perdue.
  expect(await sendCorrection('d', copy, typed, { mark: 11, comment: 'Bien.' })).toMatchObject({ mark: '15,5' });
  const saved = await sendCorrection('d', copy, typed, { mark: 15.5, comment: 'Bien.' });
  expect(saved.mark).toBeUndefined();
  expect(loadDraft('d', copy).comment).toBeUndefined();
});

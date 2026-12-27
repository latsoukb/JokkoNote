import { loadDraft, saveDraft } from './drafts';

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

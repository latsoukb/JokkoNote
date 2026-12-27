import { askSenia, checkOld } from './senia';
import { saveKey, setGeminiFirst } from './gemini';

jest.mock('./senote', () => ({
  downloadFile: async () => new Uint8Array(),
  freshGoogleSession: async () => ({ access_token: 'j' }),
  googleSession: () => ({ user_id: 'prof' }),
}));
let sujet;
jest.mock('./sheets', () => ({
  copySheets: async () => ({ images: ['data:image/jpeg;base64,COPIE'], read: 1, total: 1 }),
  subjectSheets: async () => { if (!mockSujet()) throw new Error('x'); return mockSujet(); },
}));
const mockSujet = () => sujet;

const devoir = { id: 'd', title: 'Thalès', max_mark: 20 };
const copy = { student_id: 'secret-eleve', file_path: 'c.pdf' };
const res = (status, body) => ({ ok: status < 300, status, json: async () => body });
const Q = { question: 'Q1', enonce: 'Calcule BC', etat: 'lu', reponse: 'BC = 5', points: 20, erreur: 'BC vaut 4' };
const gemini = (obtenu, over = {}) => res(200, { candidates: [{ content: { parts: [{ text: JSON.stringify({ mark: 19, questions: [{ ...Q, obtenu, ...over }], comment: 'Bien' }) }] } }] });
let calls;
const serve = (senia, google) => {
  calls = [];
  global.fetch = async (url, init) => {
    calls.push({ google: url.includes('googleapis'), init });
    return url.includes('googleapis') ? google : senia;
  };
};
beforeEach(() => {
  localStorage.clear();
  sujet = { text: 'Calcule BC (20 points), triangle rectangle en A, AB = 3 et AC = 4.', images: ['data:image/jpeg;base64,SUJET'], read: 1, total: 1 };
});

test('service gratuit d’abord, avec ce qu’il reste aujourd’hui', async () => {
  saveKey('AIzaxxxxxxxxxxxxxxxxxxxxxxxx');
  serve(res(200, { suggestion: { version: 2, mark: 12 }, used: 3, limit: 20 }));
  expect(await askSenia(devoir, copy, '')).toMatchObject({ suggestion: { mark: 12 }, left: 17 });
  expect(calls.map((c) => c.google)).toEqual([false]);
});

test('sans clé : quota et repos sont dits, rien d’autre n’est appelé', async () => {
  serve(res(429, { error: 'quota', limit: 20 }));
  await expect(askSenia(devoir, copy, '')).rejects.toMatchObject({ code: 'quota' });
  for (const status of [429, 500, 503]) {
    serve(res(status, { error: 'x' }));
    await expect(askSenia(devoir, copy, '')).rejects.toThrow('SeNia se repose, reviens demain ou connecte Gemini');
    expect(calls).toHaveLength(1);
  }
});

test('avec clé : Gemini prend le relais, note tirée des points, sans l’élève ; jamais après un refus de droit', async () => {
  saveKey('AIzaxxxxxxxxxxxxxxxxxxxxxxxx');
  serve(res(503, {}), gemini(12));
  expect(await askSenia(devoir, copy, '')).toMatchObject({ viaGemini: true, suggestion: { mark: 12 } });
  expect(calls[1].init.body).not.toContain('secret-eleve');
  serve(res(403, {}), gemini(10));
  await expect(askSenia(devoir, copy, '')).rejects.toMatchObject({ code: 'denied' });
  expect(calls).toHaveLength(1);
  serve(res(503, {}), res(429, {}));
  await expect(askSenia(devoir, copy, '')).rejects.toThrow('SeNia se repose');
});

test('« Passer à Gemini » : la clé répond, sans consommer SeNia ; son erreur est dite', async () => {
  saveKey('AIzaxxxxxxxxxxxxxxxxxxxxxxxx');
  setGeminiFirst(true);
  serve(res(200, {}), gemini(11));
  expect((await askSenia(devoir, copy, '')).suggestion.mark).toBe(11);
  expect(calls.map((c) => c.google)).toEqual([true]);
  serve(res(200, {}), res(400, {}));
  await expect(askSenia(devoir, copy, '')).rejects.toThrow('refuse cette clé');
});

test('sujet en image : envoyé avec la copie, au serveur comme à Gemini', async () => {
  sujet.text = '';
  serve(res(200, { suggestion: { version: 2, mark: null } }));
  await askSenia(devoir, copy, '');
  expect(JSON.parse(calls[0].init.body)).toMatchObject({ images: ['data:image/jpeg;base64,COPIE'], subjectImages: ['data:image/jpeg;base64,SUJET'] });
  saveKey('AIzaxxxxxxxxxxxxxxxxxxxxxxxx');
  setGeminiFirst(true);
  serve(null, gemini(11));
  expect((await askSenia(devoir, copy, '')).suggestion.mark).toBe(11);
  const { parts } = JSON.parse(calls[0].init.body).contents[0];
  expect(parts.filter((p) => p.inlineData).map((p) => p.inlineData.data)).toEqual(['SUJET', 'COPIE']);
});

test('sujet illisible : rien n’est envoyé', async () => {
  sujet = null;
  serve(res(200, {}));
  await expect(askSenia({ ...devoir, file_path: 's.pdf' }, copy, '')).rejects.toThrow('sans l’avoir lu');
  expect(calls).toHaveLength(0);
});

test('serveur pas encore mis à jour : note gardée seulement si elle tient debout', () => {
  const old = (over) => ({ errors: [{ where: 'Q1', issue: 'x', advice: '' }], points: [{ question: 'Q1', got: 12, of: 20 }], mark: 12, comment: 'Bien', unreadable: '', ...over });
  const check = (over, ctx) => checkOld(old(over), 20, { textRead: true, missing: '', ...ctx });
  expect(check({})).toMatchObject({ mark: 12, reasons: [] });
  expect(check({ mark: 15 }).mark).toBeNull();
  expect(check({ points: [] }).mark).toBeNull();
  expect(check({ points: [{ question: 'Q1', got: 12, of: 14 }] }).mark).toBeNull();
  expect(check({}, { textRead: false })).toMatchObject({ mark: null, errors: [], points: [], comment: '' });
});

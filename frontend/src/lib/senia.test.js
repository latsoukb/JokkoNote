import { askSenia } from './senia';
import { saveKey, setGeminiFirst } from './gemini';

jest.mock('./senote', () => ({
  downloadFile: async () => new Uint8Array(),
  freshGoogleSession: async () => ({ access_token: 'j' }),
  googleSession: () => ({ user_id: 'prof' }),
}));
jest.mock('./pdfDoc', () => ({
  openPdf: async () => ({ numPages: 1, destroy: async () => {}, getPage: async () => ({ getTextContent: async () => ({ items: [] }) }) }),
  renderPage: async () => ({ canvas: { toDataURL: () => 'data:image/jpeg;base64,AAAA' } }),
}));

const devoir = { id: 'd', title: 'Thalès', max_mark: 20 };
const copy = { student_id: 'secret-eleve', file_path: 'c.pdf' };
const res = (status, body) => ({ ok: status < 300, status, json: async () => body });
const gemini = (mark) => res(200, { candidates: [{ content: { parts: [{ text: JSON.stringify({ mark, comment: 'Bien' }) }] } }] });
let calls;
const serve = (senia, google) => {
  calls = [];
  global.fetch = async (url, init) => {
    calls.push({ google: url.includes('googleapis'), init });
    return url.includes('googleapis') ? google : senia;
  };
};
beforeEach(() => localStorage.clear());

test('service gratuit d’abord, avec ce qu’il reste aujourd’hui', async () => {
  saveKey('AIzaxxxxxxxxxxxxxxxxxxxxxxxx');
  serve(res(200, { suggestion: { mark: 12 }, used: 3, limit: 20 }));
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

test('avec clé : Gemini prend le relais, note bornée, sans l’élève ; jamais après un refus de droit', async () => {
  saveKey('AIzaxxxxxxxxxxxxxxxxxxxxxxxx');
  serve(res(503, {}), gemini(35));
  expect(await askSenia(devoir, copy, '')).toMatchObject({ viaGemini: true, suggestion: { mark: 20 } });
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

import { freshGoogleSession, googleSession, SESSION_LOST, teacherClasses } from './senote';

const KEY = 'jokko-google-session';
const put = (expires_at) => sessionStorage.setItem(KEY, JSON.stringify({ access_token: 'vieux', refresh_token: 'r', expires_at, user_id: 'u' }));
const answer = (status, body) => ({ ok: status < 400, status, json: async () => body });
const FRESH = { access_token: 'neuf', refresh_token: 'r2', expires_in: 3600, user: { id: 'u' } };
let lost;
const onLost = (e) => lost.push(e.detail);

beforeEach(() => {
  lost = [];
  sessionStorage.clear();
  window.addEventListener(SESSION_LOST, onLost);
});
afterEach(() => window.removeEventListener(SESSION_LOST, onLost));

test('renouvellement refusé : session fermée et dite', async () => {
  put(0);
  global.fetch = jest.fn(async () => answer(400, { msg: 'Invalid Refresh Token' }));
  await expect(teacherClasses()).rejects.toMatchObject({ code: 'session' });
  expect(googleSession()).toBeNull();
  expect(lost).toEqual([expect.stringContaining('reconnecte-toi')]);
});

test.each([['panne', async () => answer(503, {})], ['trop de demandes', async () => answer(429, {})], ['coupure', async () => { throw new TypeError('x'); }]])(
  '%s : personne n’est déconnecté', async (_, reply) => {
    put(0);
    global.fetch = jest.fn(reply);
    await expect(freshGoogleSession()).rejects.toBeTruthy();
    expect(googleSession()).not.toBeNull();
    expect(lost).toEqual([]);
  });

test('jeton refusé avant l’heure : renouvelé une fois, puis la demande repart', async () => {
  put(Date.now() + 36e5);
  global.fetch = jest.fn(async (url, { headers }) => {
    if (url.includes('/token')) return answer(200, FRESH);
    return headers.Authorization === 'Bearer neuf' ? answer(200, ['classe']) : answer(401, {});
  });
  expect(await Promise.all([teacherClasses(), teacherClasses()])).toEqual([['classe'], ['classe']]);
  expect(global.fetch.mock.calls.filter(([u]) => u.includes('/token'))).toHaveLength(1);
  expect(lost).toEqual([]);
});

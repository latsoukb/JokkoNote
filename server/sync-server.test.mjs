// Accès JokkoNote : le vrai serveur, stockage en fichiers temporaires, faux Supabase. Lancer : npm test
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const token = (name) => `h.${name}.s`;
const ACCOUNTS = {
  [token('prof')]: { user_id: 'u-prof', role: 'teacher', teacher: 'approved' },
  [token('collegue')]: { user_id: 'u-col', role: 'teacher', teacher: 'approved' },
  [token('attente')]: { user_id: 'u-att', role: 'teacher', teacher: 'pending' },
  [token('eleve')]: { user_id: 'u-eleve', role: 'student', teacher: 'none' },
  [token('autre')]: { user_id: 'u-autre', role: 'other', teacher: 'none' },
  [token('neuf')]: { user_id: 'u-neuf', role: null, teacher: 'none' },
};

let fake;
let server;
let base;
let dir;

before(async () => {
  fake = http.createServer((req, res) => {
    const me = ACCOUNTS[(req.headers.authorization || '').slice(7)];
    res.statusCode = me ? 200 : 401;
    res.end(JSON.stringify(req.url === '/auth/v1/user' ? { id: me?.user_id, user_metadata: { full_name: 'Mme Sow' } } : me || {}));
  });
  await new Promise((r) => fake.listen(0, r));
  // Copie du serveur dans un dossier jetable : ses données n'y touchent pas le dépôt.
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jokko-'));
  fs.mkdirSync(path.join(dir, 'server'));
  for (const f of ['sync-server.mjs', 'store.mjs', 'teachers.mjs', 'senote.mjs']) fs.copyFileSync(path.join(here, f), path.join(dir, 'server', f));
  fs.mkdirSync(path.join(dir, 'data'));
  fs.writeFileSync(path.join(dir, 'data', 'ORPHELINE.json'), JSON.stringify({ classId: 'ORPHELINE', students: [], communications: [] }));
  const port = 8900 + (process.pid % 500);
  base = `http://localhost:${port}`;
  server = spawn(process.execPath, [path.join(dir, 'server', 'sync-server.mjs')], {
    env: { PATH: process.env.PATH, PORT: String(port), SENOTE_SUPABASE_URL: `http://localhost:${fake.address().port}`, SENOTE_SUPABASE_ANON_KEY: 'anon' },
  });
  await new Promise((resolve, reject) => {
    server.stdout.on('data', (d) => String(d).includes('Jokko sync') && resolve());
    server.on('exit', (code) => reject(new Error(`serveur arrêté (${code})`)));
  });
});

after(() => {
  server.kill();
  fake.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

const api = async (method, url, who, body) => {
  const res = await fetch(base + url, {
    method,
    headers: { 'Content-Type': 'application/json', ...(who ? { Authorization: `Bearer ${token(who)}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, data: await res.json() };
};

const teacherRoutes = (teacherId) => [
  ['GET', `/teachers/${teacherId}/classes`],
  ['POST', '/classes', { classId: 'X1', name: 'x' }],
  ['GET', '/classes/CLS-A'],
  ['PATCH', '/classes/CLS-A', { name: 'volée' }],
  ['DELETE', '/classes/CLS-A'],
  ['POST', '/classes/CLS-A/archive'],
  ['POST', '/classes/CLS-A/restore'],
  ['POST', '/classes/CLS-A/students', { deviceId: 'dev-AAAAAAAA', displayName: 'x' }],
  ['DELETE', '/classes/CLS-A/students/dev-AAAAAAAA'],
  ['GET', '/classes/CLS-A/communications'],
  ['POST', '/classes/CLS-A/communications', { title: 'x' }],
  ['DELETE', '/classes/CLS-A/communications/c1'],
];

test('enseignant validé : entre avec son compte Google et crée sa classe', async () => {
  const me = await api('POST', '/auth/google', 'prof');
  assert.deepEqual([me.status, me.data.teacher.id, me.data.teacher.displayName], [200, 'sb-u-prof', 'Mme Sow']);
  assert.equal((await api('POST', '/classes', 'prof', { classId: 'CLS-A', name: '3e A' })).status, 201);
  assert.equal((await api('GET', '/classes/CLS-A', 'prof')).status, 200);
});

test('élève, autre, sans rôle ou en attente : 403 partout, rien ne change', async () => {
  for (const who of ['eleve', 'autre', 'neuf', 'attente']) {
    assert.equal((await api('POST', '/auth/google', who)).status, 403, who);
    for (const [method, url, body] of teacherRoutes('sb-u-prof')) {
      assert.equal((await api(method, url, who, body)).status, 403, `${who} ${method} ${url}`);
    }
  }
  const cls = (await api('GET', '/classes/CLS-A', 'prof')).data;
  assert.deepEqual([cls.name, cls.teacherId, cls.students.length, cls.communications.length], ['3e A', 'sb-u-prof', 0, 0]);
});

test('sans jeton, jeton inventé ou inscription par mot de passe : refusé', async () => {
  for (const who of [null, 'inconnu']) {
    assert.equal((await api('POST', '/auth/google', who)).status, 401);
    assert.equal((await api('GET', '/classes/CLS-A', who)).status, 401);
  }
  assert.equal((await api('POST', '/auth/register', 'eleve', { login: 'x', password: 'secret123' })).status, 403);
});

test('une classe existante n’est jamais reprise, ni celle d’un collègue ni une sans propriétaire', async () => {
  assert.equal((await api('POST', '/classes', 'collegue', { classId: 'CLS-A' })).status, 409);
  for (const [method, url, body] of teacherRoutes('sb-u-prof').filter(([, u]) => u !== '/classes')) {
    assert.equal((await api(method, url, 'collegue', body)).status, 403, `${method} ${url}`);
  }
  assert.equal((await api('PATCH', '/classes/ORPHELINE', 'collegue', { name: 'x' })).status, 403);
  assert.equal((await api('POST', '/classes', 'collegue', { classId: 'ORPHELINE' })).status, 409);
});

test('un identifiant de tablette tronqué ne lit pas les messages des autres', async () => {
  await api('POST', '/classes/CLS-A/students', 'prof', { deviceId: 'dev-ABCD1234-5678', displayName: 'Awa' });
  assert.equal((await api('GET', '/students/dev-ABCD1234-5678/inbox')).data.enrolled, true);
  assert.equal((await api('GET', '/students/dev-ABCD1234/inbox')).data.enrolled, true);
  assert.equal((await api('GET', '/students/dev-A/inbox')).data.enrolled, false);
});

test('supprimer une classe l’archive : messages et élèves gardés, puis restaurés', async () => {
  await api('POST', '/classes', 'prof', { classId: 'CLS-Z', name: '4e Z' });
  await api('POST', '/classes/CLS-Z/students', 'prof', { deviceId: 'dev-ZZZZ9999-0000', displayName: 'Modou' });
  const sent = (await api('POST', '/classes/CLS-Z/communications', 'prof', { title: 'Sortie' })).data;
  const titles = async () => (await api('GET', '/students/dev-ZZZZ9999-0000/inbox')).data.communications.map((c) => c.title);

  for (const [method, url] of [['DELETE', '/classes/CLS-Z'], ['POST', '/classes/CLS-Z/archive']]) {
    assert.equal((await api(method, url, 'prof')).status, 200);
  }
  const listed = (await api('GET', '/teachers/sb-u-prof/classes', 'prof')).data;
  assert.equal(listed.classes.some((c) => c.id === 'CLS-Z'), false);
  assert.deepEqual(listed.archived.map((c) => [c.id, c.studentCount]), [['CLS-Z', 1]]);
  assert.deepEqual(await titles(), []);
  assert.equal((await api('GET', `/classes/CLS-Z/communications/${sent.id}`)).status, 404);
  assert.equal((await api('POST', '/classes/CLS-Z/communications', 'prof', { title: 'x' })).status, 409);
  assert.equal((await api('POST', '/classes', 'prof', { classId: 'CLS-Z' })).status, 409);
  assert.equal((await api('POST', '/classes/CLS-Z/restore', 'collegue')).status, 403);

  assert.equal((await api('POST', '/classes/CLS-Z/restore', 'prof')).status, 200);
  assert.deepEqual(await titles(), ['Sortie']);
});

test('jamais de texte technique : demande illisible, identifiant de classe douteux, santé', async () => {
  const bad = await fetch(`${base}/auth/login`, { method: 'POST', body: '{' });
  assert.equal(bad.status, 400);
  assert.doesNotMatch((await bad.json()).error, /JSON|token|position/i);
  assert.equal((await api('GET', '/classes/..%2F..%2Fdata/communications/x')).status, 404);
  assert.equal((await api('GET', '/health')).data.storageOk, true);
  // Stockage cassé : message humain, et la santé le dit.
  fs.renameSync(path.join(dir, 'data'), path.join(dir, 'data-off'));
  try {
    const broken = await api('GET', '/students/dev-AAAAAAAA/inbox');
    assert.equal(broken.status, 503);
    assert.doesNotMatch(broken.data.error, /ENOENT|fetch|scandir/i);
    assert.equal((await api('GET', '/health')).data.storageOk, false);
  } finally {
    fs.renameSync(path.join(dir, 'data-off'), path.join(dir, 'data'));
  }
});

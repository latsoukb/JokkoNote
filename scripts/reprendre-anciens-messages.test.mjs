import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { readFolder, toSql } from './reprendre-anciens-messages.mjs';

test('reprise : lit les fichiers de l’ancien serveur, écarte le compte de démonstration', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jokko-'));
  fs.writeFileSync(path.join(dir, 'A-1.json'), JSON.stringify({ name: 'A', communications: [{ id: 'c', title: "L'été $$" }] }));
  fs.writeFileSync(path.join(dir, 'teachers.json'), JSON.stringify([{ login: 'diop' }, { login: 'sow' }]));
  const { classes, accounts } = readFolder(dir);
  const sql = toSql(classes, accounts);
  assert.match(sql, /^select public\.jokko_import\(/);
  assert.match(sql, /"classId":"A-1"/);
  assert.match(sql, /L'été \$\$/);
  assert.doesNotMatch(sql, /diop/);
  assert.throws(() => toSql([{ name: '$jokko_reprise$' }], []), /inattendu/);
  fs.rmSync(dir, { recursive: true });
});

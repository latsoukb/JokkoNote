/** Le nom visible est « JokooNote ». L'adresse, les clés de l'appareil et les tables gardent l'ancien mot : rien n'est perdu. */
import fs from 'fs';
import path from 'path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import Logo from './components/Logo';

const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const files = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(path.join(dir, e.name)) : [path.join(dir, e.name)]));

test('le nouveau nom partout où il se voit', () => {
  expect(renderToStaticMarkup(<Logo />).replace(/<[^>]+>/g, '')).toBe('JokooNote.');
  const manifest = JSON.parse(read('public/manifest.json'));
  expect([manifest.name, manifest.short_name]).toEqual(['JokooNote', 'JokooNote']);
  expect(read('public/index.html')).toContain('<title>JokooNote.</title>');
  expect(read('public/sw.js')).toContain("data.title || 'JokooNote'");
  const old = files(path.join(root, 'src')).filter((f) => /\.jsx?$/.test(f) && !f.endsWith('nom.test.js') && /Jokko/.test(fs.readFileSync(f, 'utf8')));
  expect(old).toEqual([]);
});

test('session, brouillons, clé Gemini et réglages gardent leur emplacement', () => {
  const code = files(path.join(root, 'src')).map((f) => fs.readFileSync(f, 'utf8')).join('\n');
  ['jokko-google-session', 'jokko-teacher-session', 'jokko-teacher-token', 'jokko-correction:', 'jokko-bareme:', 'jokko-push', 'jokko-theme', 'jokko-school'].forEach((k) => expect(code).toContain(k));
});

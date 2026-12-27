#!/usr/bin/env node
/**
 * Reprend les données de l'ancien serveur Render « jokko-sync » : écrit un fichier SQL à coller dans le
 * SQL Editor de Supabase (projet SeNote). Rien n'est envoyé ni effacé ; rejouable sans doublon.
 *
 *   OLD_SUPABASE_URL=… OLD_SERVICE_ROLE_KEY=… node scripts/reprendre-anciens-messages.mjs   (valeurs lues sur Render)
 *   node scripts/reprendre-anciens-messages.mjs dossier-data/                               (stockage en fichiers)
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const TAG = '$jokko_reprise$';
const literal = (value) => {
  const json = JSON.stringify(value);
  if (json.includes(TAG)) throw new Error('Contenu inattendu dans les données.');
  return `${TAG}${json}${TAG}::jsonb`;
};

/** `classes` : les objets de l'ancien serveur ; `accounts` : ses comptes professeur. */
export const toSql = (classes, accounts) =>
  `select public.jokko_import(${literal(classes)}, ${literal(accounts.filter((a) => a.login !== 'diop'))});\n`;

export const readFolder = (dir) => {
  const classes = [];
  let accounts = [];
  for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.json'))) {
    const data = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'));
    if (file === 'teachers.json') accounts = Array.isArray(data) ? data : data.teachers || [];
    else classes.push({ classId: file.replace('.json', ''), ...data });
  }
  return { classes, accounts };
};

export const readProject = async (url, key) => {
  const get = async (table) => {
    const res = await fetch(`${url.replace(/\/$/, '')}/rest/v1/${table}?select=*`, { headers: { apikey: key, Authorization: `Bearer ${key}` } });
    if (res.status === 404) return [];
    if (!res.ok) throw new Error(`Lecture de ${table} refusée (${res.status}).`);
    return res.json();
  };
  const rows = await get('jokko_classes');
  return { classes: rows.map((r) => ({ classId: r.class_id, ...r.data })), accounts: await get('jokko_teachers') };
};

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const { OLD_SUPABASE_URL: url, OLD_SERVICE_ROLE_KEY: key } = process.env;
  if (!process.argv[2] && !(url && key)) {
    console.error('Donne un dossier de données, ou OLD_SUPABASE_URL et OLD_SERVICE_ROLE_KEY.');
    process.exit(1);
  }
  const { classes, accounts } = process.argv[2] ? readFolder(process.argv[2]) : await readProject(url, key);
  fs.writeFileSync('reprise-messages.sql', toSql(classes, accounts), { mode: 0o600 });
  console.log(`${classes.length} classe(s), ${accounts.length} compte(s) → reprise-messages.sql (à coller dans le SQL Editor, puis à supprimer).`);
}

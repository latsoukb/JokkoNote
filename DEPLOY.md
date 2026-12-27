# Déployer JokkoNote + sync SeNote

## Déjà fait

- Repo GitHub : https://github.com/latsoukb/JokkoNote
- Pages prof : https://latsoukb.github.io/JokkoNote/ (si workflow vert)

## Étape A0 — Table profs Supabase (si connexion / création compte échoue)

Si JokkoNote affiche *« Table jokko_teachers absente »* ou *« Identifiants incorrects »* :

1. Ouvre ton projet **Supabase** → **SQL Editor**
2. Colle le contenu de `server/supabase-migration-teachers.sql` du repo
3. Clique **Run**
4. Redémarre le service **jokko-sync** sur Render (ou attends le prochain déploiement)

Vérification : `https://TON-URL-RENDER/health` doit afficher `"teachers":"supabase"`.

## Étape A0bis — Créer le premier compte prof

Les inscriptions sont fermées par défaut (sécurité). Pour créer le premier compte :

1. Sur Render → service **jokko-sync** → Environment → ajoute `JOKKO_ALLOW_REGISTER` = `true`
2. Redémarre le service, crée ton compte dans JokkoNote (Inscription)
3. Remets `JOKKO_ALLOW_REGISTER` = `false` et redémarre (sinon n'importe qui peut créer un compte prof)

---

## Étape A — Serveur sync (1 clic Render)

1. Ouvre : **https://dashboard.render.com/blueprint/new?repo=https://github.com/latsoukb/JokkoNote**
2. Connecte ton compte GitHub si demandé
3. Clique **Apply** (plan gratuit)
4. Attends 2–3 min → service **jokko-sync** → copie l’URL (ex. `https://jokko-sync-xxxx.onrender.com`)
5. Test : ouvre `https://TON-URL/health` → `{"ok":true}`

## Étape B — Configurer les deux apps (1 commande)

Sur ton Mac, dans le repo JokkoNote :

```bash
chmod +x scripts/configure-sync.sh
./scripts/configure-sync.sh https://TON-URL-RENDER.onrender.com
```

Ce script enregistre l’URL sur GitHub (JokkoNote + SeNote) et relance les déploiements.

## URLs finales

| App | Qui | URL |
|-----|-----|-----|
| JokkoNote | Prof | https://latsoukb.github.io/JokkoNote/ |
| SeNote | Élève | https://latsoukb.github.io/SeNote/ |
| Sync | (invisible) | ton URL Render |

Connexion prof : crée ton compte (voir étape A0bis).  
Code classe élève : `MATH-6A`

## Messagerie en panne (`/health` → `"storageOk": false`)

Le serveur ne joint plus sa base. Classes et devoirs continuent de fonctionner (ils sont dans la base SeNote) ;
seuls les messages aux tablettes et les anciens comptes à identifiant sont touchés.

1. Supabase (projet SeNote) → SQL Editor → exécuter `server/supabase-schema.sql`.
2. Render → `jokko-sync` → Environment : `SUPABASE_URL` = adresse du projet SeNote,
   `SUPABASE_SERVICE_ROLE_KEY` = sa clé `service_role` (Settings → API). Enregistrer : Render redémarre.
3. Vérifier : `https://jokko-sync.onrender.com/health` affiche `"storageOk": true`.

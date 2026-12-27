# JokooNote.

Le **bureau du professeur** : classes, devoirs, correction au stylo rouge, notes, et messages (texte, PDF, images)
vers les tablettes. Les élèves travaillent et reçoivent dans **SeNote** (https://github.com/latsoukb/SeNote).

Tout est dans le projet Supabase de SeNote ; il n'y a pas de serveur à part. SQL, fonctions et sécurité :
`supabase/` dans le dépôt SeNote.

Le nom affiché est **JokooNote**. Le dépôt, l'adresse, les tables `jokko_*` et les clés `jokko-*` de l'appareil gardent
l'ancien mot : les changer ferait perdre sessions, brouillons et liens.

## Démarrer en local

```bash
./scripts/dev.sh      # http://localhost:3001
```

## Déployer

Un `git push` sur `main` publie https://latsoukb.github.io/JokkoNote/.

## Anciennes données (serveur Render)

`node scripts/reprendre-anciens-messages.mjs` écrit un SQL de reprise : voir [DEPLOY.md](DEPLOY.md).

# Déployer JokooNote

`git push` sur `main` publie le web (GitHub Pages). La base et les fonctions se déploient depuis le dépôt SeNote
(`supabase/README.md`) ; Authentication → URL Configuration doit contenir `https://latsoukb.github.io/JokkoNote/`.

## Reprendre les données de l'ancien serveur

Les messages, tablettes inscrites et anciens comptes étaient dans un projet Supabase séparé. S'il existe encore (au besoin,
le réveiller s'il est en pause), prendre son adresse et sa clé `service_role` dans Project Settings → API :

```bash
OLD_SUPABASE_URL=… OLD_SERVICE_ROLE_KEY=… node scripts/reprendre-anciens-messages.mjs
```

Coller `reprise-messages.sql` dans le SQL Editor du projet SeNote, puis supprimer ce fichier. Rejouable sans doublon.

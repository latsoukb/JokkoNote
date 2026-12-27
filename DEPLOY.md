# Déployer JokkoNote

`git push` sur `main` publie le web (GitHub Pages). La base et les fonctions se déploient depuis le dépôt SeNote
(`supabase/README.md`) ; Authentication → URL Configuration doit contenir `https://latsoukb.github.io/JokkoNote/`.

## Reprendre les données de l'ancien serveur Render

Les messages, tablettes inscrites et anciens comptes étaient dans la base que Render désigne. **Avant de supprimer le
service Render**, note dans Render → `jokko-sync` → Environment les valeurs `SUPABASE_URL` et
`SUPABASE_SERVICE_ROLE_KEY`. Si ce projet Supabase existe encore (au besoin, le réveiller s'il est en pause) :

```bash
OLD_SUPABASE_URL=… OLD_SERVICE_ROLE_KEY=… node scripts/reprendre-anciens-messages.mjs
```

Coller `reprise-messages.sql` dans le SQL Editor du projet SeNote, puis supprimer ce fichier. Rejouable sans doublon.

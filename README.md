# Association Manager

Application web statique de gestion d'une association. Le projet utilise HTML,
CSS et des modules JavaScript natifs, sans étape de compilation.

## Configuration Supabase

Ouvrez `js/config.js` et renseignez l'URL du projet Supabase ainsi que sa clé
publique `anon` :

```js
export const SUPABASE_URL = 'https://VOTRE-PROJET.supabase.co';
export const SUPABASE_ANON_KEY = 'VOTRE_CLE_PUBLIQUE_ANON';
```

La clé `service_role` ne doit jamais être utilisée dans le navigateur ou
commise dans le dépôt. Le client Supabase est créé une seule fois dans
`js/supabaseClient.js` et conserve la session dans le navigateur.

Dans Supabase, activez l'authentification par e-mail et mot de passe. Dans
**Authentication → URL Configuration**, définissez la Site URL et ajoutez aux
Redirect URLs l'adresse absolue de `reinitialiser-mot-de-passe.html` pour le
serveur local et le domaine de production. La session est stockée par le client
Supabase ; l'application n'enregistre pas d'autres données sensibles dans
`localStorage`.

## Lancement en local

- Avec VS Code, ouvrez le dossier avec l'extension **Live Server**, puis lancez
  `index.html` avec **Open with Live Server**.
- Ou, avec Node.js et npm installés, lancez à la racine du projet :

  ```sh
  npx serve .
  ```

  Ouvrez ensuite l'URL locale indiquée par `serve` (généralement
  `http://localhost:3000`).

Les pages métier ne sont pas encore implémentées ; le dépôt contient leur
structure et des écrans d'attente.

## Déploiement sur Vercel

1. Importez le dépôt Git dans Vercel et gardez le framework sur **Other** (site
   statique, sans commande de build).
2. Laissez le répertoire de sortie vide ou définissez-le sur la racine du
   projet.
3. Configurez les valeurs Supabase dans `js/config.js`, puis déployez.

`vercel.json` désactive les URL propres et applique les en-têtes HTTP de
sécurité de base.

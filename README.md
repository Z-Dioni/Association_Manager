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

## Statistiques du tableau de bord

La RPC `get_stats` est appelée avec `p_debut` au premier jour du mois,
`p_fin` à la date du jour et `p_cercle: null`. Elle doit retourner un objet JSON
avec `total_membres`, `nouveaux_membres_mois` et `rapports_en_attente`.
L’admin utilise aussi `nombre_cercles`, `rapports_recus`, `rapports_valides` et
`membres_par_cercle` (liste d’objets `{ cercle, nombre_membres }`), tandis que
l’agent utilise `rapports_transmis`. Les données restent filtrées par la RLS ;
aucun filtre de cercle n’est ajouté côté client.

La page `statistiques.html` appelle la même RPC avec la période et le cercle
choisis. Elle attend aussi `nouveaux_membres_periode`, `membres_par_sexe`
(éléments `{ sexe, nombre_membres }`), `membres_par_tranche_age` (éléments
`{ tranche_age, nombre_membres }`), `rapports_par_cercle` (éléments
`{ cercle, nombre_rapports }`) et `rapports_rejetes`, en plus de
`rapports_valides`. Toute clé manquante ou valeur invalide est signalée à
l’écran plutôt que remplacée par un zéro.

Les exports des membres et rapports reprennent les filtres courants et chargent
toutes les lignes par lots de 1 000 avec `.range()`. Le chargement indique la
progression avant de générer les fichiers Excel ou PDF datés.

## Historique des opérations

La page `historique.html` est réservée aux administrateurs et affiche les
opérations de la table en lecture seule, par pages de 50, avec filtres par
cercle, utilisateur, table, action et période. Les listes de cercles et
d’utilisateurs sont chargées une fois par session de page et conservées en
mémoire pour les filtres et l’affichage. Les détails avant/après sont affichés
en JSON texte, sans interprétation HTML.

## Gestion des cercles

Les pages `cercles.html` et `cercle.html` sont réservées aux administrateurs.
Elles permettent de rechercher et filtrer les cercles, modifier leurs
informations ou leur statut, consulter les membres et rapports associés, et
affecter un agent existant à un cercle.

## Gestion des utilisateurs

La page `utilisateurs.html` est réservée aux administrateurs. Elle permet de
rechercher, filtrer et modifier les comptes, d’affecter un cercle, et d’envoyer
un lien de réinitialisation du mot de passe. La création d’un agent appelle
l’Edge Function `creer-agent` avec `email`, `nom`, `prenom`, `telephone` et
`cercle_id`, ainsi que `mot_de_passe_temporaire` (8 caractères minimum).
La fonction vérifie le JWT et le profil administrateur, puis utilise la clé
`SUPABASE_SERVICE_ROLE_KEY` uniquement côté Edge Function. Si cette fonction
renvoie une erreur HTTP 404, la page guide
l’administrateur pour créer le compte dans Supabase Authentication avant de
revenir ici pour l’activer et l’affecter à un cercle. La création attend une
réponse JSON `{ user: ... }` de la fonction.
La date de création n’est pas fournie par le schéma documenté de
`utilisateurs` ; la liste affiche donc « Non disponible » pour cette colonne.

Pour déployer la fonction, connectez le CLI au projet et autorisez les origines
de votre site (adaptez l’URL de production et les ports Live Server utilisés) :

```sh
supabase login
supabase link --project-ref VOTRE_PROJECT_REF
supabase secrets set ALLOWED_ORIGINS="https://votre-site.vercel.app,http://localhost:5500,http://127.0.0.1:5500"
supabase functions deploy creer-agent
```

Le runtime Supabase fournit `SUPABASE_URL`, `SUPABASE_ANON_KEY` et
`SUPABASE_SERVICE_ROLE_KEY` à la fonction. Ne copiez jamais la clé service role
dans les fichiers frontend ni dans le dépôt.

## Gestion des membres

Les pages `membres.html`, `membre-form.html` et `membre.html` sont disponibles
aux administrateurs et aux agents. Les agents restent limités à leur cercle par
la RLS et le formulaire verrouille ce cercle. La liste est paginée côté serveur
et les exports PDF/Excel portent sur l’ensemble des résultats correspondant
aux filtres actifs, pas uniquement sur la page affichée.

Les photos et pièces jointes sont stockées dans les buckets privés
`photos-membres` et `documents-membres`. Les liens de lecture sont signés et
temporaires. Les pièces jointes acceptées sont les PDF et les images JPEG,
PNG, WebP, GIF, BMP, TIFF, AVIF, HEIC ou HEIF, dans la limite de 5 Mo chacune.

## Circuit des rapports

Les agents créent d’abord un brouillon ; une transmission n’est effectuée
qu’après l’enregistrement des pièces jointes. Seuls les brouillons et les
rapports rejetés restent modifiables par l’agent. Côté administration, un
rapport transmis passe d’abord « En cours », puis peut être validé ou rejeté
avec un commentaire obligatoire. Les références et les dates de transmission
ou de traitement restent gérées par la base et ses triggers.
Les pièces jointes de rapports utilisent le bucket privé `documents-rapports`
et les mêmes validations MIME et taille (5 Mo maximum par fichier).

## Lancement en local

- Avec VS Code, ouvrez le dossier avec l'extension **Live Server**, puis lancez
  `index.html` avec **Open with Live Server**.
- Ou, avec Node.js et npm installés, lancez à la racine du projet :

  ```sh
  npx serve .
  ```

  Ouvrez ensuite l'URL locale indiquée par `serve` (généralement
  `http://localhost:3000`).

## Déploiement sur Vercel

1. Poussez le dépôt sur GitHub, puis dans Vercel choisissez **Add New… →
   Project** et **Import** le dépôt.
2. Sélectionnez **Framework Preset: Other**. Laissez la commande de build et
   la commande d’installation vides ; il s’agit d’un site statique sans build.
   Utilisez la racine du dépôt comme répertoire de sortie.
3. Avant de publier, configurez l’URL Supabase et la clé publique `anon` dans
   `js/config.js`. Cette clé est publique par conception ; la sécurité des
   données dépend de la RLS. N’ajoutez jamais la clé `service_role` au frontend.
4. Déployez le projet et notez son URL de production, par exemple
   `https://votre-projet.vercel.app`.
5. Dans Supabase **Authentication → URL Configuration**, définissez la **Site
   URL** sur l’URL de production. Ajoutez aux **Redirect URLs** l’URL absolue
   `https://votre-projet.vercel.app/reinitialiser-mot-de-passe.html`. Ajoutez
   également les URL locales utilisées pour le développement si nécessaire.
6. Vérifiez que l’Edge Function `creer-agent` est déployée et que son secret
   `ALLOWED_ORIGINS` contient l’origine exacte de production. Configurez ce
   secret côté Supabase, jamais dans les fichiers frontend.
7. Après chaque mise à jour, vérifiez l’URL de production et suivez la liste
   de contrôle de [TESTS.md](./TESTS.md).

`vercel.json` désactive les URL propres et applique les en-têtes HTTP de
sécurité de base. Avant la mise en production, vérifiez également :

- [ ] `js/config.js` contient la bonne URL Supabase et uniquement la clé `anon`.
- [ ] Aucune donnée ni compte de test ne se trouve dans le projet de production.
- [ ] RLS et politiques Storage sont activées et vérifiées pour les deux rôles.
- [ ] Les buckets de fichiers sont privés.
- [ ] Les URL de récupération de mot de passe et `ALLOWED_ORIGINS` correspondent
  au domaine de production.
- [ ] Les tests de permissions, d’uploads, d’exports, de responsive et
  d’impression de [TESTS.md](./TESTS.md) sont passés.
- [ ] Un compte administrateur et un compte agent de test ont été vérifiés ;
  les comptes inutiles sont désactivés.

Le guide des opérations courantes est dans
[GUIDE_UTILISATION.md](./GUIDE_UTILISATION.md).

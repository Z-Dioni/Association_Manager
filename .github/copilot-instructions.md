# Contexte du projet
Application Web de gestion d'une association organisée en cercles (branches),
rattachés à une base générale régionale. Deux rôles : `admin` (base générale)
et `agent` (rattaché à UN cercle). Interface 100 % en français.

# Stack imposée (MVP, sans build)
- HTML5, CSS3, JavaScript ES modules (`<script type="module">`). Pas de framework, pas de bundler.
- Supabase JS v2 chargé via CDN avec une version FIXE (ex. `https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm`).
- Hébergement statique (Vercel). Aucun serveur Node.
- Bibliothèques d'export via CDN à version fixe : jsPDF + jspdf-autotable (PDF), SheetJS/xlsx (Excel).
- Graphiques : Chart.js via CDN à version fixe.

# Base de données (déjà créée, NE PAS la modifier ni la recréer)
Tables : associations, cercles, utilisateurs, membres, documents_membres,
rapports, documents_rapports, historique.
- utilisateurs(id = auth.users.id, nom, prenom, email, telephone, role 'admin'|'agent', cercle_id, statut 'actif'|'inactif')
- cercles(id, nom, code, localite, adresse, responsable_nom, responsable_telephone, date_creation, statut)
- membres(id, code_membre [auto], nom, prenom, sexe 'M'|'F', date_naissance, telephone, adresse, photo_path, date_enregistrement, cercle_id, statut, created_by)
- documents_membres(id, membre_id, nom_fichier, chemin_storage, type_mime, taille_octets)
- rapports(id, reference [auto], titre, type_rapport 'activite'|'reunion'|'mensuel'|'annuel'|'special', cercle_id, date_activite, contenu, auteur_id, date_redaction, date_transmission, statut 'brouillon'|'transmis'|'en_cours'|'valide'|'rejete', observation_admin, traite_par, date_traitement)
- documents_rapports(id, rapport_id, nom_fichier, chemin_storage, type_mime, taille_octets)
- historique(id, utilisateur_id, cercle_id, action, table_cible, enregistrement_id, details, created_at) – lecture seule
- Fonction RPC `get_stats(p_cercle uuid, p_debut date, p_fin date)` retourne un JSON de statistiques.
- Buckets Storage PRIVÉS : `photos-membres`, `documents-membres`, `documents-rapports`.
  Chemin obligatoire : `{cercle_id}/{membre_id ou rapport_id}/{nom_fichier_nettoyé}`.
- Le `code_membre`, la `reference` du rapport, `auteur_id`, les dates de transmission/traitement
  sont gérés par des triggers : ne jamais les calculer côté client.
- L'historique est alimenté par des triggers : ne jamais écrire dedans depuis le client.

# Règles métier à respecter dans l'UI
- Un agent ne voit/gère que son cercle ; le cercle d'un membre créé par un agent = son cercle (champ non modifiable).
- Un rapport `transmis`, `en_cours` ou `valide` n'est plus modifiable par l'agent ; `brouillon` et `rejete` le sont.
- Rejeter un rapport exige un commentaire (observation_admin).
- Pas de suppression définitive de membre pour un agent : proposer « Désactiver ». Suppression définitive = admin uniquement, avec confirmation.
- Un agent peut supprimer uniquement ses brouillons.
- Un admin ne voit pas les brouillons des agents.
- Le contrôle d'accès réel est assuré par la RLS ; l'UI masque/affiche selon le rôle pour le confort, mais ne doit jamais être la seule protection.

# Sécurité (non négociable)
- Utiliser UNIQUEMENT l'URL du projet et la clé publique `anon` dans le code frontend.
  Ne JAMAIS utiliser ni écrire la clé `service_role`.
- Jamais d'`innerHTML` avec des données venant de la base ou de l'utilisateur :
  utiliser `textContent`/`createElement` ou une fonction `escapeHtml()` systématique.
- Fichiers : bucket privé, accès via `createSignedUrl` (durée courte, ex. 300 s). Valider type MIME et taille avant upload.
- Chaque page protégée appelle `requireAuth({ roles })` au chargement et redirige si non connecté, compte inactif ou rôle non autorisé.
- Ne jamais afficher de message d'erreur technique brut : afficher un message clair en français et logger en console.

# Architecture des fichiers
/index.html (connexion) /mot-de-passe-oublie.html /reinitialiser-mot-de-passe.html /dashboard.html (adaptatif admin/agent) /membres.html /membre.html (fiche) /membre-form.html /rapports.html /rapport.html (détail) /rapport-form.html /cercles.html /cercle.html (admin) /utilisateurs.html (admin) /statistiques.html (admin) /historique.html (admin) /css/ (variables.css, base.css, layout.css, components.css, print.css) /js/ config.js (SUPABASE_URL, SUPABASE_ANON_KEY) supabaseClient.js (createClient unique) auth.js (login, logout, resetPassword, getProfile, requireAuth) ui.js (toast, modal confirm, loader, escapeHtml, format dates fr, layout/menu selon rôle) api/ cercles.js membres.js rapports.js utilisateurs.js stats.js historique.js storage.js pages/ (un fichier JS par page) export.js (PDF/Excel) /vercel.json /README.md


# Conventions de code
- Code commenté en français, noms de variables/fonctions en français ou anglais cohérents (camelCase).
- Toute la logique Supabase est dans `js/api/*` ; les pages ne font jamais d'appel direct à supabase.
- Toujours gérer `{ data, error }` ; try/catch ; indicateur de chargement ; état « liste vide ».
- Listes paginées côté serveur avec `.range()` (20 par page) et `count: 'exact'`.
- Recherche : `.or('nom.ilike.%x%,prenom.ilike.%x%,code_membre.ilike.%x%')` avec debounce 300 ms (échapper les caractères spéciaux).
- Formats : dates en `dd/mm/yyyy`, libellés de statuts en français avec badges colorés.
- Design : mobile-first, responsive (téléphone, tablette, PC), accessible (labels, contrastes, focus visible), menu latéral repliable sur mobile.
- Aucune dépendance non listée sans me demander.
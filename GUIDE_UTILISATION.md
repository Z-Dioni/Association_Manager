# Guide d’utilisation

## Administrateur

### Se connecter

1. Ouvrez l’adresse de l’application.
2. Saisissez votre adresse e-mail et votre mot de passe.
3. Si vous avez oublié votre mot de passe, choisissez **Mot de passe oublié ?**
   et suivez le lien reçu par e-mail.
4. Utilisez **Déconnexion** lorsque vous avez terminé.

### Gérer les cercles et les agents

- Dans **Cercles**, créez ou modifiez un cercle et consultez ses membres,
  rapports et agents affectés.
- Dans **Utilisateurs**, modifiez les informations, le rôle, le statut ou le
  cercle d’un compte. Un agent actif doit avoir un cercle.
- Pour créer un agent, utilisez **Créer un agent**. Si la création automatisée
  n’est pas disponible, créez d’abord son compte dans Supabase
  **Authentication > Users**, puis revenez dans l’application pour l’activer
  et l’affecter à un cercle.
- Pour réinitialiser un mot de passe, envoyez un lien à l’adresse de l’utilisateur.

### Gérer les membres

- Dans **Membres**, utilisez la recherche et les filtres pour retrouver un
  dossier.
- Choisissez **Nouveau membre** pour créer une fiche. Renseignez les champs
  obligatoires ; vous pouvez ajouter une photo et des pièces jointes.
- Ouvrez une fiche pour consulter ses informations ou l’imprimer.
- Utilisez **Désactiver/Réactiver** pour changer le statut sans supprimer
  définitivement le dossier.
- Les exports PDF et Excel portent sur tous les résultats des filtres actifs,
  pas uniquement sur la page affichée.

### Traiter les rapports

- Dans **Rapports**, les rapports transmis sont à traiter en priorité.
- Ouvrez un rapport pour le lire et télécharger ses pièces jointes.
- Marquez-le **En cours de traitement**, puis choisissez **Valider** ou
  **Rejeter**. Un commentaire est obligatoire lors d’un rejet.
- Imprimez le rapport depuis sa fiche. Vous pouvez exporter la liste filtrée
  au format Excel.

### Consulter les statistiques

- Ouvrez **Statistiques**, choisissez une période et éventuellement un cercle,
  puis appliquez les filtres.
- Utilisez **Exporter les statistiques en PDF** pour enregistrer les chiffres
  et tableaux affichés.
- **Historique** permet de consulter les opérations, filtrées par cercle,
  utilisateur, table, action et période.

## Agent

### Se connecter

Utilisez l’adresse e-mail et le mot de passe fournis par l’administrateur.
Si votre compte est en attente d’activation ou désactivé, contactez-le.
Pour changer un mot de passe oublié, demandez un lien de réinitialisation.

### Gérer les membres de votre cercle

- Dans **Membres**, recherchez un dossier par nom, prénom ou code, ou filtrez
  par statut.
- Choisissez **Nouveau membre** pour saisir une fiche. Le cercle est celui qui
  vous est affecté et ne peut pas être modifié dans le formulaire.
- Vous pouvez consulter les fiches, ajouter des photos et joindre des
  documents autorisés.
- Désactivez ou réactivez un dossier selon les droits affichés. Les données
  restent protégées par le contrôle d’accès du cercle.
- Les exports PDF et Excel respectent les filtres de la liste.

### Rédiger et transmettre un rapport

1. Ouvrez **Rapports**, puis **Nouveau rapport**.
2. Saisissez le titre, le type, la date d’activité et le contenu.
3. Si vous n’êtes pas prêt, choisissez **Enregistrer comme brouillon**.
4. Ajoutez les pièces jointes nécessaires, puis choisissez **Transmettre** et
   confirmez.
5. Un rapport transmis ne peut plus être modifié. Si l’administrateur le
   rejette, l’observation apparaît sur la fiche : corrigez le rapport et
   transmettez-le de nouveau.

Vous pouvez supprimer uniquement vos propres brouillons. Les rapports transmis
ou en cours de traitement restent en lecture seule.

## Problèmes fréquents

- **Accès refusé ou ressource introuvable** : vérifiez que vous êtes connecté
  avec le bon compte et que l’administrateur vous a affecté au bon cercle.
- **Compte désactivé ou en attente** : contactez l’administrateur ; une nouvelle
  connexion ne réactive pas un compte.
- **Impossible d’ajouter un fichier** : vérifiez le type de fichier et sa
  taille (5 Mo maximum par pièce jointe). Essayez de nouveau avec un document
  autorisé.
- **Export indisponible** : vérifiez votre connexion, réappliquez les filtres,
  puis relancez l’export. Si le problème continue, contactez l’administrateur.
- **Rapport impossible à modifier** : seuls les brouillons et les rapports
  rejetés peuvent être corrigés par un agent.
- **Page qui ne se charge pas** : actualisez la page. Si le problème persiste,
  déconnectez-vous puis reconnectez-vous et signalez le message affiché.
- **Erreur de verrou de session** : fermez les autres onglets de l’application,
  rechargez la page et reconnectez-vous si nécessaire.

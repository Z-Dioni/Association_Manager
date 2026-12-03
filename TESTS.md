# Checklist de tests manuels

## Préparation

- [ ] Utiliser un projet Supabase de test, jamais des données de production.
- [ ] Créer un administrateur, un agent du cercle A, un agent du cercle B et un
  compte désactivé.
- [ ] Créer des membres et rapports dans les deux cercles, dont un rapport
  brouillon, un transmis et un rejeté.
- [ ] Ajouter au moins 51 membres visibles pour tester la pagination et les
  exports complets.
- [ ] Préparer un fichier autorisé de moins de 5 Mo, un fichier supérieur à
  5 Mo et un fichier d’un type interdit.
- [ ] Faire les essais dans des sessions distinctes (navigateurs privés ou
  profils séparés) afin de ne pas réutiliser le mauvais compte.

## Accès et permissions

- [ ] **Isolation des cercles** : connecté comme agent A, vérifier que les listes
  de membres et de rapports ne contiennent que ceux du cercle A.
- [ ] **Accès direct par URL/ID** : remplacer dans une URL l’identifiant d’un
  membre, d’un rapport ou d’un cercle par un identifiant du cercle B. L’accès
  doit être refusé ou la ressource doit apparaître comme introuvable.
- [ ] **Fichiers privés** : essayer d’ouvrir, télécharger ou remplacer depuis la
  session de l’agent A un fichier appartenant au cercle B. Le fichier ne doit
  pas être accessible, même en réutilisant son chemin Storage.
- [ ] Comme agent, essayer de modifier un rapport transmis. La modification
  doit être impossible et les données ne doivent pas changer.
- [ ] Comme agent, vérifier qu’aucune action de validation ou de rejet de
  rapport n’est disponible. Toute tentative d’envoi de ces changements doit
  être refusée.
- [ ] Comme agent, vérifier que le rôle et le statut du compte ne peuvent pas
  être changés depuis l’interface.
- [ ] Comme administrateur, vérifier qu’un rapport brouillon n’apparaît pas
  dans la liste des rapports administrateur.
- [ ] Comme administrateur, tenter de rejeter un rapport sans commentaire.
  L’opération doit être refusée ; la saisir avec un commentaire doit réussir.
- [ ] Désactiver un compte de test, puis tenter une nouvelle navigation et un
  rechargement. L’accès doit être refusé et la session fermée.

## Saisie et fichiers

- [ ] Téléverser un fichier autorisé de moins de 5 Mo. Vérifier qu’il est
  associé au bon membre ou rapport et qu’un lien de téléchargement fonctionne
  pour un utilisateur autorisé.
- [ ] Essayer un fichier de plus de 5 Mo. L’interface doit le refuser avant
  l’envoi et afficher un message compréhensible.
- [ ] Essayer un type de fichier interdit, y compris un fichier renommé avec une
  extension autorisée. Il doit être refusé.
- [ ] Vérifier qu’un échec d’envoi ou d’enregistrement n’affiche pas de succès
  trompeur et ne laisse pas de pièce jointe orpheline visible.

## Listes et exports

- [ ] Parcourir les pages de membres et vérifier que les résultats ne se
  répètent pas et que le nombre total correspond aux filtres.
- [ ] Tester la recherche par nom, prénom et code membre, ainsi que les filtres
  de statut et de cercle.
- [ ] Avec plus de 50 membres, exporter en PDF puis en Excel. Vérifier que les
  fichiers contiennent toutes les lignes correspondant aux filtres, y compris
  celles qui ne sont pas sur la page affichée.
- [ ] Vérifier les colonnes, les accents, les dates, les statuts, le nom de
  fichier daté et les retours d’erreur si une bibliothèque d’export n’est pas
  disponible.
- [ ] Vérifier les filtres et l’export Excel des rapports pour un agent et un
  administrateur.

## Affichage et impression

- [ ] Vérifier les pages principales sur un téléphone de 360 px de large : menu,
  filtres, formulaires, modales, tableaux sous forme de cartes et pagination.
- [ ] Vérifier l’affichage sur tablette et sur ordinateur.
- [ ] Imprimer une fiche membre et un rapport. Les menus, boutons et filtres ne
  doivent pas apparaître ; le contenu doit tenir sur une page A4 lisible.

## Résultat de la campagne

- Environnement / URL :
- Date :
- Testeur :
- Résultat : ☐ Réussi ☐ Échec
- Anomalies et captures sans données personnelles :

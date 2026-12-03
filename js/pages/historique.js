import {
  estErreurAccesHistorique,
  listHistorique,
  listReferentielsHistorique,
  PAGE_SIZE,
} from '../api/historique.js';
import { initialiserPageProtegee } from './protected-page.js';
import {
  formatDateTime,
  hideLoader,
  renderPagination,
  showLoader,
} from '../ui.js';

const form = document.querySelector('#filtres-historique');
const circleFilter = document.querySelector('#filtre-cercle-historique');
const userFilter = document.querySelector('#filtre-utilisateur-historique');
const tableFilter = document.querySelector('#filtre-table-historique');
const actionFilter = document.querySelector('#filtre-action-historique');
const fromDateFilter = document.querySelector('#filtre-date-debut-historique');
const toDateFilter = document.querySelector('#filtre-date-fin-historique');
const errorElement = document.querySelector('#erreur-historique');
const tableElement = document.querySelector('#table-historique');
const rowsElement = document.querySelector('#lignes-historique');
const emptyElement = document.querySelector('#historique-vide');
const paginationElement = document.querySelector('#pagination-historique');
const detailsDialog = document.querySelector('#modal-details-historique');
const detailsSummary = document.querySelector('#resume-details-historique');
const detailsContent = document.querySelector('#contenu-details-historique');

const TABLE_LABELS = {
  associations: 'Association',
  cercles: 'Cercle',
  documents_membres: 'Document de membre',
  documents_rapports: 'Document de rapport',
  membres: 'Membre',
  rapports: 'Rapport',
  utilisateurs: 'Utilisateur',
};

const TABLE_SUBJECTS = {
  associations: 'l’association',
  cercles: 'le cercle',
  documents_membres: 'le document du membre',
  documents_rapports: 'le document du rapport',
  membres: 'le membre',
  rapports: 'le rapport',
  utilisateurs: 'l’utilisateur',
};

const BEFORE_KEYS = [
  'avant',
  'ancien',
  'ancienne',
  'avant_modification',
  'before',
  'before_data',
  'before_values',
  'old',
  'old_data',
  'oldData',
  'old_record',
  'old_values',
  'ancienne_valeur',
  'anciennes_valeurs',
  'valeurs_anciennes',
  'valeurs_avant',
];
const AFTER_KEYS = [
  'apres',
  'après',
  'nouveau',
  'nouvelle',
  'apres_modification',
  'après_modification',
  'after',
  'after_data',
  'after_values',
  'new',
  'new_data',
  'newData',
  'new_record',
  'new_values',
  'nouvelle_valeur',
  'nouvelles_valeurs',
  'valeurs_nouvelles',
  'valeurs_apres',
  'valeurs_après',
];

let references;
let usersById;
let circlesById;
let currentPage = 1;
let loadSequence = 0;

function createCell(label, text) {
  const cell = document.createElement('td');
  cell.dataset.label = label;
  cell.textContent = text || '—';
  return cell;
}

function createButton(label, className, onClick) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = className;
  button.textContent = label;
  button.addEventListener('click', onClick);
  return button;
}

function nomUtilisateur(id) {
  const person = usersById.get(id);
  if (!person) {
    return 'Utilisateur inconnu';
  }
  const prenom = String(person.prenom ?? '').trim();
  const nom = String(person.nom ?? '').trim();
  if (prenom && nom) {
    return `${prenom} ${Array.from(nom)[0].toLocaleUpperCase('fr-FR')}.`;
  }
  return prenom || nom || 'Utilisateur inconnu';
}

function nomCompletUtilisateur(id) {
  const person = usersById.get(id);
  if (!person) {
    return 'Utilisateur inconnu';
  }
  return [person.prenom, person.nom].filter(Boolean).join(' ') || 'Utilisateur inconnu';
}

function remplirFiltresReferentiels() {
  const circleFirstOption = circleFilter.querySelector('option');
  circleFilter.replaceChildren(circleFirstOption);
  for (const circle of references.cercles) {
    const option = document.createElement('option');
    option.value = circle.id;
    option.textContent = circle.nom;
    circleFilter.append(option);
  }

  const userFirstOption = userFilter.querySelector('option');
  userFilter.replaceChildren(userFirstOption);
  for (const user of references.utilisateurs) {
    const option = document.createElement('option');
    option.value = user.id;
    option.textContent = [user.prenom, user.nom].filter(Boolean).join(' ')
      || 'Utilisateur sans nom';
    userFilter.append(option);
  }
}

function lireDetails(details) {
  if (typeof details !== 'string') {
    return details;
  }
  try {
    return JSON.parse(details);
  } catch {
    return details;
  }
}

function valeurPropre(objet, cles) {
  if (!objet || typeof objet !== 'object' || Array.isArray(objet)) {
    return { trouve: false, valeur: undefined };
  }
  for (const cle of cles) {
    if (Object.hasOwn(objet, cle)) {
      return { trouve: true, valeur: objet[cle] };
    }
  }
  return { trouve: false, valeur: undefined };
}

function detailsAvantApres(details) {
  const payload = lireDetails(details);
  const before = valeurPropre(payload, BEFORE_KEYS);
  const after = valeurPropre(payload, AFTER_KEYS);
  return { payload, before, after };
}

function statutDansValeurs(values) {
  for (const value of values) {
    const result = valeurPropre(value, ['statut', 'status', 'etat', 'état']);
    if (result.trouve && typeof result.valeur === 'string') {
      return result.valeur.toLocaleLowerCase('fr-FR').replace(/[\s-]+/g, '_');
    }
  }
  return '';
}

function normaliserAction(action) {
  return String(action ?? '')
    .trim()
    .toLocaleLowerCase('fr-FR')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\s-]+/g, '_');
}

function actionLisible(entry) {
  const { payload, before, after } = detailsAvantApres(entry.details);
  const snapshots = [after.valeur, payload];
  if (entry.table_cible === 'rapports') {
    const status = statutDansValeurs(snapshots);
    const transitionLabels = {
      transmis: 'a transmis',
      en_cours: 'a marqué en cours de traitement',
      valide: 'a validé',
      rejete: 'a rejeté',
    };
    if (transitionLabels[status]) {
      return transitionLabels[status];
    }
  }

  const action = normaliserAction(entry.action);
  const labels = {
    insert: 'a créé',
    insertion: 'a créé',
    creation: 'a créé',
    create: 'a créé',
    update: 'a modifié',
    modification: 'a modifié',
    mise_a_jour: 'a modifié',
    delete: 'a supprimé',
    suppression: 'a supprimé',
    transmit: 'a transmis',
    transmission: 'a transmis',
    transmis: 'a transmis',
    validate: 'a validé',
    validation: 'a validé',
    valide: 'a validé',
    reject: 'a rejeté',
    rejection: 'a rejeté',
    rejet: 'a rejeté',
    rejete: 'a rejeté',
  };
  return labels[action] ?? `a effectué l’action « ${String(entry.action ?? 'inconnue')} » sur`;
}

function valeurTexte(value) {
  if (typeof value === 'string' || typeof value === 'number') {
    return String(value).trim();
  }
  return '';
}

function identifiantLisible(entry) {
  const { payload, before, after } = detailsAvantApres(entry.details);
  const values = [after.valeur, payload, before.valeur];
  const keys = entry.table_cible === 'rapports'
    ? ['reference', 'titre']
    : entry.table_cible === 'membres'
      ? ['code_membre', 'code']
      : entry.table_cible === 'cercles'
        ? ['code', 'nom']
        : entry.table_cible === 'utilisateurs'
          ? ['email']
          : ['reference', 'code', 'nom', 'titre'];

  for (const value of values) {
    const result = valeurPropre(value, keys);
    const text = result.trouve ? valeurTexte(result.valeur) : '';
    if (text) {
      return text;
    }
  }
  return '';
}

function operationLisible(entry) {
  const object = TABLE_SUBJECTS[entry.table_cible] ?? 'l’enregistrement';
  const action = actionLisible(entry);
  const identifier = identifiantLisible(entry);
  const suffix = identifier ? ` ${identifier}` : '';
  return `${nomUtilisateur(entry.utilisateur_id)} ${action} ${object}${suffix}`;
}

function ajouterSectionJSON(titre, value) {
  const section = document.createElement('section');
  section.className = 'historique-details__section';
  const heading = document.createElement('h3');
  heading.textContent = titre;
  const pre = document.createElement('pre');
  pre.className = 'historique-details__json';
  try {
    const json = JSON.stringify(value, null, 2);
    pre.textContent = json === undefined ? String(value) : json;
  } catch (error) {
    console.error('Impossible de formater les détails de cette opération.', error);
    pre.textContent = 'Détails impossibles à formater.';
  }
  section.append(heading, pre);
  detailsContent.append(section);
}

function ouvrirDetails(entry) {
  detailsContent.replaceChildren();
  detailsSummary.textContent = `${operationLisible(entry)} · ${formatDateTime(entry.created_at) || 'Date inconnue'}`;
  const { payload, before, after } = detailsAvantApres(entry.details);

  if (before.trouve || after.trouve) {
    if (before.trouve) {
      ajouterSectionJSON('Avant', before.valeur);
    }
    if (after.trouve) {
      ajouterSectionJSON('Après', after.valeur);
    }
  } else if (payload === null || payload === undefined || payload === '') {
    const empty = document.createElement('p');
    empty.className = 'text-muted';
    empty.textContent = 'Aucun détail complémentaire n’a été enregistré.';
    detailsContent.append(empty);
  } else {
    ajouterSectionJSON('Détails de l’opération', payload);
  }
  detailsDialog.showModal();
}

function afficherLigne(entry) {
  const row = document.createElement('tr');
  const actionCell = document.createElement('td');
  actionCell.dataset.label = 'Détails';
  actionCell.append(createButton(
    'Détails',
    'button button--small button--secondary',
    () => ouvrirDetails(entry),
  ));

  row.append(
    createCell('Date', formatDateTime(entry.created_at) || '—'),
    createCell('Opération', operationLisible(entry)),
    createCell('Utilisateur', nomCompletUtilisateur(entry.utilisateur_id)),
    createCell('Cercle', circlesById.get(entry.cercle_id)?.nom ?? '—'),
    createCell('Table', TABLE_LABELS[entry.table_cible] ?? entry.table_cible),
    actionCell,
  );
  return row;
}

function optionsListe() {
  return {
    page: currentPage,
    pageSize: PAGE_SIZE,
    circleId: circleFilter.value,
    userId: userFilter.value,
    table: tableFilter.value,
    action: actionFilter.value,
    fromDate: fromDateFilter.value,
    toDate: toDateFilter.value,
  };
}

async function chargerHistorique() {
  const requestId = ++loadSequence;
  if (fromDateFilter.value && toDateFilter.value && fromDateFilter.value > toDateFilter.value) {
    errorElement.textContent = 'La date de début doit précéder ou être égale à la date de fin.';
    errorElement.hidden = false;
    return;
  }

  showLoader('Chargement de l’historique…');
  errorElement.hidden = true;
  try {
    let result = await listHistorique(optionsListe());
    const lastPage = Math.max(1, Math.ceil(result.count / PAGE_SIZE));
    if (currentPage > lastPage) {
      currentPage = lastPage;
      result = await listHistorique(optionsListe());
    }
    if (requestId !== loadSequence) {
      return;
    }

    rowsElement.replaceChildren(...result.data.map(afficherLigne));
    const hasEntries = result.data.length > 0;
    tableElement.hidden = !hasEntries;
    emptyElement.hidden = hasEntries;
    renderPagination(paginationElement, {
      page: currentPage,
      pageSize: PAGE_SIZE,
      count: result.count,
      onPageChange: (page) => {
        currentPage = page;
        chargerHistorique();
      },
    });
  } catch (error) {
    if (requestId !== loadSequence) {
      return;
    }
    console.error('Échec du chargement de l’historique.', error);
    rowsElement.replaceChildren();
    tableElement.hidden = true;
    emptyElement.hidden = true;
    paginationElement.hidden = true;
    errorElement.textContent = estErreurAccesHistorique(error)
      ? 'Accès refusé : votre compte ne peut pas consulter l’historique.'
      : 'Impossible de charger l’historique. Veuillez réessayer.';
    errorElement.hidden = false;
  } finally {
    if (requestId === loadSequence) {
      hideLoader();
    }
  }
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  currentPage = 1;
  chargerHistorique();
});

form.addEventListener('reset', () => {
  window.setTimeout(() => {
    currentPage = 1;
    chargerHistorique();
  });
});

document.querySelector('#fermer-details-historique')
  .addEventListener('click', () => detailsDialog.close());

async function initialiserPage() {
  showLoader('Vérification des accès…');
  try {
    const profile = await initialiserPageProtegee('historique', ['admin']);
    if (!profile) {
      return;
    }

    references = await listReferentielsHistorique();
    usersById = new Map(references.utilisateurs.map((user) => [user.id, user]));
    circlesById = new Map(references.cercles.map((circle) => [circle.id, circle]));
    remplirFiltresReferentiels();
    await chargerHistorique();
  } catch (error) {
    console.error('Impossible d’initialiser l’historique.', error);
    errorElement.textContent = estErreurAccesHistorique(error)
      ? 'Accès refusé : votre compte ne peut pas consulter l’historique.'
      : 'Impossible de charger les référentiels ou l’historique. Veuillez réessayer.';
    errorElement.hidden = false;
  } finally {
    hideLoader();
  }
}

initialiserPage();

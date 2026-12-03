import {
  estErreurAccesRapport,
  listCerclesPourRapports,
  listRapports,
  PAGE_SIZE,
  supprimerBrouillonRapport,
  TYPE_RAPPORTS,
} from '../api/rapports.js';
import { initialiserPageProtegee } from './protected-page.js';
import {
  confirmDialog,
  formatDate,
  hideLoader,
  renderPagination,
  showLoader,
  statusBadge,
  toast,
} from '../ui.js';

const circleFilterField = document.querySelector('#champ-filtre-cercle-rapport');
const circleFilter = document.querySelector('#filtre-cercle-rapport');
const statusFilter = document.querySelector('#filtre-statut-rapport');
const typeFilter = document.querySelector('#filtre-type-rapport');
const fromDateFilter = document.querySelector('#filtre-date-debut');
const toDateFilter = document.querySelector('#filtre-date-fin');
const errorElement = document.querySelector('#erreur-rapports');
const infoElement = document.querySelector('#message-retour-rapports');
const tableElement = document.querySelector('#table-rapports');
const rowsElement = document.querySelector('#lignes-rapports');
const emptyElement = document.querySelector('#rapports-vides');
const emptyMessage = document.querySelector('#message-rapports-vides');
const paginationElement = document.querySelector('#pagination-rapports');
const newReportLink = document.querySelector('#nouveau-rapport');
const circleHeader = document.querySelector('#entete-cercle-rapport');

let profile;
let currentPage = 1;
let loadSequence = 0;

function createCell(label, text) {
  const cell = document.createElement('td');
  cell.dataset.label = label;
  cell.textContent = text || '—';
  return cell;
}

function makeActionLink(label, href, className = 'button button--small') {
  const link = document.createElement('a');
  link.className = className;
  link.href = href;
  link.textContent = label;
  return link;
}

function createButton(label, className, action) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = className;
  button.textContent = label;
  button.addEventListener('click', action);
  return button;
}

function renderReportRow(report) {
  const row = document.createElement('tr');
  if (profile.role === 'admin' && report.statut === 'transmis') {
    row.classList.add('report-row--prioritaire');
  }
  const actionsCell = document.createElement('td');
  actionsCell.dataset.label = 'Actions';
  const actions = document.createElement('div');
  actions.className = 'table-actions';
  actions.append(makeActionLink('Voir', `./rapport.html?id=${encodeURIComponent(report.id)}`));

  if (profile.role === 'agent' && ['brouillon', 'rejete'].includes(report.statut)) {
    actions.append(makeActionLink('Modifier', `./rapport-form.html?id=${encodeURIComponent(report.id)}`));
  }
  if (profile.role === 'agent' && report.statut === 'brouillon') {
    actions.append(createButton('Supprimer', 'button button--small button--danger', (event) => {
      supprimerBrouillon(report, event.currentTarget);
    }));
  }
  actionsCell.append(actions);

  const statusCell = document.createElement('td');
  statusCell.dataset.label = 'Statut';
  statusCell.append(statusBadge('rapport', report.statut));
  if (profile.role === 'admin' && report.statut === 'transmis') {
    const priority = document.createElement('span');
    priority.className = 'report-priority-label';
    priority.textContent = 'À traiter';
    statusCell.append(priority);
  }

  const circleCell = createCell('Cercle', report.cercle?.nom);
  circleCell.hidden = profile.role !== 'admin';
  row.append(
    createCell('Référence', report.reference),
    createCell('Titre', report.titre),
    createCell('Type', TYPE_RAPPORTS[report.type_rapport] ?? report.type_rapport),
    createCell('Date d’activité', formatDate(report.date_activite)),
    circleCell,
    statusCell,
    createCell('Rédigé le', formatDate(report.date_redaction)),
    actionsCell,
  );
  return row;
}

function optionsListe() {
  return {
    role: profile.role,
    page: currentPage,
    pageSize: PAGE_SIZE,
    status: statusFilter.value,
    type: typeFilter.value,
    fromDate: fromDateFilter.value,
    toDate: toDateFilter.value,
    circleId: profile.role === 'admin' ? circleFilter.value : '',
  };
}

async function chargerRapports() {
  const requestId = ++loadSequence;
  if (fromDateFilter.value && toDateFilter.value && fromDateFilter.value > toDateFilter.value) {
    errorElement.textContent = 'La date de début doit précéder ou être égale à la date de fin.';
    errorElement.hidden = false;
    hideLoader();
    return;
  }
  showLoader('Chargement des rapports…');
  errorElement.hidden = true;
  try {
    let result = await listRapports(optionsListe());
    const lastPage = Math.max(1, Math.ceil(result.count / PAGE_SIZE));
    if (currentPage > lastPage) {
      currentPage = lastPage;
      result = await listRapports(optionsListe());
    }
    if (requestId !== loadSequence) {
      return;
    }

    rowsElement.replaceChildren(...result.data.map(renderReportRow));
    const hasReports = result.data.length > 0;
    tableElement.hidden = !hasReports;
    emptyElement.hidden = hasReports;
    renderPagination(paginationElement, {
      page: currentPage,
      pageSize: PAGE_SIZE,
      count: result.count,
      onPageChange: (page) => {
        currentPage = page;
        chargerRapports();
      },
    });
  } catch (error) {
    if (requestId !== loadSequence) {
      return;
    }
    console.error('Échec du chargement des rapports.', error);
    rowsElement.replaceChildren();
    tableElement.hidden = true;
    emptyElement.hidden = true;
    paginationElement.hidden = true;
    errorElement.textContent = estErreurAccesRapport(error)
      ? 'Accès refusé : votre compte ne peut pas consulter ces rapports.'
      : 'Impossible de charger les rapports. Veuillez réessayer.';
    errorElement.hidden = false;
  } finally {
    if (requestId === loadSequence) {
      hideLoader();
    }
  }
}

async function chargerCercles() {
  const cercles = await listCerclesPourRapports();
  for (const cercle of cercles) {
    const option = document.createElement('option');
    option.value = cercle.id;
    option.textContent = cercle.nom;
    circleFilter.append(option);
  }
}

async function supprimerBrouillon(report, button) {
  if (!await confirmDialog(`Supprimer définitivement le brouillon « ${report.titre} » ?`)) {
    return;
  }
  button.disabled = true;
  showLoader('Suppression du brouillon…');
  try {
    await supprimerBrouillonRapport(report.id);
    toast('success', 'Le brouillon a été supprimé.');
    await chargerRapports();
  } catch (error) {
    console.error('Échec de la suppression du brouillon.', error);
    if (estErreurAccesRapport(error)) {
      window.location.assign('./rapports.html?erreur=acces-refuse');
      return;
    }
    if (error?.code === 'REPORT_STORAGE_CLEANUP_FAILED') {
      toast('warning', error.message);
      await chargerRapports();
      return;
    }
    toast('error', error?.code === 'REPORT_NOT_EDITABLE'
      ? 'Seuls les brouillons peuvent être supprimés.'
      : 'Impossible de supprimer ce brouillon. Veuillez réessayer.');
    button.disabled = false;
  } finally {
    hideLoader();
  }
}

function afficherMessageRetour() {
  const params = new URLSearchParams(window.location.search);
  if (params.get('erreur') === 'acces-refuse') {
    infoElement.textContent = 'Accès refusé : votre compte ne peut pas consulter ou modifier ce rapport.';
    infoElement.hidden = false;
    toast('error', infoElement.textContent);
    window.history.replaceState(null, '', './rapports.html');
  } else if (params.get('erreur') === 'fichiers') {
    infoElement.textContent = 'Le rapport a été supprimé, mais certains fichiers stockés n’ont pas pu être nettoyés.';
    infoElement.hidden = false;
    toast('warning', infoElement.textContent);
    window.history.replaceState(null, '', './rapports.html');
  }
}

document.querySelector('#filtres-rapports').addEventListener('submit', (event) => {
  event.preventDefault();
  currentPage = 1;
  chargerRapports();
});

for (const filter of [circleFilter, statusFilter, typeFilter, fromDateFilter, toDateFilter]) {
  filter.addEventListener('change', () => {
    currentPage = 1;
    chargerRapports();
  });
}

document.querySelector('#filtres-rapports').addEventListener('reset', () => {
  window.setTimeout(() => {
    currentPage = 1;
    chargerRapports();
  });
});

async function initialiserPage() {
  showLoader('Vérification des accès…');
  try {
    profile = await initialiserPageProtegee('rapports', ['admin', 'agent']);
    if (!profile) {
      return;
    }
    afficherMessageRetour();
    if (profile.role === 'admin') {
      document.querySelector('#contexte-rapports').textContent = 'Administration';
      document.querySelector('#description-rapports').textContent = 'Suivez les rapports transmis et traitez ceux de tous les cercles.';
      circleFilterField.hidden = false;
      circleHeader.hidden = false;
      statusFilter.append(new Option('En cours de traitement', 'en_cours'));
      statusFilter.append(new Option('Transmis', 'transmis'));
      statusFilter.append(new Option('Validé', 'valide'));
      statusFilter.append(new Option('Rejeté', 'rejete'));
      try {
        await chargerCercles();
      } catch (error) {
        console.error('Échec du chargement des cercles pour les rapports.', error);
        toast('error', 'La liste des cercles n’a pas pu être chargée.');
      }
    } else {
      newReportLink.hidden = false;
      statusFilter.append(new Option('Brouillon', 'brouillon'));
      statusFilter.append(new Option('Transmis', 'transmis'));
      statusFilter.append(new Option('En cours de traitement', 'en_cours'));
      statusFilter.append(new Option('Validé', 'valide'));
      statusFilter.append(new Option('Rejeté', 'rejete'));
      emptyMessage.textContent = 'Créez un rapport ou modifiez un brouillon ou un rapport rejeté.';
    }
    await chargerRapports();
  } catch (error) {
    console.error('Impossible d’initialiser la liste des rapports.', error);
    errorElement.textContent = 'La page des rapports est momentanément indisponible.';
    errorElement.hidden = false;
  } finally {
    hideLoader();
  }
}

initialiserPage();

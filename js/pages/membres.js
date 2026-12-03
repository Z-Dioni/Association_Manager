import {
  estErreurAccesMembre,
  listCerclesPourSelect,
  listMembres,
  listMembresPourExport,
  modifierStatutMembre,
  PAGE_SIZE,
} from '../api/membres.js';
import { initialiserPageProtegee } from './protected-page.js';
import { exportMembresExcel, exportMembresPDF } from '../export.js';
import {
  confirmDialog,
  hideLoader,
  renderPagination,
  showLoader,
  statusBadge,
  toast,
} from '../ui.js';

const searchInput = document.querySelector('#recherche-membres');
const statusFilter = document.querySelector('#filtre-statut-membre');
const circleFilter = document.querySelector('#filtre-cercle-membre');
const circleFilterField = document.querySelector('#champ-filtre-cercle');
const errorElement = document.querySelector('#erreur-membres');
const infoElement = document.querySelector('#message-liste');
const tableElement = document.querySelector('#table-membres');
const rowsElement = document.querySelector('#lignes-membres');
const emptyElement = document.querySelector('#membres-vides');
const paginationElement = document.querySelector('#pagination-membres');
const pdfButton = document.querySelector('#exporter-pdf');
const excelButton = document.querySelector('#exporter-excel');

let profile;
let currentPage = 1;
let debounceTimer;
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

function createAvatar(membre) {
  if (!membre.photo_url) {
    const placeholder = document.createElement('span');
    placeholder.className = 'member-photo-placeholder';
    placeholder.setAttribute('aria-label', 'Aucune photo');
    placeholder.textContent = '—';
    return placeholder;
  }
  const image = document.createElement('img');
  image.className = 'member-photo';
  image.src = membre.photo_url;
  image.alt = `Photo de ${membre.prenom} ${membre.nom}`;
  image.loading = 'lazy';
  image.addEventListener('error', () => {
    const placeholder = document.createElement('span');
    placeholder.className = 'member-photo-placeholder';
    placeholder.setAttribute('aria-label', 'Photo indisponible');
    placeholder.textContent = '—';
    image.replaceWith(placeholder);
  }, { once: true });
  return image;
}

function renderMemberRow(membre) {
  const row = document.createElement('tr');
  const photoCell = document.createElement('td');
  photoCell.dataset.label = 'Photo';
  photoCell.append(createAvatar(membre));

  const nameCell = document.createElement('td');
  nameCell.dataset.label = 'Nom complet';
  const nameLink = document.createElement('a');
  nameLink.href = `./membre.html?id=${encodeURIComponent(membre.id)}`;
  nameLink.textContent = `${membre.prenom} ${membre.nom}`;
  nameCell.append(nameLink);

  const circleName = membre.cercle?.nom || '—';
  const actionsCell = document.createElement('td');
  actionsCell.dataset.label = 'Actions';
  const actions = document.createElement('div');
  actions.className = 'table-actions';
  actions.append(
    createButton('Voir', 'button button--small', () => {
      window.location.assign(`./membre.html?id=${encodeURIComponent(membre.id)}`);
    }),
    createButton('Modifier', 'button button--small', () => {
      window.location.assign(`./membre-form.html?id=${encodeURIComponent(membre.id)}`);
    }),
    createButton(
      membre.statut === 'actif' ? 'Désactiver' : 'Réactiver',
      `button button--small ${membre.statut === 'actif' ? 'button--danger' : 'button--secondary'}`,
      (event) => changerStatut(membre, event.currentTarget),
    ),
  );
  actionsCell.append(actions);

  row.append(
    photoCell,
    createCell('Code', membre.code_membre),
    nameCell,
    createCell('Sexe', membre.sexe === 'M' ? 'Masculin' : membre.sexe === 'F' ? 'Féminin' : '—'),
    createCell('Téléphone', membre.telephone),
    createCell('Cercle', circleName),
  );
  const statusCell = document.createElement('td');
  statusCell.dataset.label = 'Statut';
  statusCell.append(statusBadge('membre', membre.statut));
  row.append(statusCell, actionsCell);
  return row;
}

function optionsFiltres() {
  return {
    page: currentPage,
    pageSize: PAGE_SIZE,
    search: searchInput.value,
    status: statusFilter.value,
    circleId: profile?.role === 'admin' ? circleFilter.value : '',
  };
}

async function chargerMembres() {
  const requestId = ++loadSequence;
  showLoader('Chargement des membres…');
  errorElement.hidden = true;
  try {
    let result = await listMembres(optionsFiltres());
    const lastPage = Math.max(1, Math.ceil(result.count / PAGE_SIZE));
    if (currentPage > lastPage) {
      currentPage = lastPage;
      result = await listMembres(optionsFiltres());
    }
    if (requestId !== loadSequence) {
      return;
    }

    rowsElement.replaceChildren(...result.data.map(renderMemberRow));
    const hasResults = result.data.length > 0;
    tableElement.hidden = !hasResults;
    emptyElement.hidden = hasResults;
    renderPagination(paginationElement, {
      page: currentPage,
      pageSize: PAGE_SIZE,
      count: result.count,
      onPageChange: (page) => {
        currentPage = page;
        chargerMembres();
      },
    });
  } catch (error) {
    if (requestId !== loadSequence) {
      return;
    }
    console.error('Échec du chargement des membres.', error);
    rowsElement.replaceChildren();
    tableElement.hidden = true;
    emptyElement.hidden = true;
    paginationElement.hidden = true;
    errorElement.textContent = estErreurAccesMembre(error)
      ? 'Accès refusé : votre compte ne peut pas consulter ces membres.'
      : 'Impossible de charger les membres. Veuillez réessayer.';
    errorElement.hidden = false;
  } finally {
    if (requestId === loadSequence) {
      hideLoader();
    }
  }
}

async function chargerCercles() {
  const cercles = await listCerclesPourSelect();
  for (const cercle of cercles) {
    const option = document.createElement('option');
    option.value = cercle.id;
    option.textContent = cercle.nom;
    circleFilter.append(option);
  }
}

async function changerStatut(membre, button) {
  const prochainStatut = membre.statut === 'actif' ? 'inactif' : 'actif';
  const action = prochainStatut === 'inactif' ? 'désactiver' : 'réactiver';
  if (!await confirmDialog(`Voulez-vous ${action} le membre ${membre.prenom} ${membre.nom} ?`)) {
    return;
  }
  button.disabled = true;
  showLoader(`${prochainStatut === 'actif' ? 'Réactivation' : 'Désactivation'} du membre…`);
  try {
    await modifierStatutMembre(membre.id, prochainStatut);
    toast('success', `Le membre a été ${prochainStatut === 'actif' ? 'réactivé' : 'désactivé'}.`);
    await chargerMembres();
  } catch (error) {
    console.error('Échec de la modification du statut du membre.', error);
    if (estErreurAccesMembre(error)) {
      window.location.assign('./membres.html?erreur=acces-refuse');
      return;
    }
    toast('error', 'Impossible de modifier le statut du membre. Veuillez réessayer.');
    button.disabled = false;
  } finally {
    hideLoader();
  }
}

async function exporter(format, button) {
  button.disabled = true;
  showLoader(`Préparation de l’export ${format.toUpperCase()}…`);
  try {
    const membres = await listMembresPourExport({
      ...optionsFiltres(),
      onProgress: (loaded, total) => {
        showLoader(`Chargement des membres à exporter… ${loaded} / ${total}`);
      },
    });
    if (!membres.length) {
      toast('warning', 'Aucun membre ne correspond aux filtres à exporter.');
      return;
    }
    showLoader(`Génération du fichier ${format.toUpperCase()}…`);
    if (format === 'pdf') {
      exportMembresPDF(membres, 'Liste des membres');
    } else {
      exportMembresExcel(membres);
    }
    toast('success', `Export ${format.toUpperCase()} prêt (${membres.length} membre(s)).`);
  } catch (error) {
    console.error(`Échec de l’export ${format.toUpperCase()} des membres.`, error);
    toast('error', error instanceof Error && error.message.startsWith('L’export')
      ? error.message
      : 'Impossible de préparer l’export. Veuillez réessayer.');
  } finally {
    button.disabled = false;
    hideLoader();
  }
}

function afficherMessageRetour() {
  const params = new URLSearchParams(window.location.search);
  if (params.get('erreur') === 'acces-refuse') {
    infoElement.textContent = 'Accès refusé : votre compte ne peut pas consulter ou modifier ce membre.';
    infoElement.hidden = false;
    toast('error', infoElement.textContent);
    window.history.replaceState(null, '', './membres.html');
  }
}

document.querySelector('#filtres-membres').addEventListener('submit', (event) => {
  event.preventDefault();
  window.clearTimeout(debounceTimer);
  currentPage = 1;
  chargerMembres();
});

searchInput.addEventListener('input', () => {
  window.clearTimeout(debounceTimer);
  debounceTimer = window.setTimeout(() => {
    currentPage = 1;
    chargerMembres();
  }, 300);
});

statusFilter.addEventListener('change', () => {
  currentPage = 1;
  chargerMembres();
});

circleFilter.addEventListener('change', () => {
  currentPage = 1;
  chargerMembres();
});

document.querySelector('#filtres-membres').addEventListener('reset', () => {
  window.setTimeout(() => {
    currentPage = 1;
    chargerMembres();
  });
});

pdfButton.addEventListener('click', () => exporter('pdf', pdfButton));
excelButton.addEventListener('click', () => exporter('excel', excelButton));

async function initialiserPage() {
  showLoader('Vérification des accès…');
  try {
    profile = await initialiserPageProtegee('membres', ['admin', 'agent']);
    if (!profile) {
      return;
    }
    afficherMessageRetour();
    if (profile.role === 'admin') {
      circleFilterField.hidden = false;
      try {
        await chargerCercles();
      } catch (error) {
        console.error('Échec du chargement des cercles pour le filtre des membres.', error);
        toast('error', 'La liste des cercles n’a pas pu être chargée.');
      }
    }
    await chargerMembres();
  } catch (error) {
    console.error('Impossible d’initialiser la liste des membres.', error);
    errorElement.textContent = 'La page des membres est momentanément indisponible.';
    errorElement.hidden = false;
  } finally {
    hideLoader();
  }
}

initialiserPage();

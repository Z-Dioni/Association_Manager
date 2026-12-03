import {
  createCercle,
  listCercles,
  PAGE_SIZE,
  setCercleStatut,
  updateCercle,
} from '../api/cercles.js';
import { initialiserPageProtegee } from './protected-page.js';
import { confirmDialog, hideLoader, renderPagination, showLoader, statusBadge, toast } from '../ui.js';

const form = document.querySelector('#form-cercle');
const modal = document.querySelector('#modal-cercle');
const nameInput = document.querySelector('#cercle-nom');
const codeInput = document.querySelector('#cercle-code');
const submitButton = document.querySelector('#enregistrer-cercle');
const formError = document.querySelector('#erreur-formulaire-cercle');
const searchInput = document.querySelector('#recherche-cercles');
const statusFilter = document.querySelector('#filtre-statut');
const errorElement = document.querySelector('#erreur-liste');
const tableElement = document.querySelector('#table-cercles');
const rowsElement = document.querySelector('#lignes-cercles');
const emptyElement = document.querySelector('#cercles-vides');
const paginationElement = document.querySelector('#pagination-cercles');
const countFormat = new Intl.NumberFormat('fr-FR');

let profile;
let currentPage = 1;
let debounceTimer;
let loadSequence = 0;

function createCell(label, text) {
  const cell = document.createElement('td');
  cell.dataset.label = label;
  cell.textContent = text;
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

function renderCircleRow(circle) {
  const row = document.createElement('tr');
  const nameCell = document.createElement('td');
  nameCell.dataset.label = 'Nom';
  const nameLink = document.createElement('a');
  nameLink.href = `./cercle.html?id=${encodeURIComponent(circle.id)}`;
  nameLink.textContent = circle.nom;
  nameCell.append(nameLink);

  const managerCell = document.createElement('td');
  managerCell.dataset.label = 'Responsable';
  const managerName = document.createElement('span');
  managerName.textContent = circle.responsable_nom || '—';
  managerCell.append(managerName);
  if (circle.responsable_telephone) {
    const phone = document.createElement('small');
    phone.className = 'table-secondary-text';
    phone.textContent = circle.responsable_telephone;
    managerCell.append(phone);
  }

  const statusCell = document.createElement('td');
  statusCell.dataset.label = 'Statut';
  statusCell.append(statusBadge('cercle', circle.statut));

  const actionsCell = document.createElement('td');
  actionsCell.dataset.label = 'Actions';
  const actions = document.createElement('div');
  actions.className = 'table-actions';
  actions.append(
    createButton('Modifier', 'button button--small', () => openCircleForm(circle)),
    createButton(
      circle.statut === 'actif' ? 'Désactiver' : 'Activer',
      `button button--small ${circle.statut === 'actif' ? 'button--danger' : 'button--secondary'}`,
      () => toggleCircleStatus(circle),
    ),
  );
  actionsCell.append(actions);

  row.append(
    nameCell,
    createCell('Code', circle.code),
    createCell('Localité', circle.localite || '—'),
    managerCell,
    createCell('Membres', countFormat.format(circle.nombreMembres)),
    statusCell,
    actionsCell,
  );
  return row;
}

async function loadCircles() {
  const requestId = ++loadSequence;
  showLoader('Chargement des cercles…');
  errorElement.hidden = true;
  try {
    let result = await listCercles({
      page: currentPage,
      pageSize: PAGE_SIZE,
      search: searchInput.value,
      status: statusFilter.value,
    });
    const lastPage = Math.max(1, Math.ceil(result.count / PAGE_SIZE));
    if (currentPage > lastPage) {
      currentPage = lastPage;
      result = await listCercles({
        page: currentPage,
        pageSize: PAGE_SIZE,
        search: searchInput.value,
        status: statusFilter.value,
      });
    }
    if (requestId !== loadSequence) {
      return;
    }

    rowsElement.replaceChildren(...result.data.map(renderCircleRow));
    const hasResults = result.data.length > 0;
    tableElement.hidden = !hasResults;
    emptyElement.hidden = hasResults;
    renderPagination(paginationElement, {
      page: currentPage,
      pageSize: PAGE_SIZE,
      count: result.count,
      onPageChange: (page) => {
        currentPage = page;
        loadCircles();
      },
    });
  } catch (error) {
    if (requestId !== loadSequence) {
      return;
    }
    console.error('Échec du chargement des cercles.', error);
    rowsElement.replaceChildren();
    tableElement.hidden = true;
    emptyElement.hidden = true;
    paginationElement.hidden = true;
    errorElement.textContent = 'Impossible de charger les cercles. Veuillez réessayer.';
    errorElement.hidden = false;
  } finally {
    if (requestId === loadSequence) {
      hideLoader();
    }
  }
}

function resetCircleForm() {
  form.reset();
  document.querySelector('#cercle-id').value = '';
  document.querySelector('#cercle-statut').value = 'actif';
  formError.hidden = true;
  nameInput.setCustomValidity('');
  codeInput.setCustomValidity('');
}

function openCircleForm(circle = null) {
  resetCircleForm();
  const isEditing = Boolean(circle);
  document.querySelector('#titre-modal-cercle').textContent = isEditing
    ? 'Modifier le cercle'
    : 'Ajouter un cercle';

  if (circle) {
    document.querySelector('#cercle-id').value = circle.id;
    nameInput.value = circle.nom ?? '';
    codeInput.value = circle.code ?? '';
    document.querySelector('#cercle-localite').value = circle.localite ?? '';
    document.querySelector('#cercle-adresse').value = circle.adresse ?? '';
    document.querySelector('#responsable-nom').value = circle.responsable_nom ?? '';
    document.querySelector('#responsable-telephone').value = circle.responsable_telephone ?? '';
    document.querySelector('#cercle-statut').value = circle.statut;
  }

  modal.showModal();
  nameInput.focus();
}

async function toggleCircleStatus(circle) {
  const nextStatus = circle.statut === 'actif' ? 'inactif' : 'actif';
  const action = nextStatus === 'inactif' ? 'désactiver' : 'activer';
  const confirmation = await confirmDialog(
    `Voulez-vous ${action} le cercle « ${circle.nom} » ?`,
  );
  if (!confirmation) {
    return;
  }

  showLoader(`${nextStatus === 'actif' ? 'Activation' : 'Désactivation'} du cercle…`);
  try {
    await setCercleStatut(circle.id, nextStatus);
    toast('success', `Le cercle « ${circle.nom} » a été ${nextStatus === 'actif' ? 'activé' : 'désactivé'}.`);
    await loadCircles();
  } catch (error) {
    console.error('Échec du changement de statut du cercle.', error);
    toast('error', 'Impossible de modifier le statut du cercle. Veuillez réessayer.');
  } finally {
    hideLoader();
  }
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  formError.hidden = true;
  nameInput.setCustomValidity(nameInput.value.trim() ? '' : 'Le nom du cercle est obligatoire.');
  codeInput.setCustomValidity(codeInput.value.trim() ? '' : 'Le code du cercle est obligatoire.');
  if (!form.reportValidity()) {
    return;
  }

  const circleId = document.querySelector('#cercle-id').value;
  const circle = {
    nom: nameInput.value.trim(),
    code: codeInput.value.trim(),
    localite: document.querySelector('#cercle-localite').value,
    adresse: document.querySelector('#cercle-adresse').value,
    responsable_nom: document.querySelector('#responsable-nom').value,
    responsable_telephone: document.querySelector('#responsable-telephone').value,
    statut: document.querySelector('#cercle-statut').value,
  };

  submitButton.disabled = true;
  submitButton.textContent = 'Enregistrement…';
  try {
    if (circleId) {
      await updateCercle(circleId, circle);
      toast('success', 'Le cercle a été modifié.');
    } else {
      await createCercle(circle);
      toast('success', 'Le cercle a été créé.');
    }
    modal.close();
    currentPage = 1;
    await loadCircles();
  } catch (error) {
    console.error('Échec de l’enregistrement du cercle.', error);
    formError.textContent = error?.code === 'CIRCLE_CODE_DUPLICATE'
      ? 'Ce code de cercle existe déjà. Choisissez un code unique.'
      : 'Impossible d’enregistrer le cercle. Vérifiez les informations et réessayez.';
    formError.hidden = false;
  } finally {
    submitButton.disabled = false;
    submitButton.textContent = 'Enregistrer';
  }
});

document.querySelector('#ajouter-cercle').addEventListener('click', () => openCircleForm());
document.querySelector('#annuler-cercle').addEventListener('click', () => modal.close());
document.querySelector('#filtres-cercles').addEventListener('submit', (event) => {
  event.preventDefault();
  window.clearTimeout(debounceTimer);
  currentPage = 1;
  loadCircles();
});
searchInput.addEventListener('input', () => {
  window.clearTimeout(debounceTimer);
  debounceTimer = window.setTimeout(() => {
    currentPage = 1;
    loadCircles();
  }, 300);
});
statusFilter.addEventListener('change', () => {
  currentPage = 1;
  loadCircles();
});
document.querySelector('#filtres-cercles').addEventListener('reset', () => {
  window.setTimeout(() => {
    currentPage = 1;
    loadCircles();
  });
});

async function initialiserPage() {
  showLoader('Vérification des accès…');
  try {
    profile = await initialiserPageProtegee('cercles', ['admin']);
    if (profile) {
      await loadCircles();
    }
  } catch (error) {
    console.error('Impossible d’initialiser la liste des cercles.', error);
    errorElement.textContent = 'La page des cercles est momentanément indisponible.';
    errorElement.hidden = false;
  } finally {
    hideLoader();
  }
}

initialiserPage();

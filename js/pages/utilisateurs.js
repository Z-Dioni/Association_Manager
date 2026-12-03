import {
  creerAgent,
  envoyerLienReinitialisationUtilisateur,
  listCerclesPourAffectation,
  listUtilisateurs,
  PAGE_SIZE,
  updateUtilisateur,
} from '../api/utilisateurs.js';
import { initialiserPageProtegee } from './protected-page.js';
import {
  confirmDialog,
  hideLoader,
  renderPagination,
  showLoader,
  statusBadge,
  toast,
} from '../ui.js';

const form = document.querySelector('#form-utilisateur');
const modal = document.querySelector('#modal-utilisateur');
const errorElement = document.querySelector('#erreur-liste-utilisateurs');
const circleErrorElement = document.querySelector('#erreur-cercles-utilisateurs');
const formError = document.querySelector('#erreur-formulaire-utilisateur');
const rowsElement = document.querySelector('#lignes-utilisateurs');
const tableElement = document.querySelector('#table-utilisateurs');
const emptyElement = document.querySelector('#utilisateurs-vides');
const paginationElement = document.querySelector('#pagination-utilisateurs');
const searchInput = document.querySelector('#recherche-utilisateurs');
const roleFilter = document.querySelector('#filtre-role-utilisateurs');
const statusFilter = document.querySelector('#filtre-statut-utilisateurs');
const circleFilter = document.querySelector('#filtre-cercle-utilisateurs');
const circleInput = document.querySelector('#utilisateur-cercle');
const roleInput = document.querySelector('#utilisateur-role');
const statusInput = document.querySelector('#utilisateur-statut');
const temporaryPasswordInput = document.querySelector('#mot-de-passe-temporaire');
const submitButton = document.querySelector('#enregistrer-utilisateur');
const guideElement = document.querySelector('#guide-agent-manuel');

let profile;
let currentPage = 1;
let debounceTimer;
let loadSequence = 0;
let circlesAvailable = false;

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

function renderUserRow(user) {
  const row = document.createElement('tr');
  const roleLabel = user.role === 'admin' ? 'Administrateur' : 'Agent';
  const circleName = user.cercle?.nom || '—';

  const statusCell = document.createElement('td');
  statusCell.dataset.label = 'Statut';
  statusCell.append(statusBadge('membre', user.statut));

  const actionsCell = document.createElement('td');
  actionsCell.dataset.label = 'Actions';
  const actions = document.createElement('div');
  actions.className = 'table-actions';
  const editButton = createButton(
    'Modifier',
    'button button--small',
    () => openUserForm(user),
  );
  editButton.disabled = !circlesAvailable;
  actions.append(
    editButton,
    createButton(
      'Réinitialiser le mot de passe',
      'button button--small button--secondary',
      () => sendPasswordReset(user),
    ),
  );
  actionsCell.append(actions);

  row.append(
    createCell('Nom', user.nom),
    createCell('Prénom', user.prenom),
    createCell('E-mail', user.email),
    createCell('Téléphone', user.telephone),
    createCell('Rôle', roleLabel),
    createCell('Cercle', circleName),
    statusCell,
    createCell('Date de création', 'Non disponible'),
    actionsCell,
  );
  return row;
}

function populateCircleSelects(circles) {
  for (const select of [circleFilter, circleInput]) {
    const firstOption = select.querySelector('option');
    select.replaceChildren(firstOption);
    for (const circle of circles) {
      const option = document.createElement('option');
      option.value = circle.id;
      option.textContent = `${circle.nom}${circle.code ? ` (${circle.code})` : ''}${circle.statut === 'inactif' ? ' — inactif' : ''}`;
      select.append(option);
    }
  }
  circlesAvailable = true;
}

async function loadUsers() {
  const requestId = ++loadSequence;
  showLoader('Chargement des utilisateurs…');
  errorElement.hidden = true;
  try {
    let result = await listUtilisateurs({
      page: currentPage,
      pageSize: PAGE_SIZE,
      search: searchInput.value,
      role: roleFilter.value,
      status: statusFilter.value,
      circleId: circleFilter.value,
    });
    const lastPage = Math.max(1, Math.ceil(result.count / PAGE_SIZE));
    if (currentPage > lastPage) {
      currentPage = lastPage;
      result = await listUtilisateurs({
        page: currentPage,
        pageSize: PAGE_SIZE,
        search: searchInput.value,
        role: roleFilter.value,
        status: statusFilter.value,
        circleId: circleFilter.value,
      });
    }
    if (requestId !== loadSequence) {
      return;
    }

    rowsElement.replaceChildren(...result.data.map(renderUserRow));
    const hasResults = result.data.length > 0;
    tableElement.hidden = !hasResults;
    emptyElement.hidden = hasResults;
    renderPagination(paginationElement, {
      page: currentPage,
      pageSize: PAGE_SIZE,
      count: result.count,
      onPageChange: (page) => {
        currentPage = page;
        loadUsers();
      },
    });
  } catch (error) {
    if (requestId !== loadSequence) {
      return;
    }
    console.error('Échec du chargement des utilisateurs.', error);
    rowsElement.replaceChildren();
    tableElement.hidden = true;
    emptyElement.hidden = true;
    paginationElement.hidden = true;
    errorElement.textContent = 'Impossible de charger les utilisateurs. Vérifiez vos accès et réessayez.';
    errorElement.hidden = false;
  } finally {
    if (requestId === loadSequence) {
      hideLoader();
    }
  }
}

function resetForm() {
  form.reset();
  document.querySelector('#utilisateur-id').value = '';
  formError.hidden = true;
  guideElement.hidden = true;
  circleInput.setCustomValidity('');
}

function openUserForm(user = null) {
  if (!circlesAvailable) {
    toast('error', 'Impossible de modifier les utilisateurs sans charger la liste des cercles.');
    return;
  }

  resetForm();
  const isEditing = Boolean(user);
  const ownAccount = isEditing && user.id === profile.id;

  document.querySelector('#titre-modal-utilisateur').textContent = isEditing
    ? 'Modifier l’utilisateur'
    : 'Créer un agent';
  document.querySelector('#champ-email-creation').hidden = isEditing;
  document.querySelector('#champ-mot-de-passe-temporaire').hidden = isEditing;
  document.querySelector('#champ-email-edition').hidden = !isEditing;
  document.querySelector('#champs-role-statut').hidden = !isEditing;
  document.querySelector('#aide-desactivation-admin').hidden = !ownAccount;
  document.querySelector('#utilisateur-email').required = !isEditing;
  temporaryPasswordInput.required = !isEditing;
  circleInput.required = !isEditing;
  document.querySelector('#cercle-obligatoire').hidden = isEditing;
  submitButton.textContent = isEditing ? 'Enregistrer' : 'Créer l’agent';

  if (user) {
    document.querySelector('#utilisateur-id').value = user.id;
    document.querySelector('#utilisateur-email-lecture').value = user.email ?? '';
    document.querySelector('#utilisateur-nom').value = user.nom ?? '';
    document.querySelector('#utilisateur-prenom').value = user.prenom ?? '';
    document.querySelector('#utilisateur-telephone').value = user.telephone ?? '';
    circleInput.value = user.cercle_id ?? '';
    roleInput.value = user.role;
    statusInput.value = user.statut;
    const inactiveOption = statusInput.querySelector('option[value="inactif"]');
    inactiveOption.disabled = ownAccount;
  } else {
    document.querySelector('#utilisateur-email').value = '';
    document.querySelector('#utilisateur-nom').value = '';
    document.querySelector('#utilisateur-prenom').value = '';
    document.querySelector('#utilisateur-telephone').value = '';
    circleInput.value = '';
    statusInput.querySelector('option[value="inactif"]').disabled = false;
  }

  modal.showModal();
  (isEditing ? document.querySelector('#utilisateur-nom') : document.querySelector('#utilisateur-email')).focus();
}

async function sendPasswordReset(user) {
  const confirmed = await confirmDialog(
    `Envoyer un lien de réinitialisation à ${user.email} ?`,
  );
  if (!confirmed) {
    return;
  }

  showLoader('Envoi du lien de réinitialisation…');
  try {
    await envoyerLienReinitialisationUtilisateur(user.email);
    toast('success', `Le lien de réinitialisation a été envoyé à ${user.email}.`);
  } catch (error) {
    console.error('Échec de l’envoi du lien de réinitialisation.', error);
    toast('error', 'Impossible d’envoyer le lien. Vérifiez l’adresse e-mail et réessayez.');
  } finally {
    hideLoader();
  }
}

function messageErreurEnregistrement(error) {
  if (error?.code === 'AGENT_FUNCTION_NOT_DEPLOYED') {
    guideElement.hidden = false;
    return 'La création automatisée des agents n’est pas encore disponible.';
  }
  if (error?.code === 'SELF_DEACTIVATION') {
    return 'Vous ne pouvez pas désactiver votre propre compte.';
  }
  if (error?.code === 'ACTIVE_AGENT_REQUIRES_CIRCLE') {
    return 'Un agent actif doit être affecté à un cercle.';
  }
  if (error instanceof TypeError) {
    return error.message;
  }
  if (error?.code === 'AGENT_CREATION_FAILED') {
    return 'La fonction de création n’a pas pu créer cet agent. Vérifiez les informations et réessayez.';
  }
  if (error?.code === 'AGENT_EMAIL_ALREADY_EXISTS') {
    return 'Cette adresse e-mail est déjà utilisée.';
  }
  if (error?.code === 'AGENT_FUNCTION_INVALID_INPUT') {
    return 'Les informations fournies ne sont pas valides. Vérifiez le mot de passe temporaire et le cercle.';
  }
  if (error?.code === 'AGENT_FUNCTION_FORBIDDEN') {
    return 'Votre compte ne dispose plus des droits nécessaires pour créer un agent.';
  }
  return 'Impossible d’enregistrer l’utilisateur. Vérifiez les informations et réessayez.';
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  formError.hidden = true;
  guideElement.hidden = true;

  const userId = document.querySelector('#utilisateur-id').value;
  const isEditing = Boolean(userId);
  const role = isEditing ? roleInput.value : 'agent';
  const status = isEditing ? statusInput.value : 'actif';
  const circleRequired = !isEditing || (role === 'agent' && status === 'actif');
  circleInput.setCustomValidity(
    circleRequired && !circleInput.value
      ? 'Un agent actif doit être affecté à un cercle.'
      : '',
  );
  if (!form.reportValidity()) {
    return;
  }

  submitButton.disabled = true;
  submitButton.textContent = isEditing ? 'Enregistrement…' : 'Création…';
  try {
    if (isEditing) {
      await updateUtilisateur(userId, {
        nom: document.querySelector('#utilisateur-nom').value,
        prenom: document.querySelector('#utilisateur-prenom').value,
        telephone: document.querySelector('#utilisateur-telephone').value,
        cercle_id: circleInput.value,
        role,
        statut: status,
      }, profile.id);
      toast('success', 'L’utilisateur a été modifié.');
    } else {
      await creerAgent({
        email: document.querySelector('#utilisateur-email').value,
        nom: document.querySelector('#utilisateur-nom').value,
        prenom: document.querySelector('#utilisateur-prenom').value,
        telephone: document.querySelector('#utilisateur-telephone').value,
        cercle_id: circleInput.value,
        mot_de_passe_temporaire: temporaryPasswordInput.value,
      });
      toast('success', 'La demande de création de l’agent a été envoyée.');
    }
    modal.close();
    currentPage = 1;
    await loadUsers();
  } catch (error) {
    console.error('Échec de l’enregistrement de l’utilisateur.', error);
    formError.textContent = messageErreurEnregistrement(error);
    formError.hidden = false;
  } finally {
    if (!isEditing) {
      temporaryPasswordInput.value = '';
    }
    submitButton.disabled = false;
    submitButton.textContent = isEditing ? 'Enregistrer' : 'Créer l’agent';
  }
});

modal.addEventListener('close', () => {
  temporaryPasswordInput.value = '';
});
document.querySelector('#ajouter-agent').addEventListener('click', () => openUserForm());
document.querySelector('#annuler-utilisateur').addEventListener('click', () => modal.close());
document.querySelector('#filtres-utilisateurs').addEventListener('submit', (event) => {
  event.preventDefault();
  window.clearTimeout(debounceTimer);
  currentPage = 1;
  loadUsers();
});
searchInput.addEventListener('input', () => {
  window.clearTimeout(debounceTimer);
  debounceTimer = window.setTimeout(() => {
    currentPage = 1;
    loadUsers();
  }, 300);
});
for (const filter of [roleFilter, statusFilter, circleFilter]) {
  filter.addEventListener('change', () => {
    currentPage = 1;
    loadUsers();
  });
}
document.querySelector('#filtres-utilisateurs').addEventListener('reset', () => {
  window.setTimeout(() => {
    currentPage = 1;
    loadUsers();
  });
});

async function initialiserPage() {
  showLoader('Vérification des accès…');
  try {
    profile = await initialiserPageProtegee('utilisateurs', ['admin']);
    if (!profile) {
      return;
    }
    try {
      const circles = await listCerclesPourAffectation();
      populateCircleSelects(circles);
    } catch (error) {
      console.error('Impossible de charger les cercles pour les utilisateurs.', error);
      document.querySelector('#ajouter-agent').disabled = true;
      circleErrorElement.textContent = 'La liste des cercles est indisponible : la création et la modification des utilisateurs sont temporairement désactivées.';
      circleErrorElement.hidden = false;
    }
    await loadUsers();
  } catch (error) {
    console.error('Impossible d’initialiser la gestion des utilisateurs.', error);
    errorElement.textContent = 'La gestion des utilisateurs est momentanément indisponible.';
    errorElement.hidden = false;
  } finally {
    hideLoader();
  }
}

initialiserPage();

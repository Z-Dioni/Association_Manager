import {
  affecterAgent,
  getCercle,
  listAgentsAffectes,
  listMembresDuCercle,
  listRapportsDuCercle,
  PAGE_SIZE,
  searchAgents,
} from '../api/cercles.js';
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

const circleId = new URLSearchParams(window.location.search).get('id');
const circleName = document.querySelector('#cercle-nom');
const circleSubtitle = document.querySelector('#cercle-sous-titre');
const circleError = document.querySelector('#erreur-cercle');
const tabs = [...document.querySelectorAll('[role="tab"]')];
const panels = [...document.querySelectorAll('[role="tabpanel"]')];
const assignmentDialog = document.querySelector('#modal-affectation');
const assignmentSearch = document.querySelector('#recherche-agents');
const assignmentRows = document.querySelector('#lignes-agents-a-affecter');
const assignmentTable = document.querySelector('#table-agents-a-affecter');
const assignmentEmpty = document.querySelector('#agents-a-affecter-vides');
const assignmentError = document.querySelector('#erreur-affectation');
const assignmentLoading = document.querySelector('#chargement-agents');

const pagination = {
  membres: { page: 1, total: 0 },
  rapports: { page: 1, total: 0 },
  agents: { page: 1, total: 0 },
  candidats: { page: 1, total: 0 },
};

const loadSequence = {
  membres: 0,
  rapports: 0,
  agents: 0,
  candidats: 0,
};

let circle;
let candidateSearchTimer;

function createCell(label, text) {
  const cell = document.createElement('td');
  cell.dataset.label = label;
  cell.textContent = text || '—';
  return cell;
}

function createStatusCell(category, status, label = 'Statut') {
  const cell = document.createElement('td');
  cell.dataset.label = label;
  cell.append(statusBadge(category, status));
  return cell;
}

function displayError(element, message) {
  element.textContent = message;
  element.hidden = false;
}

function showPagination(elementId, key, onPageChange) {
  renderPagination(document.querySelector(elementId), {
    page: pagination[key].page,
    pageSize: PAGE_SIZE,
    count: pagination[key].total,
    onPageChange,
  });
}

function setTab(activeTab) {
  for (const tab of tabs) {
    const active = tab === activeTab;
    tab.setAttribute('aria-selected', String(active));
    tab.tabIndex = active ? 0 : -1;
    document.getElementById(tab.getAttribute('aria-controls')).hidden = !active;
  }
}

function disableDetailTabs() {
  for (const tab of tabs) {
    tab.disabled = true;
    document.getElementById(tab.getAttribute('aria-controls')).hidden = true;
  }
  document.querySelector('.circle-details').hidden = true;
}

function renderCircleDetails() {
  circleName.textContent = circle.nom;
  circleSubtitle.textContent = [circle.localite, circle.code].filter(Boolean).join(' · ');
  document.title = `${circle.nom} | Association Manager`;
  document.querySelector('#detail-code').textContent = circle.code || '—';
  document.querySelector('#detail-localite').textContent = circle.localite || '—';
  document.querySelector('#detail-adresse').textContent = circle.adresse || '—';
  document.querySelector('#detail-responsable').textContent = circle.responsable_nom || '—';
  document.querySelector('#detail-telephone').textContent = circle.responsable_telephone || '—';
  const statusElement = document.querySelector('#detail-statut');
  statusElement.replaceChildren(statusBadge('cercle', circle.statut));
}

async function loadMembers(page = pagination.membres.page) {
  const sequence = ++loadSequence.membres;
  const errorElement = document.querySelector('#erreur-membres-cercle');
  const table = document.querySelector('#table-membres-cercle');
  const empty = document.querySelector('#membres-cercle-vides');
  const rows = document.querySelector('#lignes-membres-cercle');
  errorElement.hidden = true;
  showLoader('Chargement des membres…');
  try {
    let result = await listMembresDuCercle(circle.id, { page, pageSize: PAGE_SIZE });
    const lastPage = Math.max(1, Math.ceil(result.count / PAGE_SIZE));
    if (page > lastPage) {
      page = lastPage;
      result = await listMembresDuCercle(circle.id, { page, pageSize: PAGE_SIZE });
    }
    if (sequence !== loadSequence.membres) {
      return;
    }
    pagination.membres = { page, total: result.count };

    rows.replaceChildren(...result.data.map((member) => {
      const row = document.createElement('tr');
      row.append(
        createCell('Code membre', member.code_membre),
        createCell('Nom', [member.prenom, member.nom].filter(Boolean).join(' ')),
        createCell('Téléphone', member.telephone),
        createStatusCell('membre', member.statut),
        createCell('Enregistré le', formatDate(member.date_enregistrement)),
      );
      return row;
    }));

    const hasMembers = result.data.length > 0;
    table.hidden = !hasMembers;
    empty.hidden = hasMembers;
    showPagination('#pagination-membres-cercle', 'membres', (nextPage) => loadMembers(nextPage));
  } catch (error) {
    if (sequence !== loadSequence.membres) {
      return;
    }
    console.error('Échec du chargement des membres du cercle.', error);
    table.hidden = true;
    empty.hidden = true;
    displayError(errorElement, 'Impossible de charger les membres de ce cercle.');
  } finally {
    if (sequence === loadSequence.membres) {
      hideLoader();
    }
  }
}

async function loadReports(page = pagination.rapports.page) {
  const sequence = ++loadSequence.rapports;
  const errorElement = document.querySelector('#erreur-rapports-cercle');
  const table = document.querySelector('#table-rapports-cercle');
  const empty = document.querySelector('#rapports-cercle-vides');
  const rows = document.querySelector('#lignes-rapports-cercle');
  errorElement.hidden = true;
  showLoader('Chargement des rapports…');
  try {
    let result = await listRapportsDuCercle(circle.id, { page, pageSize: PAGE_SIZE });
    const lastPage = Math.max(1, Math.ceil(result.count / PAGE_SIZE));
    if (page > lastPage) {
      page = lastPage;
      result = await listRapportsDuCercle(circle.id, { page, pageSize: PAGE_SIZE });
    }
    if (sequence !== loadSequence.rapports) {
      return;
    }
    pagination.rapports = { page, total: result.count };

    rows.replaceChildren(...result.data.map((report) => {
      const row = document.createElement('tr');
      row.append(
        createCell('Référence', report.reference),
        createCell('Titre', report.titre),
        createCell('Type', reportTypeLabel(report.type_rapport)),
        createCell('Date d’activité', formatDate(report.date_activite)),
        createStatusCell('rapport', report.statut),
      );
      return row;
    }));

    const hasReports = result.data.length > 0;
    table.hidden = !hasReports;
    empty.hidden = hasReports;
    showPagination('#pagination-rapports-cercle', 'rapports', (nextPage) => loadReports(nextPage));
  } catch (error) {
    if (sequence !== loadSequence.rapports) {
      return;
    }
    console.error('Échec du chargement des rapports du cercle.', error);
    table.hidden = true;
    empty.hidden = true;
    displayError(errorElement, 'Impossible de charger les rapports de ce cercle.');
  } finally {
    if (sequence === loadSequence.rapports) {
      hideLoader();
    }
  }
}

function reportTypeLabel(type) {
  const labels = {
    activite: 'Activité',
    reunion: 'Réunion',
    mensuel: 'Mensuel',
    annuel: 'Annuel',
    special: 'Spécial',
  };
  return labels[type] ?? type ?? '—';
}

function renderAgentRow(agent) {
  const row = document.createElement('tr');
  row.append(
    createCell('Nom', [agent.prenom, agent.nom].filter(Boolean).join(' ')),
    createCell('E-mail', agent.email),
    createCell('Téléphone', agent.telephone),
    createStatusCell('membre', agent.statut),
  );
  return row;
}

async function loadAssignedAgents(page = pagination.agents.page) {
  const sequence = ++loadSequence.agents;
  const errorElement = document.querySelector('#erreur-agents-cercle');
  const table = document.querySelector('#table-agents-cercle');
  const empty = document.querySelector('#agents-cercle-vides');
  const rows = document.querySelector('#lignes-agents-cercle');
  errorElement.hidden = true;
  showLoader('Chargement des agents…');
  try {
    let result = await listAgentsAffectes(circle.id, { page, pageSize: PAGE_SIZE });
    const lastPage = Math.max(1, Math.ceil(result.count / PAGE_SIZE));
    if (page > lastPage) {
      page = lastPage;
      result = await listAgentsAffectes(circle.id, { page, pageSize: PAGE_SIZE });
    }
    if (sequence !== loadSequence.agents) {
      return;
    }
    pagination.agents = { page, total: result.count };
    rows.replaceChildren(...result.data.map(renderAgentRow));

    const hasAgents = result.data.length > 0;
    table.hidden = !hasAgents;
    empty.hidden = hasAgents;
    showPagination('#pagination-agents-cercle', 'agents', (nextPage) => loadAssignedAgents(nextPage));
  } catch (error) {
    if (sequence !== loadSequence.agents) {
      return;
    }
    console.error('Échec du chargement des agents affectés.', error);
    table.hidden = true;
    empty.hidden = true;
    displayError(errorElement, 'Impossible de charger les agents affectés à ce cercle.');
  } finally {
    if (sequence === loadSequence.agents) {
      hideLoader();
    }
  }
}

function renderCandidateRow(agent) {
  const row = document.createElement('tr');
  const name = [agent.prenom, agent.nom].filter(Boolean).join(' ') || agent.email || 'Agent sans nom';
  const currentCircleName = agent.cercle?.nom || (agent.cercle_id ? 'Autre cercle' : 'Aucun');
  const actionCell = document.createElement('td');
  actionCell.dataset.label = 'Action';
  const assignButton = document.createElement('button');
  assignButton.type = 'button';
  assignButton.className = 'button button--small button--secondary';
  assignButton.textContent = agent.cercle_id === circle.id ? 'Déjà affecté' : 'Affecter';
  assignButton.disabled = agent.cercle_id === circle.id;
  assignButton.addEventListener('click', () => assignAgent(agent, assignButton));
  actionCell.append(assignButton);

  row.append(
    createCell('Agent', name),
    createCell('Cercle actuel', currentCircleName),
    createStatusCell('membre', agent.statut),
    actionCell,
  );
  return row;
}

async function loadAssignmentCandidates(page = pagination.candidats.page) {
  const sequence = ++loadSequence.candidats;
  assignmentError.hidden = true;
  assignmentLoading.hidden = false;
  assignmentTable.hidden = true;
  assignmentEmpty.hidden = true;
  document.querySelector('#pagination-agents-a-affecter').hidden = true;
  try {
    let result = await searchAgents({
      page,
      pageSize: PAGE_SIZE,
      search: assignmentSearch.value,
    });
    const lastPage = Math.max(1, Math.ceil(result.count / PAGE_SIZE));
    if (page > lastPage) {
      page = lastPage;
      result = await searchAgents({
        page,
        pageSize: PAGE_SIZE,
        search: assignmentSearch.value,
      });
    }
    if (sequence !== loadSequence.candidats) {
      return;
    }
    pagination.candidats = { page, total: result.count };
    assignmentRows.replaceChildren(...result.data.map(renderCandidateRow));

    const hasAgents = result.data.length > 0;
    assignmentTable.hidden = !hasAgents;
    assignmentEmpty.hidden = hasAgents;
    showPagination(
      '#pagination-agents-a-affecter',
      'candidats',
      (nextPage) => loadAssignmentCandidates(nextPage),
    );
  } catch (error) {
    if (sequence !== loadSequence.candidats) {
      return;
    }
    console.error('Échec de la recherche des agents.', error);
    assignmentTable.hidden = true;
    assignmentEmpty.hidden = true;
    document.querySelector('#pagination-agents-a-affecter').hidden = true;
    displayError(assignmentError, 'Impossible de rechercher les agents. Veuillez réessayer.');
  } finally {
    if (sequence === loadSequence.candidats) {
      assignmentLoading.hidden = true;
    }
  }
}

async function assignAgent(agent, button) {
  if (agent.cercle_id === circle.id) {
    return;
  }
  const agentName = [agent.prenom, agent.nom].filter(Boolean).join(' ') || agent.email;
  const moving = Boolean(agent.cercle_id);
  const confirmed = await confirmDialog(
    moving
      ? `Déplacer ${agentName} vers le cercle « ${circle.nom} » ?`
      : `Affecter ${agentName} au cercle « ${circle.nom} » ?`,
  );
  if (!confirmed) {
    return;
  }

  button.disabled = true;
  button.textContent = 'Affectation…';
  assignmentError.hidden = true;
  try {
    await affecterAgent(agent.id, circle.id);
    assignmentDialog.close();
    toast('success', `${agentName} a été affecté au cercle « ${circle.nom} ».`);
    await loadAssignedAgents(1);
  } catch (error) {
    console.error('Échec de l’affectation de l’agent.', error);
    displayError(assignmentError, 'Impossible d’affecter cet agent. Veuillez réessayer.');
    button.disabled = false;
    button.textContent = 'Affecter';
  }
}

async function initialiserPage() {
  showLoader('Chargement du cercle…');
  try {
    const profile = await initialiserPageProtegee('cercles', ['admin']);
    if (!profile) {
      return;
    }
    if (!circleId) {
      displayError(circleError, 'Identifiant de cercle manquant.');
      circleSubtitle.textContent = '';
      disableDetailTabs();
      return;
    }

    circle = await getCercle(circleId);
    if (!circle) {
      displayError(circleError, 'Cercle introuvable ou inaccessible.');
      circleSubtitle.textContent = '';
      disableDetailTabs();
      return;
    }
    renderCircleDetails();
    await loadMembers(1);
  } catch (error) {
    console.error('Échec du chargement du cercle.', error);
    displayError(circleError, 'Impossible de charger ce cercle. Veuillez réessayer.');
    if (!circle) {
      disableDetailTabs();
    }
  } finally {
    hideLoader();
  }
}

for (const tab of tabs) {
  tab.addEventListener('click', () => {
    setTab(tab);
    if (tab.id === 'onglet-membres') {
      loadMembers();
    } else if (tab.id === 'onglet-rapports') {
      loadReports();
    } else {
      loadAssignedAgents();
    }
  });
  tab.addEventListener('keydown', (event) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) {
      return;
    }
    event.preventDefault();
    const currentIndex = tabs.indexOf(tab);
    const nextIndex = event.key === 'Home'
      ? 0
      : event.key === 'End'
        ? tabs.length - 1
        : (currentIndex + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
    tabs[nextIndex].focus();
    tabs[nextIndex].click();
  });
}

document.querySelector('#ouvrir-affectation').addEventListener('click', () => {
  assignmentSearch.value = '';
  pagination.candidats = { page: 1, total: 0 };
  assignmentError.hidden = true;
  assignmentDialog.showModal();
  assignmentSearch.focus();
  loadAssignmentCandidates(1);
});
document.querySelector('#fermer-affectation').addEventListener('click', () => assignmentDialog.close());
assignmentSearch.addEventListener('input', () => {
  window.clearTimeout(candidateSearchTimer);
  candidateSearchTimer = window.setTimeout(() => {
    pagination.candidats.page = 1;
    loadAssignmentCandidates(1);
  }, 300);
});

initialiserPage();

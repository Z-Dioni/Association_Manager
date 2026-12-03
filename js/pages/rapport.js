import {
  estErreurAccesRapport,
  getRapport,
  listDocumentsRapport,
  obtenirUrlDocumentRapport,
  supprimerBrouillonRapport,
  traiterRapport,
} from '../api/rapports.js';
import { initialiserPageProtegee } from './protected-page.js';
import {
  confirmDialog,
  formatDate,
  hideLoader,
  showLoader,
  statusBadge,
  statusLabel,
  toast,
} from '../ui.js';

const errorElement = document.querySelector('#erreur-fiche-rapport');
const article = document.querySelector('#fiche-rapport');
const attachmentError = document.querySelector('#erreur-pieces-rapport');
const attachmentsList = document.querySelector('#liste-pieces-rapport');
const attachmentsEmpty = document.querySelector('#pieces-rapport-vides');
const adminActions = document.querySelector('#actions-admin-rapport');
const rejectDialog = document.querySelector('#modal-rejet-rapport');
const rejectForm = document.querySelector('#formulaire-rejet-rapport');
const rejectComment = document.querySelector('#commentaire-rejet-rapport');
const rejectError = document.querySelector('#erreur-rejet-rapport');

let profile;
let report;

function showAccessDenied() {
  window.location.assign('./rapports.html?erreur=acces-refuse');
}

function setValue(selector, value) {
  document.querySelector(selector).textContent = value || '—';
}

function createAttachment(documentReport) {
  const item = document.createElement('li');
  const link = document.createElement('a');
  link.href = '#';
  link.textContent = documentReport.nom_fichier;
  link.addEventListener('click', async (event) => {
    event.preventDefault();
    link.setAttribute('aria-busy', 'true');
    try {
      const url = await obtenirUrlDocumentRapport(
        documentReport.chemin_storage,
        documentReport.nom_fichier,
      );
      window.location.assign(url);
    } catch (error) {
      console.error('Échec du téléchargement de la pièce jointe du rapport.', error);
      if (estErreurAccesRapport(error)) {
        showAccessDenied();
        return;
      }
      toast('error', 'Impossible de télécharger cette pièce jointe. Veuillez réessayer.');
    } finally {
      link.removeAttribute('aria-busy');
    }
  });
  item.append(link);
  return item;
}

function renderReport(reportData) {
  const fullTitle = reportData.reference
    ? `${reportData.reference} — ${reportData.titre}`
    : reportData.titre;
  document.title = `${reportData.reference || 'Rapport'} | Association Manager`;
  document.querySelector('#titre-page-rapport').textContent = reportData.reference || 'Détail du rapport';
  document.querySelector('#sous-titre-rapport').textContent = reportData.titre;
  document.querySelector('#reference-rapport').textContent = reportData.reference || '—';
  document.querySelector('#titre-impression-rapport').textContent = fullTitle;
  document.querySelector('#badge-statut-rapport').replaceChildren(
    statusBadge('rapport', reportData.statut),
  );
  setValue('#detail-type-rapport', {
    activite: 'Activité',
    reunion: 'Réunion',
    mensuel: 'Mensuel',
    annuel: 'Annuel',
    special: 'Spécial',
  }[reportData.type_rapport] ?? reportData.type_rapport);
  setValue('#detail-cercle-rapport', reportData.cercle?.nom);
  setValue('#detail-date-activite', formatDate(reportData.date_activite));
  setValue('#detail-date-redaction', formatDate(reportData.date_redaction));
  setValue('#detail-date-transmission', formatDate(reportData.date_transmission));
  setValue('#detail-date-traitement', formatDate(reportData.date_traitement));
  document.querySelector('#contenu-rapport').textContent = reportData.contenu || 'Aucun contenu renseigné.';

  const rejection = document.querySelector('#observation-rejet-rapport');
  if (reportData.statut === 'rejete' && reportData.observation_admin) {
    document.querySelector('#texte-observation-admin').textContent = reportData.observation_admin;
    rejection.hidden = false;
  } else {
    rejection.hidden = true;
  }
}

function configureActions() {
  const editLink = document.querySelector('#modifier-rapport');
  const deleteButton = document.querySelector('#supprimer-brouillon-rapport');
  const markInProgress = document.querySelector('#marquer-en-cours');
  const validateButton = document.querySelector('#valider-rapport');
  const rejectButton = document.querySelector('#rejeter-rapport');

  editLink.hidden = true;
  deleteButton.hidden = true;
  adminActions.hidden = profile.role !== 'admin';
  markInProgress.hidden = true;
  validateButton.hidden = true;
  rejectButton.hidden = true;

  if (profile.role === 'agent') {
    if (['brouillon', 'rejete'].includes(report.statut)) {
      editLink.href = `./rapport-form.html?id=${encodeURIComponent(report.id)}`;
      editLink.hidden = false;
    }
    if (report.statut === 'brouillon') {
      deleteButton.hidden = false;
    }
    return;
  }

  if (report.statut === 'transmis') {
    document.querySelector('#aide-actions-admin-rapport').textContent =
      'Le rapport transmis doit être pris en charge avant de pouvoir être validé ou rejeté.';
    markInProgress.hidden = false;
  } else if (report.statut === 'en_cours') {
    document.querySelector('#aide-actions-admin-rapport').textContent =
      'Terminez le traitement en validant le rapport ou en demandant des corrections à son auteur.';
    validateButton.hidden = false;
    rejectButton.hidden = false;
  } else {
    document.querySelector('#aide-actions-admin-rapport').textContent =
      `Ce rapport est ${statusLabel('rapport', report.statut).toLowerCase()} et aucune action de traitement n’est disponible.`;
  }
}

async function loadAttachments() {
  attachmentError.hidden = true;
  try {
    const documents = await listDocumentsRapport(report.id);
    attachmentsList.replaceChildren(...documents.map(createAttachment));
    attachmentsList.hidden = documents.length === 0;
    attachmentsEmpty.hidden = documents.length > 0;
  } catch (error) {
    console.error('Échec du chargement des pièces jointes du rapport.', error);
    if (estErreurAccesRapport(error)) {
      showAccessDenied();
      return false;
    }
    attachmentError.textContent = 'Impossible de charger les pièces jointes.';
    attachmentError.hidden = false;
    attachmentsList.hidden = true;
    attachmentsEmpty.hidden = true;
  }
  return true;
}

async function loadReport() {
  const id = new URLSearchParams(window.location.search).get('id');
  if (!id) {
    showAccessDenied();
    return;
  }
  report = await getRapport(id);
  if (!report) {
    showAccessDenied();
    return;
  }
  renderReport(report);
  configureActions();
  const attachmentsLoaded = await loadAttachments();
  if (attachmentsLoaded) {
    article.hidden = false;
  }
}

async function applyAdminTransition(status, observationAdmin = '') {
  showLoader('Mise à jour du traitement…');
  try {
    await traiterRapport({
      id: report.id,
      statut: status,
      observationAdmin,
    });
    toast('success', status === 'en_cours'
      ? 'Le rapport est maintenant en cours de traitement.'
      : status === 'valide'
        ? 'Le rapport a été validé.'
        : 'Le rapport a été rejeté.');
    await loadReport();
  } catch (error) {
    console.error('Échec de la transition de statut du rapport.', error);
    if (estErreurAccesRapport(error)) {
      showAccessDenied();
      return;
    }
    toast('error', error?.message?.includes('transition')
      ? 'Le circuit du rapport a changé. Rechargez la fiche avant de continuer.'
      : 'Impossible de mettre à jour le statut du rapport. Veuillez réessayer.');
  } finally {
    hideLoader();
  }
}

async function deleteDraft() {
  if (!await confirmDialog(`Supprimer définitivement le brouillon « ${report.titre} » ?`)) {
    return;
  }
  showLoader('Suppression du brouillon…');
  try {
    await supprimerBrouillonRapport(report.id);
    toast('success', 'Le brouillon a été supprimé.');
    window.location.assign('./rapports.html');
  } catch (error) {
    console.error('Échec de la suppression du brouillon depuis sa fiche.', error);
    if (estErreurAccesRapport(error)) {
      showAccessDenied();
      return;
    }
    if (error?.code === 'REPORT_STORAGE_CLEANUP_FAILED') {
      window.location.assign('./rapports.html?erreur=fichiers');
      return;
    }
    toast('error', error?.code === 'REPORT_NOT_EDITABLE'
      ? 'Seuls les brouillons peuvent être supprimés.'
      : 'Impossible de supprimer ce brouillon. Veuillez réessayer.');
  } finally {
    hideLoader();
  }
}

document.querySelector('#imprimer-rapport').addEventListener('click', () => window.print());
document.querySelector('#marquer-en-cours').addEventListener('click', async () => {
  if (await confirmDialog('Marquer ce rapport comme étant en cours de traitement ?')) {
    await applyAdminTransition('en_cours');
  }
});
document.querySelector('#valider-rapport').addEventListener('click', async () => {
  if (await confirmDialog('Valider ce rapport ?')) {
    await applyAdminTransition('valide');
  }
});
document.querySelector('#rejeter-rapport').addEventListener('click', () => {
  rejectComment.value = '';
  rejectError.hidden = true;
  rejectDialog.showModal();
  rejectComment.focus();
});
document.querySelector('#annuler-rejet-rapport').addEventListener('click', () => rejectDialog.close());
document.querySelector('#supprimer-brouillon-rapport').addEventListener('click', deleteDraft);

rejectForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  rejectError.hidden = true;
  if (!rejectComment.value.trim()) {
    rejectError.textContent = 'Un commentaire est obligatoire pour rejeter le rapport.';
    rejectError.hidden = false;
    rejectComment.focus();
    return;
  }
  rejectDialog.close();
  await applyAdminTransition('rejete', rejectComment.value.trim());
});

async function initialize() {
  showLoader('Vérification des accès…');
  try {
    profile = await initialiserPageProtegee('rapports', ['admin', 'agent']);
    if (!profile) {
      return;
    }
    await loadReport();
  } catch (error) {
    console.error('Impossible de charger la fiche du rapport.', error);
    if (estErreurAccesRapport(error)) {
      showAccessDenied();
      return;
    }
    errorElement.textContent = 'Impossible de charger cette fiche. Veuillez réessayer.';
    errorElement.hidden = false;
  } finally {
    hideLoader();
  }
}

initialize();

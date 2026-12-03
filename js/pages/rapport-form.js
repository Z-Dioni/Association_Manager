import {
  ajouterDocumentRapport,
  creerRapportBrouillon,
  estErreurAccesRapport,
  getRapport,
  listDocumentsRapport,
  modifierRapportAgent,
  obtenirUrlDocumentRapport,
  supprimerDocumentRapport,
  transmettreRapport,
} from '../api/rapports.js';
import { validerDocumentRapport } from '../api/storage.js';
import { initialiserPageProtegee } from './protected-page.js';
import { confirmDialog, hideLoader, showLoader, toast } from '../ui.js';

const form = document.querySelector('#formulaire-rapport');
const idInput = document.querySelector('#rapport-id');
const titleInput = document.querySelector('#rapport-titre');
const typeInput = document.querySelector('#rapport-type');
const dateInput = document.querySelector('#rapport-date-activite');
const contentInput = document.querySelector('#rapport-contenu');
const documentInput = document.querySelector('#documents-rapport');
const pendingFilesLabel = document.querySelector('#fichiers-rapport-en-attente');
const existingDocuments = document.querySelector('#documents-rapport-existants');
const uploadSection = document.querySelector('#zone-ajout-documents-rapport');
const errorElement = document.querySelector('#erreur-formulaire-rapport');
const readOnlyMessage = document.querySelector('#rapport-lecture-seule');
const actions = document.querySelector('#actions-formulaire-rapport');
const saveButton = document.querySelector('#enregistrer-brouillon');
const transmitButton = document.querySelector('#transmettre-rapport');

let profile;
let report;
let isEditable = true;
let pendingDocuments = [];

function showAccessDenied() {
  window.location.assign('./rapports.html?erreur=acces-refuse');
}

function clearFieldErrors() {
  for (const [inputId, errorId] of [
    ['rapport-titre', 'erreur-titre-rapport'],
    ['rapport-type', 'erreur-type-rapport'],
  ]) {
    document.getElementById(inputId).removeAttribute('aria-invalid');
    document.getElementById(errorId).hidden = true;
  }
  errorElement.hidden = true;
}

function setFieldError(input, errorElementField, message) {
  input.setAttribute('aria-invalid', 'true');
  errorElementField.textContent = message;
  errorElementField.hidden = false;
}

function setPendingFilesMessage() {
  pendingFilesLabel.textContent = pendingDocuments.length
    ? `${pendingDocuments.length} fichier(s) en attente : ${pendingDocuments.map((file) => file.name).join(', ')}`
    : '';
}

function createDocumentRow(documentReport, { editable = false } = {}) {
  const item = document.createElement('li');
  item.className = 'report-attachments__item';
  const name = document.createElement('span');
  name.textContent = `${documentReport.nom_fichier} (${(documentReport.taille_octets / (1024 * 1024)).toFixed(2)} Mo)`;
  const controls = document.createElement('div');
  controls.className = 'table-actions';

  const download = document.createElement('button');
  download.type = 'button';
  download.className = 'button button--small';
  download.textContent = 'Télécharger';
  download.addEventListener('click', async () => {
    download.disabled = true;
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
      download.disabled = false;
    }
  });
  controls.append(download);

  if (editable) {
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'button button--small button--danger';
    remove.textContent = 'Supprimer';
    remove.addEventListener('click', () => removeDocument(documentReport, remove));
    controls.append(remove);
  }
  item.append(name, controls);
  return item;
}

async function loadDocuments() {
  if (!report?.id) {
    existingDocuments.replaceChildren();
    return;
  }
  const documents = await listDocumentsRapport(report.id);
  existingDocuments.replaceChildren();
  if (!documents.length) {
    const empty = document.createElement('p');
    empty.className = 'text-muted';
    empty.textContent = 'Aucune pièce jointe enregistrée.';
    existingDocuments.append(empty);
    return;
  }
  const list = document.createElement('ul');
  list.className = 'report-attachments__list';
  for (const documentReport of documents) {
    list.append(createDocumentRow(documentReport, { editable: isEditable }));
  }
  existingDocuments.append(list);
}

async function removeDocument(documentReport, button) {
  if (!await confirmDialog(`Supprimer la pièce jointe « ${documentReport.nom_fichier} » ?`)) {
    return;
  }
  button.disabled = true;
  try {
    await supprimerDocumentRapport(documentReport.id);
    toast('success', 'La pièce jointe a été supprimée.');
    await loadDocuments();
  } catch (error) {
    console.error('Échec de la suppression de la pièce jointe du rapport.', error);
    if (estErreurAccesRapport(error)) {
      showAccessDenied();
      return;
    }
    if (error?.code === 'REPORT_STORAGE_CLEANUP_FAILED') {
      toast('warning', error.message);
      try {
        await loadDocuments();
      } catch (reloadError) {
        console.error('Échec de l’actualisation des pièces jointes du rapport.', reloadError);
        toast('error', 'La liste des pièces jointes n’a pas pu être actualisée.');
      }
    } else {
      toast('error', 'Impossible de supprimer cette pièce jointe. Veuillez réessayer.');
    }
    button.disabled = false;
  }
}

function setReadOnly() {
  isEditable = false;
  readOnlyMessage.textContent = 'Ce rapport a déjà été transmis ou traité. Il est affiché en lecture seule.';
  readOnlyMessage.hidden = false;
  for (const field of [titleInput, typeInput, dateInput, contentInput]) {
    field.disabled = true;
  }
  uploadSection.hidden = true;
  actions.hidden = true;
}

async function loadReport(id) {
  report = await getRapport(id);
  if (!report) {
    showAccessDenied();
    return false;
  }

  idInput.value = report.id;
  titleInput.value = report.titre ?? '';
  typeInput.value = report.type_rapport ?? '';
  dateInput.value = report.date_activite ?? '';
  contentInput.value = report.contenu ?? '';
  document.querySelector('#titre-formulaire-rapport').textContent = `Modifier ${report.reference || 'le rapport'}`;
  document.title = `Modifier ${report.reference || 'rapport'} | Association Manager`;

  if (report.statut === 'rejete' && report.observation_admin) {
    document.querySelector('#observation-admin-formulaire').textContent = report.observation_admin;
    document.querySelector('#observation-rejet-formulaire').hidden = false;
  }

  if (!['brouillon', 'rejete'].includes(report.statut)) {
    setReadOnly();
  } else if (report.statut === 'rejete') {
    saveButton.textContent = 'Enregistrer les modifications';
    transmitButton.textContent = 'Retransmettre';
  }
  await loadDocuments();
  return true;
}

async function saveReport(event) {
  event.preventDefault();
  clearFieldErrors();

  if (!titleInput.value.trim()) {
    setFieldError(titleInput, document.querySelector('#erreur-titre-rapport'), 'Le titre est obligatoire.');
  }
  if (!typeInput.value) {
    setFieldError(typeInput, document.querySelector('#erreur-type-rapport'), 'Sélectionnez un type de rapport.');
  }
  if (!form.reportValidity() || !isEditable) {
    return;
  }

  const intent = event.submitter?.value === 'transmit' ? 'transmit' : 'draft';
  if (intent === 'transmit' && !await confirmDialog('Transmettre ce rapport à l’administration ? Vous ne pourrez plus le modifier après son envoi.')) {
    return;
  }

  const values = {
    titre: titleInput.value.trim(),
    type_rapport: typeInput.value,
    date_activite: dateInput.value || null,
    contenu: contentInput.value.trim(),
  };

  for (const file of pendingDocuments) {
    try {
      validerDocumentRapport(file);
    } catch (error) {
      document.querySelector('#erreur-documents-rapport').textContent = error.message;
      document.querySelector('#erreur-documents-rapport').hidden = false;
      return;
    }
  }

  const wasNew = !idInput.value;
  saveButton.disabled = true;
  transmitButton.disabled = true;
  showLoader(wasNew ? 'Enregistrement du rapport…' : 'Mise à jour du rapport…');
  try {
    if (wasNew) {
      report = await creerRapportBrouillon({
        ...values,
        cercle_id: profile.cercle_id,
      });
      idInput.value = report.id;
      window.history.replaceState(null, '', `./rapport-form.html?id=${encodeURIComponent(report.id)}`);
    } else {
      report = await modifierRapportAgent(idInput.value, values);
    }

    for (const file of [...pendingDocuments]) {
      await ajouterDocumentRapport({
        rapportId: report.id,
        cercleId: profile.cercle_id,
        file,
      });
      pendingDocuments = pendingDocuments.filter((pendingFile) => pendingFile !== file);
    }
    setPendingFilesMessage();

    if (intent === 'transmit') {
      await transmettreRapport(report.id);
    }

    toast('success', intent === 'transmit'
      ? 'Le rapport a été transmis à l’administration.'
      : wasNew ? 'Le rapport a été enregistré comme brouillon.' : 'Les modifications ont été enregistrées.');
    window.location.assign(`./rapport.html?id=${encodeURIComponent(report.id)}`);
  } catch (error) {
    console.error('Échec de l’enregistrement ou de la transmission du rapport.', error);
    setPendingFilesMessage();
    if (estErreurAccesRapport(error)) {
      showAccessDenied();
      return;
    }
    errorElement.textContent = error?.code === 'REPORT_NOT_EDITABLE'
      ? 'Ce rapport n’est plus modifiable. Rechargez la page pour voir son statut actuel.'
      : intent === 'transmit'
        ? 'Le rapport ou ses pièces jointes n’ont pas tous pu être transmis. Vérifiez les informations et réessayez.'
        : 'Impossible d’enregistrer le rapport ou ses pièces jointes. Veuillez réessayer.';
    errorElement.hidden = false;
  } finally {
    saveButton.disabled = false;
    transmitButton.disabled = false;
    hideLoader();
  }
}

documentInput.addEventListener('change', () => {
  document.querySelector('#erreur-documents-rapport').hidden = true;
  const files = Array.from(documentInput.files ?? []);
  try {
    for (const file of files) {
      validerDocumentRapport(file);
    }
    pendingDocuments = files;
    setPendingFilesMessage();
  } catch (error) {
    pendingDocuments = [];
    documentInput.value = '';
    document.querySelector('#erreur-documents-rapport').textContent = error.message;
    document.querySelector('#erreur-documents-rapport').hidden = false;
    setPendingFilesMessage();
  }
});

form.addEventListener('submit', saveReport);

async function initialize() {
  showLoader('Vérification des accès…');
  try {
    profile = await initialiserPageProtegee('rapports', ['agent']);
    if (!profile) {
      return;
    }
    const id = new URLSearchParams(window.location.search).get('id');
    if (id) {
      const loaded = await loadReport(id);
      if (!loaded) {
        return;
      }
    }
  } catch (error) {
    console.error('Impossible de charger le formulaire du rapport.', error);
    if (estErreurAccesRapport(error)) {
      showAccessDenied();
      return;
    }
    errorElement.textContent = 'Impossible de charger le formulaire du rapport. Veuillez réessayer.';
    errorElement.hidden = false;
  } finally {
    hideLoader();
  }
}

initialize();

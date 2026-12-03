import {
  ajouterDocumentMembre,
  creerMembre,
  estErreurAccesMembre,
  getMembre,
  listCerclesPourSelect,
  listDocumentsMembre,
  modifierCheminPhotoMembre,
  modifierMembre,
  obtenirUrlDocumentMembre,
  rechercherDoublonsMembre,
  supprimerDocumentMembre,
} from '../api/membres.js';
import { validerDocumentMembre, uploadPhotoMembre } from '../api/storage.js';
import { initialiserPageProtegee } from './protected-page.js';
import { confirmDialog, hideLoader, showLoader, toast } from '../ui.js';

const form = document.querySelector('#formulaire-membre');
const idInput = document.querySelector('#membre-id');
const nameInput = document.querySelector('#membre-nom');
const firstNameInput = document.querySelector('#membre-prenom');
const birthDateInput = document.querySelector('#membre-date-naissance');
const circleSelect = document.querySelector('#membre-cercle');
const statusSelect = document.querySelector('#membre-statut');
const photoInput = document.querySelector('#photo-membre');
const photoPreview = document.querySelector('#apercu-photo-membre');
const photoEmpty = document.querySelector('#photo-membre-vide');
const documentInput = document.querySelector('#documents-membre');
const pendingFilesLabel = document.querySelector('#fichiers-en-attente');
const existingDocuments = document.querySelector('#documents-existants');
const errorElement = document.querySelector('#erreur-formulaire-membre');
const submitButton = document.querySelector('#enregistrer-membre');

let profile;
let member;
let pendingPhoto = null;
let previewObjectUrl = null;
let pendingDocuments = [];

function afficherErreurChamp(input, element, message) {
  input.setAttribute('aria-invalid', 'true');
  element.textContent = message;
  element.hidden = false;
}

function effacerErreursChamp() {
  for (const [inputId, errorId] of [
    ['membre-nom', 'erreur-nom'],
    ['membre-prenom', 'erreur-prenom'],
    ['membre-date-naissance', 'erreur-date-naissance'],
    ['membre-cercle', 'erreur-cercle'],
  ]) {
    const input = document.getElementById(inputId);
    input.removeAttribute('aria-invalid');
    document.getElementById(errorId).hidden = true;
  }
  errorElement.hidden = true;
}

function construireDateLocale(value) {
  const [annee, mois, jour] = value.split('-').map(Number);
  const date = new Date(annee, mois - 1, jour);
  return date.getFullYear() === annee && date.getMonth() === mois - 1 && date.getDate() === jour
    ? date
    : null;
}

function dateNaissanceValide() {
  if (!birthDateInput.value) {
    return true;
  }
  const date = construireDateLocale(birthDateInput.value);
  const aujourdHui = new Date();
  aujourdHui.setHours(0, 0, 0, 0);
  return Boolean(date && date <= aujourdHui);
}

async function compresserPhoto(file) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    throw new TypeError('Choisissez une photo au format JPEG, PNG ou WebP.');
  }
  if (typeof createImageBitmap !== 'function') {
    throw new Error('Ce navigateur ne permet pas de préparer la photo. Essayez un navigateur récent.');
  }

  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, 800 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('La photo ne peut pas être traitée par ce navigateur.');
    }
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((resolve, reject) => {
      canvas.toBlob((result) => {
        if (result) {
          resolve(result);
        } else {
          reject(new Error('La compression de la photo a échoué.'));
        }
      }, 'image/jpeg', 0.8);
    });
    return blob;
  } finally {
    bitmap.close();
  }
}

function mettreAJourApercu(url) {
  photoPreview.hidden = !url;
  photoEmpty.hidden = Boolean(url);
  if (url) {
    photoPreview.src = url;
  } else {
    photoPreview.removeAttribute('src');
  }
}

function creerOptionCercle(id, nom, code = '') {
  const option = document.createElement('option');
  option.value = id;
  option.textContent = code ? `${nom} (${code})` : nom;
  return option;
}

async function initialiserCercles() {
  if (profile.role === 'admin') {
    circleSelect.replaceChildren(new Option('Sélectionner un cercle', ''));
    const cercles = await listCerclesPourSelect();
    for (const cercle of cercles) {
      circleSelect.append(creerOptionCercle(cercle.id, cercle.nom, cercle.code));
    }
    return;
  }

  const cercle = profile.cercle;
  const nom = cercle?.nom || profile.cercle_nom || 'Mon cercle';
  circleSelect.replaceChildren(creerOptionCercle(profile.cercle_id, nom, cercle?.code));
  circleSelect.value = profile.cercle_id;
  circleSelect.disabled = true;
  document.querySelector('#aide-cercle').hidden = false;
}

function lienRetourAccesRefuse() {
  window.location.assign('./membres.html?erreur=acces-refuse');
}

function creerLigneDocument(documentMembre, { edition = true } = {}) {
  const line = document.createElement('li');
  line.className = 'member-document-list__item';
  const details = document.createElement('div');
  const name = document.createElement('strong');
  name.textContent = documentMembre.nom_fichier;
  const metadata = document.createElement('small');
  const taille = Number(documentMembre.taille_octets);
  metadata.textContent = `${Number.isFinite(taille) ? (taille / (1024 * 1024)).toFixed(2) : '—'} Mo`;
  details.append(name, metadata);

  const actions = document.createElement('div');
  actions.className = 'table-actions';
  const download = document.createElement('button');
  download.type = 'button';
  download.className = 'button button--small';
  download.textContent = 'Télécharger';
  download.addEventListener('click', async () => {
    download.disabled = true;
    try {
      const url = await obtenirUrlDocumentMembre(documentMembre.chemin_storage, documentMembre.nom_fichier);
      window.location.assign(url);
    } catch (error) {
      console.error('Échec de la création du lien de téléchargement.', error);
      if (estErreurAccesMembre(error)) {
        lienRetourAccesRefuse();
        return;
      }
      toast('error', 'Impossible de télécharger cette pièce jointe. Veuillez réessayer.');
    } finally {
      download.disabled = false;
    }
  });
  actions.append(download);

  if (edition) {
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'button button--small button--danger';
    remove.textContent = 'Supprimer';
    remove.addEventListener('click', () => supprimerPieceJointe(documentMembre, remove));
    actions.append(remove);
  }
  line.append(details, actions);
  return line;
}

async function chargerDocuments() {
  if (!member?.id) {
    existingDocuments.replaceChildren();
    return;
  }
  const documents = await listDocumentsMembre(member.id);
  existingDocuments.replaceChildren();
  if (!documents.length) {
    const empty = document.createElement('p');
    empty.className = 'text-muted';
    empty.textContent = 'Aucune pièce jointe enregistrée.';
    existingDocuments.append(empty);
    return;
  }
  const list = document.createElement('ul');
  list.className = 'member-document-list';
  for (const documentMembre of documents) {
    list.append(creerLigneDocument(documentMembre));
  }
  existingDocuments.append(list);
}

async function supprimerPieceJointe(documentMembre, button) {
  if (!await confirmDialog(`Supprimer la pièce jointe « ${documentMembre.nom_fichier} » ?`)) {
    return;
  }
  button.disabled = true;
  try {
    await supprimerDocumentMembre(documentMembre.id);
    toast('success', 'La pièce jointe a été supprimée.');
    await chargerDocuments();
  } catch (error) {
    console.error('Échec de la suppression de la pièce jointe.', error);
    if (estErreurAccesMembre(error)) {
      lienRetourAccesRefuse();
      return;
    }
    if (error?.code === 'DOCUMENT_STORAGE_CLEANUP_FAILED') {
      toast('warning', error.message);
      try {
        await chargerDocuments();
      } catch (reloadError) {
        console.error('Échec de l’actualisation des pièces jointes.', reloadError);
        toast('error', 'La liste des pièces jointes n’a pas pu être actualisée.');
      }
    } else {
      toast('error', 'Impossible de supprimer cette pièce jointe. Veuillez réessayer.');
    }
    button.disabled = false;
  }
}

async function chargerMembre(id) {
  member = await getMembre(id);
  if (!member) {
    lienRetourAccesRefuse();
    return false;
  }

  idInput.value = member.id;
  document.querySelector('#titre-formulaire-membre').textContent = `Modifier ${member.prenom} ${member.nom}`;
  document.title = `Modifier ${member.prenom} ${member.nom} | Association Manager`;
  nameInput.value = member.nom ?? '';
  firstNameInput.value = member.prenom ?? '';
  document.querySelector('#membre-sexe').value = member.sexe ?? '';
  birthDateInput.value = member.date_naissance ?? '';
  document.querySelector('#membre-telephone').value = member.telephone ?? '';
  document.querySelector('#membre-adresse').value = member.adresse ?? '';
  statusSelect.value = member.statut;
  circleSelect.value = profile.role === 'agent' ? profile.cercle_id : member.cercle_id;
  if (member.photo_url) {
    mettreAJourApercu(member.photo_url);
  }
  await chargerDocuments();
  return true;
}

function afficherFichiersEnAttente() {
  pendingFilesLabel.textContent = pendingDocuments.length
    ? `${pendingDocuments.length} fichier(s) en attente : ${pendingDocuments.map((file) => file.name).join(', ')}`
    : '';
}

async function enregistrerMembre(event) {
  event.preventDefault();
  effacerErreursChamp();

  if (!nameInput.value.trim()) {
    afficherErreurChamp(nameInput, document.querySelector('#erreur-nom'), 'Le nom est obligatoire.');
  }
  if (!firstNameInput.value.trim()) {
    afficherErreurChamp(firstNameInput, document.querySelector('#erreur-prenom'), 'Le prénom est obligatoire.');
  }
  if (!dateNaissanceValide()) {
    afficherErreurChamp(
      birthDateInput,
      document.querySelector('#erreur-date-naissance'),
      'La date de naissance doit être valide et ne peut pas être dans le futur.',
    );
  }

  const cercleId = profile.role === 'agent' ? profile.cercle_id : circleSelect.value;
  if (!cercleId) {
    afficherErreurChamp(circleSelect, document.querySelector('#erreur-cercle'), 'Sélectionnez un cercle.');
  }
  if (!form.reportValidity() || !dateNaissanceValide() || !cercleId) {
    return;
  }

  const valeurs = {
    nom: nameInput.value.trim(),
    prenom: firstNameInput.value.trim(),
    sexe: document.querySelector('#membre-sexe').value,
    date_naissance: birthDateInput.value,
    telephone: document.querySelector('#membre-telephone').value,
    adresse: document.querySelector('#membre-adresse').value,
    cercle_id: cercleId,
    statut: statusSelect.value,
  };

  submitButton.disabled = true;
  showLoader(idInput.value ? 'Enregistrement des modifications…' : 'Création du membre…');
  let createdThisSubmit = false;
  try {
    if (!idInput.value) {
      if (valeurs.date_naissance) {
        const doublons = await rechercherDoublonsMembre({
          nom: valeurs.nom,
          prenom: valeurs.prenom,
          dateNaissance: valeurs.date_naissance,
          cercleId,
        });
        if (doublons.length) {
          const lignes = doublons
            .slice(0, 3)
            .map((doublon) => `${doublon.prenom} ${doublon.nom} (${doublon.code_membre})`)
            .join(', ');
          const continuer = await confirmDialog(
            `Un membre portant le même nom, prénom et date de naissance existe dans ce cercle : ${lignes}. Voulez-vous tout de même continuer ?`,
          );
          if (!continuer) {
            return;
          }
        }
      }
      member = await creerMembre(valeurs);
      idInput.value = member.id;
      createdThisSubmit = true;
      window.history.replaceState(null, '', `./membre-form.html?id=${encodeURIComponent(member.id)}`);
      document.querySelector('#titre-formulaire-membre').textContent = `Modifier ${valeurs.prenom} ${valeurs.nom}`;
      document.title = `Modifier ${valeurs.prenom} ${valeurs.nom} | Association Manager`;
    } else {
      member = await modifierMembre(idInput.value, valeurs);
    }

    if (pendingPhoto) {
      const path = await uploadPhotoMembre(cercleId, member.id, pendingPhoto);
      await modifierCheminPhotoMembre(member.id, path);
    }

    for (const file of [...pendingDocuments]) {
      await ajouterDocumentMembre({ membreId: member.id, cercleId, file });
      pendingDocuments = pendingDocuments.filter((pendingFile) => pendingFile !== file);
    }

    toast('success', createdThisSubmit ? 'Le membre a été créé.' : 'Le membre a été modifié.');
    window.location.assign(`./membre.html?id=${encodeURIComponent(member.id)}`);
  } catch (error) {
    console.error('Échec de l’enregistrement du membre ou de ses fichiers.', error);
    if (estErreurAccesMembre(error)) {
      lienRetourAccesRefuse();
      return;
    }
    const prefix = createdThisSubmit
      ? 'Le membre a été créé, mais certains fichiers ou changements n’ont pas été enregistrés.'
      : 'Impossible d’enregistrer le membre ou ses fichiers.';
    errorElement.textContent = `${prefix} Vérifiez les informations et réessayez.`;
    errorElement.hidden = false;
    afficherFichiersEnAttente();
  } finally {
    submitButton.disabled = false;
    hideLoader();
  }
}

photoInput.addEventListener('change', async () => {
  const [file] = photoInput.files;
  document.querySelector('#erreur-photo-membre').hidden = true;
  if (!file) {
    pendingPhoto = null;
    mettreAJourApercu(member?.photo_url ?? null);
    return;
  }
  try {
    pendingPhoto = await compresserPhoto(file);
    if (previewObjectUrl) {
      URL.revokeObjectURL(previewObjectUrl);
    }
    previewObjectUrl = URL.createObjectURL(pendingPhoto);
    mettreAJourApercu(previewObjectUrl);
  } catch (error) {
    console.error('Échec de la préparation de la photo.', error);
    pendingPhoto = null;
    photoInput.value = '';
    document.querySelector('#erreur-photo-membre').textContent = error instanceof TypeError
      ? error.message
      : 'Impossible de préparer cette photo. Choisissez un autre fichier.';
    document.querySelector('#erreur-photo-membre').hidden = false;
  }
});

documentInput.addEventListener('change', () => {
  const files = Array.from(documentInput.files ?? []);
  document.querySelector('#erreur-documents-membre').hidden = true;
  try {
    for (const file of files) {
      validerDocumentMembre(file);
    }
    pendingDocuments = files;
    afficherFichiersEnAttente();
  } catch (error) {
    pendingDocuments = [];
    documentInput.value = '';
    document.querySelector('#erreur-documents-membre').textContent = error.message;
    document.querySelector('#erreur-documents-membre').hidden = false;
    afficherFichiersEnAttente();
  }
});

const now = new Date();
birthDateInput.max = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
form.addEventListener('submit', enregistrerMembre);

async function initialiserPage() {
  showLoader('Vérification des accès…');
  try {
    profile = await initialiserPageProtegee('membres', ['admin', 'agent']);
    if (!profile) {
      return;
    }
    await initialiserCercles();
    const id = new URLSearchParams(window.location.search).get('id');
    if (id) {
      const acces = await chargerMembre(id);
      if (!acces) {
        return;
      }
      submitButton.textContent = 'Enregistrer les modifications';
    } else {
      statusSelect.value = 'actif';
      if (profile.role === 'agent') {
        circleSelect.value = profile.cercle_id;
      }
    }
  } catch (error) {
    console.error('Impossible d’initialiser le formulaire de membre.', error);
    if (estErreurAccesMembre(error)) {
      lienRetourAccesRefuse();
      return;
    }
    errorElement.textContent = 'Impossible de charger le formulaire. Veuillez réessayer.';
    errorElement.hidden = false;
  } finally {
    hideLoader();
  }
}

window.addEventListener('beforeunload', () => {
  if (previewObjectUrl) {
    URL.revokeObjectURL(previewObjectUrl);
  }
});

initialiserPage();

import {
  estErreurAccesMembre,
  getMembre,
  listDocumentsMembre,
  obtenirUrlDocumentMembre,
} from '../api/membres.js';
import { initialiserPageProtegee } from './protected-page.js';
import { formatDate, hideLoader, showLoader, statusBadge, toast } from '../ui.js';

const article = document.querySelector('#fiche-membre');
const errorElement = document.querySelector('#erreur-fiche-membre');
const documentError = document.querySelector('#erreur-pieces-membre');
const documentList = document.querySelector('#liste-pieces-membre');
const documentEmpty = document.querySelector('#pieces-membre-vides');

function lienRetourAccesRefuse() {
  window.location.assign('./membres.html?erreur=acces-refuse');
}

function afficherValeur(selector, value) {
  document.querySelector(selector).textContent = value || '—';
}

function creerLienDocument(documentMembre) {
  const item = document.createElement('li');
  const link = document.createElement('a');
  link.href = '#';
  link.textContent = documentMembre.nom_fichier;
  link.addEventListener('click', async (event) => {
    event.preventDefault();
    link.setAttribute('aria-busy', 'true');
    try {
      const url = await obtenirUrlDocumentMembre(
        documentMembre.chemin_storage,
        documentMembre.nom_fichier,
      );
      window.location.assign(url);
    } catch (error) {
      console.error('Échec du téléchargement de la pièce jointe du membre.', error);
      if (estErreurAccesMembre(error)) {
        lienRetourAccesRefuse();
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

async function chargerFiche(membreId) {
  const membre = await getMembre(membreId);
  if (!membre) {
    lienRetourAccesRefuse();
    return;
  }

  const nomComplet = `${membre.prenom} ${membre.nom}`;
  document.title = `${nomComplet} | Fiche membre`;
  document.querySelector('#titre-page-membre').textContent = nomComplet;
  document.querySelector('#sous-titre-membre').textContent = membre.cercle?.nom
    ? `Cercle : ${membre.cercle.nom}`
    : '';
  document.querySelector('#modifier-membre').href = `./membre-form.html?id=${encodeURIComponent(membre.id)}`;
  document.querySelector('#code-fiche-membre').textContent = membre.code_membre || '—';
  document.querySelector('#titre-impression-membre').textContent = nomComplet;
  document.querySelector('#statut-fiche-membre').replaceChildren(statusBadge('membre', membre.statut));
  afficherValeur('#fiche-nom', membre.nom);
  afficherValeur('#fiche-prenom', membre.prenom);
  afficherValeur('#fiche-sexe', membre.sexe === 'M' ? 'Masculin' : membre.sexe === 'F' ? 'Féminin' : '');
  afficherValeur('#fiche-date-naissance', formatDate(membre.date_naissance));
  afficherValeur('#fiche-telephone', membre.telephone);
  afficherValeur('#fiche-adresse', membre.adresse);
  afficherValeur('#fiche-cercle', membre.cercle?.nom);
  afficherValeur('#fiche-statut', membre.statut === 'actif' ? 'Actif' : 'Inactif');
  afficherValeur('#fiche-date-enregistrement', formatDate(membre.date_enregistrement));

  const photo = document.querySelector('#photo-fiche-membre');
  if (membre.photo_url) {
    photo.src = membre.photo_url;
    photo.alt = `Photo de ${nomComplet}`;
    photo.hidden = false;
    photo.addEventListener('error', () => {
      photo.hidden = true;
    }, { once: true });
  }

  try {
    const documents = await listDocumentsMembre(membre.id);
    documentList.replaceChildren(...documents.map(creerLienDocument));
    documentList.hidden = documents.length === 0;
    documentEmpty.hidden = documents.length > 0;
  } catch (error) {
    console.error('Échec du chargement des pièces jointes du membre.', error);
    if (estErreurAccesMembre(error)) {
      lienRetourAccesRefuse();
      return;
    }
    documentError.textContent = 'Impossible de charger les pièces jointes.';
    documentError.hidden = false;
    documentList.hidden = true;
    documentEmpty.hidden = true;
  }
  article.hidden = false;
}

document.querySelector('#imprimer-membre').addEventListener('click', () => window.print());

async function initialiserPage() {
  showLoader('Vérification des accès…');
  try {
    const profile = await initialiserPageProtegee('membres', ['admin', 'agent']);
    if (!profile) {
      return;
    }
    const membreId = new URLSearchParams(window.location.search).get('id');
    if (!membreId) {
      lienRetourAccesRefuse();
      return;
    }
    await chargerFiche(membreId);
  } catch (error) {
    console.error('Impossible de charger la fiche membre.', error);
    if (estErreurAccesMembre(error)) {
      lienRetourAccesRefuse();
      return;
    }
    errorElement.textContent = 'Impossible de charger cette fiche. Veuillez réessayer.';
    errorElement.hidden = false;
  } finally {
    hideLoader();
  }
}

initialiserPage();

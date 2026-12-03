import { supabase } from '../supabaseClient.js';
import {
  creerUrlSignee,
  supprimerFichierStocke,
  uploadDocumentMembre,
} from './storage.js';

export const PAGE_SIZE = 20;

const CHAMPS_MEMBRE = [
  'id',
  'code_membre',
  'nom',
  'prenom',
  'sexe',
  'date_naissance',
  'telephone',
  'adresse',
  'photo_path',
  'date_enregistrement',
  'cercle_id',
  'statut',
  'cercle:cercles(id, nom, code)',
].join(', ');

const CHAMPS_DOCUMENT = 'id, membre_id, nom_fichier, chemin_storage, type_mime, taille_octets';

function plagePourPage(page, pageSize) {
  if (!Number.isInteger(page) || page < 1 || !Number.isInteger(pageSize) || pageSize < 1) {
    throw new TypeError('Les paramètres de pagination sont invalides.');
  }
  return [(page - 1) * pageSize, page * pageSize - 1];
}

function nettoyerRecherche(value) {
  return String(value ?? '')
    .trim()
    .replace(/[(),.]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/[%_]/g, '\\$&')
    .replace(/\s+/g, ' ')
    .trim();
}

function normaliserListe(data, count, label) {
  if (!Array.isArray(data) || !Number.isInteger(count) || count < 0) {
    throw new Error(`La liste ${label} retournée par Supabase est invalide.`);
  }
  return { data, count };
}

function construireRequeteMembres({ search = '', status = '', circleId = '' } = {}) {
  if (status && !['actif', 'inactif'].includes(status)) {
    throw new TypeError('Le statut de membre demandé est invalide.');
  }
  let query = supabase
    .from('membres')
    .select(CHAMPS_MEMBRE, { count: 'exact' })
    .order('nom', { ascending: true })
    .order('prenom', { ascending: true });

  if (status) {
    query = query.eq('statut', status);
  }
  if (circleId) {
    query = query.eq('cercle_id', circleId);
  }
  const recherche = nettoyerRecherche(search);
  if (recherche) {
    query = query.or(
      `nom.ilike.%${recherche}%,prenom.ilike.%${recherche}%,code_membre.ilike.%${recherche}%`,
    );
  }
  return query;
}

export function estErreurAccesMembre(error) {
  const status = Number(error?.status ?? error?.statusCode);
  const message = String(error?.message ?? '').toLowerCase();
  return error?.code === 'MEMBER_ACCESS_DENIED'
    || error?.code === '42501'
    || status === 401
    || status === 403
    || error?.code === 'PGRST116'
    || /row-level security|permission denied|not authorized/.test(message);
}

function erreurAccesMembre() {
  const error = new Error('Ce membre est introuvable ou votre compte n’est pas autorisé à le consulter.');
  error.code = 'MEMBER_ACCESS_DENIED';
  return error;
}

export async function listMembres({ page = 1, pageSize = PAGE_SIZE, search = '', status = '', circleId = '' } = {}) {
  const [from, to] = plagePourPage(page, pageSize);
  const { data, error, count } = await construireRequeteMembres({ search, status, circleId })
    .range(from, to);
  if (error) {
    throw error;
  }

  const result = normaliserListe(data, count, 'membres');
  const membres = await Promise.all(result.data.map(async (membre) => ({
    ...membre,
    photo_url: membre.photo_path
      ? await creerUrlSignee('photos-membres', membre.photo_path)
      : null,
  })));
  return { data: membres, count: result.count };
}

export async function listMembresPourExport({
  search = '',
  status = '',
  circleId = '',
  onProgress,
} = {}) {
  if (onProgress !== undefined && typeof onProgress !== 'function') {
    throw new TypeError('Le suivi de progression de l’export est invalide.');
  }
  const pageSize = 1000;
  const membres = [];
  let page = 1;
  let count = 0;

  do {
    const [from, to] = plagePourPage(page, pageSize);
    const { data, error, count: total } = await construireRequeteMembres({ search, status, circleId })
      .range(from, to);
    if (error) {
      throw error;
    }
    const result = normaliserListe(data, total, 'membres à exporter');
    count = result.count;
    membres.push(...result.data);
    onProgress?.(membres.length, count);
    if (!result.data.length && membres.length < count) {
      throw new Error('L’export a été interrompu car Supabase n’a retourné aucun résultat pour une page attendue.');
    }
    page += 1;
  } while (membres.length < count);

  return membres;
}

export async function listCerclesPourSelect() {
  const { data, error } = await supabase
    .from('cercles')
    .select('id, nom, code')
    .order('nom', { ascending: true });
  if (error) {
    throw error;
  }
  if (!Array.isArray(data)) {
    throw new Error('La liste des cercles retournée par Supabase est invalide.');
  }
  return data;
}

export async function getMembre(id) {
  if (!id) {
    throw new TypeError('Identifiant de membre manquant.');
  }
  const { data, error } = await supabase
    .from('membres')
    .select(CHAMPS_MEMBRE)
    .eq('id', id)
    .maybeSingle();
  if (error) {
    throw error;
  }
  if (!data) {
    return null;
  }
  return {
    ...data,
    photo_url: data.photo_path ? await creerUrlSignee('photos-membres', data.photo_path) : null,
  };
}

function validerMembre(membre) {
  const nom = String(membre?.nom ?? '').trim();
  const prenom = String(membre?.prenom ?? '').trim();
  const cercleId = String(membre?.cercle_id ?? '').trim();
  const sexe = String(membre?.sexe ?? '').trim();
  const dateNaissance = String(membre?.date_naissance ?? '').trim();
  const statut = String(membre?.statut ?? '').trim();

  if (!nom || !prenom || !cercleId) {
    throw new TypeError('Le nom, le prénom et le cercle sont obligatoires.');
  }
  if (sexe && !['M', 'F'].includes(sexe)) {
    throw new TypeError('La valeur du sexe est invalide.');
  }
  if (dateNaissance) {
    const [annee, mois, jour] = dateNaissance.split('-').map(Number);
    const date = new Date(annee, mois - 1, jour);
    const aujourdHui = new Date();
    aujourdHui.setHours(0, 0, 0, 0);
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(dateNaissance)
      || Number.isNaN(date.getTime())
      || date > aujourdHui
      || date.getFullYear() !== annee
      || date.getMonth() !== mois - 1
      || date.getDate() !== jour
    ) {
      throw new TypeError('La date de naissance doit être une date valide qui n’est pas dans le futur.');
    }
  }
  if (!['actif', 'inactif'].includes(statut)) {
    throw new TypeError('Le statut du membre est invalide.');
  }

  return {
    nom,
    prenom,
    sexe: sexe || null,
    date_naissance: dateNaissance || null,
    telephone: String(membre.telephone ?? '').trim() || null,
    adresse: String(membre.adresse ?? '').trim() || null,
    cercle_id: cercleId,
    statut,
  };
}

export async function creerMembre(membre) {
  const values = validerMembre(membre);
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError) {
    throw userError;
  }
  if (!userData.user) {
    throw new Error('Une session active est nécessaire pour créer un membre.');
  }
  const { data, error } = await supabase
    .from('membres')
    .insert({ ...values, created_by: userData.user.id })
    .select('id, code_membre, cercle_id, photo_path')
    .single();
  if (error) {
    throw error;
  }
  return data;
}

export async function modifierMembre(id, membre) {
  if (!id) {
    throw new TypeError('Identifiant de membre manquant.');
  }
  const values = validerMembre(membre);
  const { data, error } = await supabase
    .from('membres')
    .update(values)
    .eq('id', id)
    .select('id, code_membre, cercle_id, photo_path')
    .maybeSingle();
  if (error) {
    throw error;
  }
  if (!data) {
    throw erreurAccesMembre();
  }
  return data;
}

export async function modifierCheminPhotoMembre(id, photoPath) {
  if (!id || !photoPath) {
    throw new TypeError('Le membre et le chemin de la photo sont obligatoires.');
  }
  const { data, error } = await supabase
    .from('membres')
    .update({ photo_path: photoPath })
    .eq('id', id)
    .select('id, photo_path')
    .maybeSingle();
  if (error) {
    throw error;
  }
  if (!data) {
    throw erreurAccesMembre();
  }
  return data;
}

export async function modifierStatutMembre(id, statut) {
  if (!id || !['actif', 'inactif'].includes(statut)) {
    throw new TypeError('Le membre ou le statut demandé est invalide.');
  }
  const { data, error } = await supabase
    .from('membres')
    .update({ statut })
    .eq('id', id)
    .select('id, statut')
    .maybeSingle();
  if (error) {
    throw error;
  }
  if (!data) {
    throw erreurAccesMembre();
  }
  return data;
}

export async function rechercherDoublonsMembre({ nom, prenom, dateNaissance, cercleId }) {
  if (!nom || !prenom || !dateNaissance || !cercleId) {
    return [];
  }
  const escapeLike = (value) => String(value)
    .replace(/\\/g, '\\\\')
    .replace(/[%_]/g, '\\$&');
  const { data, error } = await supabase
    .from('membres')
    .select('id, code_membre, nom, prenom, date_naissance')
    .ilike('nom', escapeLike(String(nom).trim()))
    .ilike('prenom', escapeLike(String(prenom).trim()))
    .eq('date_naissance', dateNaissance)
    .eq('cercle_id', cercleId)
    .limit(5);
  if (error) {
    throw error;
  }
  if (!Array.isArray(data)) {
    throw new Error('La recherche de doublons a retourné un résultat invalide.');
  }
  return data;
}

export async function listDocumentsMembre(membreId) {
  if (!membreId) {
    throw new TypeError('Identifiant de membre manquant.');
  }
  const { data, error } = await supabase
    .from('documents_membres')
    .select(CHAMPS_DOCUMENT)
    .eq('membre_id', membreId)
    .order('nom_fichier', { ascending: true });
  if (error) {
    throw error;
  }
  if (!Array.isArray(data)) {
    throw new Error('La liste des pièces jointes retournée par Supabase est invalide.');
  }
  return data;
}

export async function obtenirUrlDocumentMembre(path, downloadName = '') {
  return creerUrlSignee('documents-membres', path, downloadName);
}

export async function ajouterDocumentMembre({ membreId, cercleId, file }) {
  if (!membreId || !cercleId) {
    throw new TypeError('Le membre et le cercle sont obligatoires pour ajouter une pièce jointe.');
  }
  const chemin = await uploadDocumentMembre(cercleId, membreId, file);
  const { data, error } = await supabase
    .from('documents_membres')
    .insert({
      membre_id: membreId,
      nom_fichier: file.name,
      chemin_storage: chemin,
      type_mime: file.type,
      taille_octets: file.size,
    })
    .select(CHAMPS_DOCUMENT)
    .single();
  if (error) {
    try {
      await supprimerFichierStocke('documents-membres', chemin);
    } catch (cleanupError) {
      console.error('Échec du nettoyage du document après une erreur de base de données.', cleanupError);
    }
    throw error;
  }
  return data;
}

export async function supprimerDocumentMembre(id) {
  if (!id) {
    throw new TypeError('Identifiant de pièce jointe manquant.');
  }
  const { data, error } = await supabase
    .from('documents_membres')
    .delete()
    .eq('id', id)
    .select('id, chemin_storage')
    .maybeSingle();
  if (error) {
    throw error;
  }
  if (!data) {
    throw erreurAccesMembre();
  }

  try {
    await supprimerFichierStocke('documents-membres', data.chemin_storage);
  } catch (storageError) {
    console.error('La ligne de pièce jointe a été retirée, mais le fichier privé n’a pas pu être supprimé.', storageError);
    const error = new Error('La pièce jointe est retirée de la fiche, mais le fichier stocké n’a pas pu être nettoyé.');
    error.code = 'DOCUMENT_STORAGE_CLEANUP_FAILED';
    throw error;
  }
}

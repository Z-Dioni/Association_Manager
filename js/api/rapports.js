import { supabase } from '../supabaseClient.js';
import {
  creerUrlSignee,
  supprimerFichierStocke,
  uploadDocumentRapport,
} from './storage.js';

export const PAGE_SIZE = 20;

export const TYPE_RAPPORTS = {
  activite: 'Activité',
  reunion: 'Réunion',
  mensuel: 'Mensuel',
  annuel: 'Annuel',
  special: 'Spécial',
};

const STATUTS_RAPPORT = ['brouillon', 'transmis', 'en_cours', 'valide', 'rejete'];
const CHAMPS_LISTE = [
  'id',
  'reference',
  'titre',
  'type_rapport',
  'cercle_id',
  'date_activite',
  'date_redaction',
  'date_transmission',
  'statut',
  'cercle:cercles(nom, code)',
].join(', ');
const CHAMPS_DETAIL = [
  CHAMPS_LISTE,
  'contenu',
  'observation_admin',
  'date_traitement',
].join(', ');
const CHAMPS_DOCUMENT = 'id, rapport_id, nom_fichier, chemin_storage, type_mime, taille_octets';

function plagePourPage(page, pageSize) {
  if (!Number.isInteger(page) || page < 1 || !Number.isInteger(pageSize) || pageSize < 1) {
    throw new TypeError('Les paramètres de pagination sont invalides.');
  }
  return [(page - 1) * pageSize, page * pageSize - 1];
}

function validerFiltres({ role, status = '', type = '', fromDate = '', toDate = '' }) {
  if (!['admin', 'agent'].includes(role)) {
    throw new TypeError('Rôle utilisateur inconnu pour charger les rapports.');
  }
  if (status && !STATUTS_RAPPORT.includes(status)) {
    throw new TypeError('Le statut de rapport demandé est invalide.');
  }
  if (role === 'admin' && status === 'brouillon') {
    throw new TypeError('Les brouillons ne sont pas accessibles dans la liste administrateur.');
  }
  if (type && !Object.hasOwn(TYPE_RAPPORTS, type)) {
    throw new TypeError('Le type de rapport demandé est invalide.');
  }
  if (fromDate && !dateISOValide(fromDate)) {
    throw new TypeError('La date de début est invalide.');
  }
  if (toDate && !dateISOValide(toDate)) {
    throw new TypeError('La date de fin est invalide.');
  }
  if (fromDate && toDate && fromDate > toDate) {
    throw new TypeError('La période sélectionnée est invalide.');
  }
}

function dateISOValide(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const [annee, mois, jour] = value.split('-').map(Number);
  const date = new Date(annee, mois - 1, jour);
  return date.getFullYear() === annee
    && date.getMonth() === mois - 1
    && date.getDate() === jour;
}

export function estErreurAccesRapport(error) {
  const status = Number(error?.status ?? error?.statusCode);
  const message = String(error?.message ?? '').toLowerCase();
  return error?.code === 'REPORT_ACCESS_DENIED'
    || error?.code === '42501'
    || error?.code === 'PGRST116'
    || status === 401
    || status === 403
    || /row-level security|permission denied|not authorized/.test(message);
}

function appliquerFiltres(query, { role, status = '', type = '', fromDate = '', toDate = '', circleId = '' }) {
  if (role === 'admin' && circleId) {
    query = query.eq('cercle_id', circleId);
  }
  if (status) {
    query = query.eq('statut', status);
  } else if (role === 'admin') {
    query = query.neq('statut', 'brouillon');
  }
  if (type) {
    query = query.eq('type_rapport', type);
  }
  if (fromDate) {
    query = query.gte('date_activite', fromDate);
  }
  if (toDate) {
    query = query.lte('date_activite', toDate);
  }
  return query;
}

function requeteListe(options, { fields = CHAMPS_LISTE, count = 'exact', head = false } = {}) {
  const query = supabase
    .from('rapports')
    .select(fields, { count, head });
  return appliquerFiltres(query, options);
}

function normaliserListe(data, count) {
  if (!Array.isArray(data) || !Number.isInteger(count) || count < 0) {
    throw new Error('La liste des rapports retournée par Supabase est invalide.');
  }
  return { data, count };
}

async function lirePage(options, from, to, { transmis = false, autres = false } = {}) {
  if (to < from) {
    return [];
  }
  let query = requeteListe(options);
  if (transmis) {
    query = query.eq('statut', 'transmis');
  } else if (autres) {
    query = query.neq('statut', 'transmis');
  }
  query = query.order(transmis ? 'date_transmission' : 'date_redaction', {
    ascending: false,
    nullsFirst: false,
  });
  const { data, error } = await query.range(from, to);
  if (error) {
    throw error;
  }
  if (!Array.isArray(data)) {
    throw new Error('Une page de rapports retournée par Supabase est invalide.');
  }
  return data;
}

async function listRapportsAdminPrioritaires(options, page, pageSize) {
  const totalQuery = requeteListe(options, { fields: 'id', head: true });
  let transmittedQuery = supabase
    .from('rapports')
    .select('id', { count: 'exact', head: true });
  transmittedQuery = appliquerFiltres(
    transmittedQuery,
    { ...options, status: '' },
  ).eq('statut', 'transmis');

  const [totalResult, transmittedResult] = await Promise.all([totalQuery, transmittedQuery]);
  if (totalResult.error) {
    throw totalResult.error;
  }
  if (transmittedResult.error) {
    throw transmittedResult.error;
  }
  const count = totalResult.count;
  const transmittedCount = transmittedResult.count;
  if (!Number.isInteger(count) || !Number.isInteger(transmittedCount)) {
    throw new Error('Le nombre de rapports retourné par Supabase est invalide.');
  }

  const from = (page - 1) * pageSize;
  const to = Math.min(from + pageSize - 1, count - 1);
  let data;
  if (from >= transmittedCount) {
    data = await lirePage(options, from - transmittedCount, to - transmittedCount, { autres: true });
  } else if (to < transmittedCount) {
    data = await lirePage(options, from, to, { transmis: true });
  } else {
    const transmitted = await lirePage(options, from, transmittedCount - 1, { transmis: true });
    const autres = await lirePage(options, 0, to - transmittedCount, { autres: true });
    data = [...transmitted, ...autres];
  }
  return normaliserListe(data, count);
}

export async function listRapports({
  role,
  page = 1,
  pageSize = PAGE_SIZE,
  status = '',
  type = '',
  fromDate = '',
  toDate = '',
  circleId = '',
} = {}) {
  const [from, to] = plagePourPage(page, pageSize);
  const options = { role, status, type, fromDate, toDate, circleId };
  validerFiltres(options);

  if (role === 'admin' && !status) {
    return listRapportsAdminPrioritaires(options, page, pageSize);
  }

  let query = requeteListe(options);
  query = role === 'admin' && status === 'transmis'
    ? query.order('date_transmission', { ascending: false, nullsFirst: false })
    : query.order('date_redaction', { ascending: false, nullsFirst: false });
  query = query.range(from, to);
  const { data, error, count } = await query;
  if (error) {
    throw error;
  }
  return normaliserListe(data, count);
}

export async function listRapportsPourExport({
  role,
  status = '',
  type = '',
  fromDate = '',
  toDate = '',
  circleId = '',
  onProgress,
} = {}) {
  if (onProgress !== undefined && typeof onProgress !== 'function') {
    throw new TypeError('Le suivi de progression de l’export est invalide.');
  }
  const options = { role, status, type, fromDate, toDate, circleId };
  validerFiltres(options);

  const pageSize = 1000;
  const reports = [];
  let page = 1;
  let count = 0;
  do {
    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;
    const { data, error, count: total } = await requeteListe(options)
      .order('date_redaction', { ascending: false, nullsFirst: false })
      .range(from, to);
    if (error) {
      throw error;
    }

    const result = normaliserListe(data, total);
    count = result.count;
    reports.push(...result.data);
    onProgress?.(reports.length, count);
    if (!result.data.length && reports.length < count) {
      throw new Error('L’export a été interrompu car Supabase n’a retourné aucun résultat pour une page attendue.');
    }
    page += 1;
  } while (reports.length < count);

  return reports;
}

export async function listCerclesPourRapports() {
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

export async function getRapport(id) {
  if (!id) {
    throw new TypeError('Identifiant de rapport manquant.');
  }
  const { data, error } = await supabase
    .from('rapports')
    .select(CHAMPS_DETAIL)
    .eq('id', id)
    .maybeSingle();
  if (error) {
    throw error;
  }
  return data;
}

function validerContenuRapport(rapport, { includeCircle = false } = {}) {
  const titre = String(rapport?.titre ?? '').trim();
  const typeRapport = String(rapport?.type_rapport ?? '').trim();
  const dateActivite = String(rapport?.date_activite ?? '').trim();
  if (!titre) {
    throw new TypeError('Le titre du rapport est obligatoire.');
  }
  if (!Object.hasOwn(TYPE_RAPPORTS, typeRapport)) {
    throw new TypeError('Sélectionnez un type de rapport valide.');
  }
  if (dateActivite && !dateISOValide(dateActivite)) {
    throw new TypeError('La date de l’activité est invalide.');
  }

  const values = {
    titre,
    type_rapport: typeRapport,
    date_activite: dateActivite || null,
    contenu: String(rapport.contenu ?? '').trim() || null,
  };
  if (includeCircle) {
    const circleId = String(rapport?.cercle_id ?? '').trim();
    if (!circleId) {
      throw new TypeError('Le cercle du rapport est obligatoire.');
    }
    values.cercle_id = circleId;
  }
  return values;
}

export async function creerRapportBrouillon(rapport) {
  const values = validerContenuRapport(rapport, { includeCircle: true });
  const { data, error } = await supabase
    .from('rapports')
    .insert({ ...values, statut: 'brouillon' })
    .select('id, reference, cercle_id, statut')
    .single();
  if (error) {
    throw error;
  }
  return data;
}

function erreurRapportNonModifiable() {
  const error = new Error('Ce rapport a changé de statut et ne peut plus être modifié.');
  error.code = 'REPORT_NOT_EDITABLE';
  return error;
}

export async function modifierRapportAgent(id, rapport) {
  if (!id) {
    throw new TypeError('Identifiant de rapport manquant.');
  }
  const values = validerContenuRapport(rapport);
  const { data, error } = await supabase
    .from('rapports')
    .update(values)
    .eq('id', id)
    .in('statut', ['brouillon', 'rejete'])
    .select('id, reference, cercle_id, statut')
    .maybeSingle();
  if (error) {
    throw error;
  }
  if (!data) {
    throw erreurRapportNonModifiable();
  }
  return data;
}

async function lireStatutRapport(id) {
  const { data, error } = await supabase
    .from('rapports')
    .select('id, statut')
    .eq('id', id)
    .maybeSingle();
  if (error) {
    throw error;
  }
  if (!data) {
    const missing = new Error('Rapport introuvable ou accès refusé.');
    missing.code = 'REPORT_ACCESS_DENIED';
    throw missing;
  }
  return data;
}

export async function transmettreRapport(id) {
  if (!id) {
    throw new TypeError('Identifiant de rapport manquant.');
  }
  const current = await lireStatutRapport(id);
  if (!['brouillon', 'rejete'].includes(current.statut)) {
    throw erreurRapportNonModifiable();
  }
  const { data, error } = await supabase
    .from('rapports')
    .update({ statut: 'transmis' })
    .eq('id', id)
    .eq('statut', current.statut)
    .select('id, statut')
    .maybeSingle();
  if (error) {
    throw error;
  }
  if (!data) {
    throw erreurRapportNonModifiable();
  }
  return data;
}

export async function traiterRapport({ id, statut, observationAdmin = '' }) {
  if (!id || !['en_cours', 'valide', 'rejete'].includes(statut)) {
    throw new TypeError('La transition de statut demandée est invalide.');
  }
  const observation = String(observationAdmin ?? '').trim();
  if (statut === 'rejete' && !observation) {
    throw new TypeError('Un commentaire est obligatoire pour rejeter un rapport.');
  }

  const current = await lireStatutRapport(id);
  const transitions = {
    transmis: ['en_cours'],
    en_cours: ['valide', 'rejete'],
  };
  if (!transitions[current.statut]?.includes(statut)) {
    throw new TypeError('Cette transition ne respecte pas le circuit de traitement du rapport.');
  }
  const values = statut === 'rejete'
    ? { statut, observation_admin: observation }
    : { statut };
  const { data, error } = await supabase
    .from('rapports')
    .update(values)
    .eq('id', id)
    .eq('statut', current.statut)
    .select('id, statut, observation_admin')
    .maybeSingle();
  if (error) {
    throw error;
  }
  if (!data) {
    throw new TypeError('Le statut du rapport a changé. Rechargez la fiche avant de le traiter.');
  }
  return data;
}

export async function supprimerBrouillonRapport(id) {
  if (!id) {
    throw new TypeError('Identifiant de rapport manquant.');
  }
  const documents = await listDocumentsRapport(id);
  const { data, error } = await supabase
    .from('rapports')
    .delete()
    .eq('id', id)
    .eq('statut', 'brouillon')
    .select('id')
    .maybeSingle();
  if (error) {
    throw error;
  }
  if (!data) {
    throw erreurRapportNonModifiable();
  }

  const erreursNettoyage = [];
  for (const document of documents) {
    try {
      await supprimerFichierStocke('documents-rapports', document.chemin_storage);
    } catch (errorStockage) {
      console.error('Échec du nettoyage d’une pièce jointe après suppression du brouillon.', errorStockage);
      erreursNettoyage.push(document.nom_fichier);
    }
  }
  if (erreursNettoyage.length) {
    const cleanupError = new Error('Le brouillon a été supprimé, mais certains fichiers stockés n’ont pas pu être nettoyés.');
    cleanupError.code = 'REPORT_STORAGE_CLEANUP_FAILED';
    throw cleanupError;
  }
}

export async function listDocumentsRapport(rapportId) {
  if (!rapportId) {
    throw new TypeError('Identifiant de rapport manquant.');
  }
  const { data, error } = await supabase
    .from('documents_rapports')
    .select(CHAMPS_DOCUMENT)
    .eq('rapport_id', rapportId)
    .order('nom_fichier', { ascending: true });
  if (error) {
    throw error;
  }
  if (!Array.isArray(data)) {
    throw new Error('La liste des pièces jointes retournée par Supabase est invalide.');
  }
  return data;
}

export async function obtenirUrlDocumentRapport(path, nomFichier = '') {
  return creerUrlSignee('documents-rapports', path, nomFichier);
}

export async function ajouterDocumentRapport({ rapportId, cercleId, file }) {
  if (!rapportId || !cercleId) {
    throw new TypeError('Le rapport et le cercle sont obligatoires pour ajouter une pièce jointe.');
  }
  const chemin = await uploadDocumentRapport(cercleId, rapportId, file);
  const { data, error } = await supabase
    .from('documents_rapports')
    .insert({
      rapport_id: rapportId,
      nom_fichier: file.name,
      chemin_storage: chemin,
      type_mime: file.type,
      taille_octets: file.size,
    })
    .select(CHAMPS_DOCUMENT)
    .single();
  if (error) {
    try {
      await supprimerFichierStocke('documents-rapports', chemin);
    } catch (cleanupError) {
      console.error('Échec du nettoyage du document après une erreur de base de données.', cleanupError);
    }
    throw error;
  }
  return data;
}

export async function supprimerDocumentRapport(id) {
  if (!id) {
    throw new TypeError('Identifiant de pièce jointe manquant.');
  }
  const { data, error } = await supabase
    .from('documents_rapports')
    .delete()
    .eq('id', id)
    .select('id, chemin_storage')
    .maybeSingle();
  if (error) {
    throw error;
  }
  if (!data) {
    const denied = new Error('Pièce jointe introuvable ou accès refusé.');
    denied.code = 'REPORT_ACCESS_DENIED';
    throw denied;
  }
  try {
    await supprimerFichierStocke('documents-rapports', data.chemin_storage);
  } catch (errorStockage) {
    console.error('La pièce jointe a été retirée, mais le fichier stocké n’a pas pu être supprimé.', errorStockage);
    const cleanupError = new Error('La pièce jointe est retirée du rapport, mais le fichier stocké n’a pas pu être nettoyé.');
    cleanupError.code = 'REPORT_STORAGE_CLEANUP_FAILED';
    throw cleanupError;
  }
}

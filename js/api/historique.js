import { supabase } from '../supabaseClient.js';

export const PAGE_SIZE = 50;

const TABLES_HISTORIQUE = [
  'associations',
  'cercles',
  'documents_membres',
  'documents_rapports',
  'membres',
  'rapports',
  'utilisateurs',
];
const ACTIONS_HISTORIQUE = ['INSERT', 'UPDATE', 'DELETE'];
let referencesPromise;

function plagePourPage(page, pageSize) {
  if (!Number.isInteger(page) || page < 1 || !Number.isInteger(pageSize) || pageSize < 1) {
    throw new TypeError('Les paramètres de pagination sont invalides.');
  }
  return [(page - 1) * pageSize, page * pageSize - 1];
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

function validerFiltres({ table = '', action = '', fromDate = '', toDate = '' }) {
  if (table && !TABLES_HISTORIQUE.includes(table)) {
    throw new TypeError('La table demandée dans l’historique est invalide.');
  }
  if (action && !ACTIONS_HISTORIQUE.includes(action)) {
    throw new TypeError('L’action demandée dans l’historique est invalide.');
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

function normaliserListe(data, count) {
  if (!Array.isArray(data) || !Number.isInteger(count) || count < 0) {
    throw new Error('La liste de l’historique retournée par Supabase est invalide.');
  }
  return { data, count };
}

async function chargerReferentiels() {
  const [usersResult, circlesResult] = await Promise.all([
    supabase
      .from('utilisateurs')
      .select('id, nom, prenom')
      .order('nom', { ascending: true })
      .order('prenom', { ascending: true }),
    supabase
      .from('cercles')
      .select('id, nom')
      .order('nom', { ascending: true }),
  ]);
  if (usersResult.error) {
    throw usersResult.error;
  }
  if (circlesResult.error) {
    throw circlesResult.error;
  }
  if (!Array.isArray(usersResult.data) || !Array.isArray(circlesResult.data)) {
    throw new Error('Les référentiels de l’historique sont invalides.');
  }

  return {
    utilisateurs: usersResult.data,
    cercles: circlesResult.data,
  };
}

export async function listReferentielsHistorique() {
  if (!referencesPromise) {
    const pending = chargerReferentiels();
    referencesPromise = pending;
    try {
      return await pending;
    } catch (error) {
      if (referencesPromise === pending) {
        referencesPromise = undefined;
      }
      throw error;
    }
  }
  return referencesPromise;
}

export async function listHistorique({
  page = 1,
  pageSize = PAGE_SIZE,
  circleId = '',
  userId = '',
  table = '',
  action = '',
  fromDate = '',
  toDate = '',
} = {}) {
  const [from, to] = plagePourPage(page, pageSize);
  validerFiltres({ table, action, fromDate, toDate });

  let query = supabase
    .from('historique')
    .select(
      'id, utilisateur_id, cercle_id, action, table_cible, enregistrement_id, details, created_at',
      { count: 'exact' },
    )
    .order('created_at', { ascending: false });

  if (circleId) {
    query = query.eq('cercle_id', circleId);
  }
  if (userId) {
    query = query.eq('utilisateur_id', userId);
  }
  if (table) {
    query = query.eq('table_cible', table);
  }
  if (action) {
    query = query.eq('action', action);
  }
  if (fromDate) {
    query = query.gte('created_at', `${fromDate}T00:00:00`);
  }
  if (toDate) {
    query = query.lte('created_at', `${toDate}T23:59:59.999999`);
  }

  const { data, error, count } = await query.range(from, to);
  if (error) {
    throw error;
  }
  return normaliserListe(data, count);
}

export function estErreurAccesHistorique(error) {
  const status = Number(error?.status ?? error?.statusCode);
  const message = String(error?.message ?? '').toLowerCase();
  return error?.code === '42501'
    || error?.code === 'PGRST116'
    || status === 401
    || status === 403
    || /row-level security|permission denied|not authorized/.test(message);
}

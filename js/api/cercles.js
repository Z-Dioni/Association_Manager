import { supabase } from '../supabaseClient.js';

export const PAGE_SIZE = 20;

const CIRCLE_FIELDS = 'id, nom, code, localite, adresse, responsable_nom, responsable_telephone, statut';
const AGENT_FIELDS = 'id, nom, prenom, email, telephone, statut, cercle_id, cercle:cercles(nom, code)';

function rangePourPage(page, pageSize) {
  if (!Number.isInteger(page) || page < 1 || !Number.isInteger(pageSize) || pageSize < 1) {
    throw new TypeError('Les paramètres de pagination sont invalides.');
  }
  return [(page - 1) * pageSize, page * pageSize - 1];
}

function escapeOrSearch(value) {
  return String(value ?? '')
    .trim()
    .replace(/[(),.]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/[%_]/g, '\\$&')
    .trim();
}

function erreurCodeDupliquee(error) {
  if (error?.code === '23505' || /duplicate key|unique constraint/i.test(error?.message ?? '')) {
    const duplicateError = new Error('Ce code de cercle existe déjà. Choisissez un code unique.');
    duplicateError.code = 'CIRCLE_CODE_DUPLICATE';
    throw duplicateError;
  }
  throw error;
}

function normaliserListe(data, count, label) {
  if (!Array.isArray(data)) {
    throw new Error(`La liste ${label} retournée par Supabase est invalide.`);
  }
  if (!Number.isInteger(count) || count < 0) {
    throw new Error(`Le nombre de résultats de ${label} retourné par Supabase est invalide.`);
  }
  return { data, count };
}

export async function listCercles({ page = 1, pageSize = PAGE_SIZE, search = '', status = '' } = {}) {
  const [from, to] = rangePourPage(page, pageSize);
  if (status && !['actif', 'inactif'].includes(status)) {
    throw new TypeError('Le statut de cercle demandé est invalide.');
  }

  let query = supabase
    .from('cercles')
    .select(`${CIRCLE_FIELDS}, membres(count)`, { count: 'exact' })
    .order('nom', { ascending: true });

  if (status) {
    query = query.eq('statut', status);
  }
  const safeSearch = escapeOrSearch(search);
  if (safeSearch) {
    query = query.or(`nom.ilike.%${safeSearch}%,code.ilike.%${safeSearch}%,localite.ilike.%${safeSearch}%`);
  }

  const { data, error, count } = await query.range(from, to);
  if (error) {
    throw error;
  }

  const result = normaliserListe(data, count, 'cercles');
  return {
    ...result,
    data: result.data.map((circle) => ({
      ...circle,
      nombreMembres: Array.isArray(circle.membres)
        ? circle.membres[0]?.count ?? 0
        : circle.membres?.count ?? 0,
    })),
  };
}

export async function getCercle(id) {
  if (!id) {
    throw new TypeError('Identifiant de cercle manquant.');
  }
  const { data, error } = await supabase
    .from('cercles')
    .select(CIRCLE_FIELDS)
    .eq('id', id)
    .maybeSingle();
  if (error) {
    throw error;
  }
  return data;
}

function validateCircleInput(circle) {
  const nom = String(circle?.nom ?? '').trim();
  const code = String(circle?.code ?? '').trim();
  if (!nom || !code) {
    throw new TypeError('Le nom et le code du cercle sont obligatoires.');
  }
  if (!['actif', 'inactif'].includes(circle.statut)) {
    throw new TypeError('Le statut du cercle est invalide.');
  }
  return {
    nom,
    code,
    localite: String(circle.localite ?? '').trim() || null,
    adresse: String(circle.adresse ?? '').trim() || null,
    responsable_nom: String(circle.responsable_nom ?? '').trim() || null,
    responsable_telephone: String(circle.responsable_telephone ?? '').trim() || null,
    statut: circle.statut,
  };
}

export async function createCercle(circle) {
  const values = validateCircleInput(circle);
  const { data, error } = await supabase
    .from('cercles')
    .insert(values)
    .select(CIRCLE_FIELDS)
    .single();
  if (error) {
    erreurCodeDupliquee(error);
  }
  return data;
}

export async function updateCercle(id, circle) {
  if (!id) {
    throw new TypeError('Identifiant de cercle manquant.');
  }
  const values = validateCircleInput(circle);
  const { data, error } = await supabase
    .from('cercles')
    .update(values)
    .eq('id', id)
    .select(CIRCLE_FIELDS)
    .single();
  if (error) {
    erreurCodeDupliquee(error);
  }
  return data;
}

export async function setCercleStatut(id, statut) {
  if (!id || !['actif', 'inactif'].includes(statut)) {
    throw new TypeError('Le cercle ou le statut demandé est invalide.');
  }
  const { data, error } = await supabase
    .from('cercles')
    .update({ statut })
    .eq('id', id)
    .select(CIRCLE_FIELDS)
    .single();
  if (error) {
    throw error;
  }
  return data;
}

export async function listMembresDuCercle(cercleId, { page = 1, pageSize = PAGE_SIZE } = {}) {
  if (!cercleId) {
    throw new TypeError('Identifiant de cercle manquant.');
  }
  const [from, to] = rangePourPage(page, pageSize);
  const { data, error, count } = await supabase
    .from('membres')
    .select('id, code_membre, nom, prenom, telephone, statut, date_enregistrement', { count: 'exact' })
    .eq('cercle_id', cercleId)
    .order('date_enregistrement', { ascending: false })
    .range(from, to);
  if (error) {
    throw error;
  }
  return normaliserListe(data, count, 'membres du cercle');
}

export async function listRapportsDuCercle(cercleId, { page = 1, pageSize = PAGE_SIZE } = {}) {
  if (!cercleId) {
    throw new TypeError('Identifiant de cercle manquant.');
  }
  const [from, to] = rangePourPage(page, pageSize);
  const { data, error, count } = await supabase
    .from('rapports')
    .select('id, reference, titre, type_rapport, date_activite, date_redaction, statut', { count: 'exact' })
    .eq('cercle_id', cercleId)
    .neq('statut', 'brouillon')
    .order('date_redaction', { ascending: false })
    .range(from, to);
  if (error) {
    throw error;
  }
  return normaliserListe(data, count, 'rapports du cercle');
}

export async function listAgentsAffectes(cercleId, { page = 1, pageSize = PAGE_SIZE } = {}) {
  if (!cercleId) {
    throw new TypeError('Identifiant de cercle manquant.');
  }
  const [from, to] = rangePourPage(page, pageSize);
  const { data, error, count } = await supabase
    .from('utilisateurs')
    .select(AGENT_FIELDS, { count: 'exact' })
    .eq('role', 'agent')
    .eq('cercle_id', cercleId)
    .order('nom', { ascending: true })
    .range(from, to);
  if (error) {
    throw error;
  }
  return normaliserListe(data, count, 'agents affectés');
}

export async function searchAgents({ page = 1, pageSize = PAGE_SIZE, search = '' } = {}) {
  const [from, to] = rangePourPage(page, pageSize);
  let query = supabase
    .from('utilisateurs')
    .select(AGENT_FIELDS, { count: 'exact' })
    .eq('role', 'agent')
    .order('nom', { ascending: true });
  const safeSearch = escapeOrSearch(search);
  if (safeSearch) {
    query = query.or(`nom.ilike.%${safeSearch}%,prenom.ilike.%${safeSearch}%,email.ilike.%${safeSearch}%`);
  }
  const { data, error, count } = await query.range(from, to);
  if (error) {
    throw error;
  }
  return normaliserListe(data, count, 'agents');
}

export async function affecterAgent(agentId, cercleId) {
  if (!agentId || !cercleId) {
    throw new TypeError('L’agent et le cercle doivent être précisés.');
  }
  const { data, error } = await supabase
    .from('utilisateurs')
    .update({ cercle_id: cercleId })
    .eq('id', agentId)
    .eq('role', 'agent')
    .select('id, cercle_id')
    .maybeSingle();
  if (error) {
    throw error;
  }
  if (!data) {
    throw new Error('Cet utilisateur ne peut pas être affecté comme agent.');
  }
  return data;
}

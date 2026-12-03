import { envoyerLienReinitialisation } from '../auth.js';
import { supabase } from '../supabaseClient.js';

export const PAGE_SIZE = 20;

const USER_FIELDS = 'id, nom, prenom, email, telephone, role, cercle_id, statut, cercle:cercles(nom, code)';
const CIRCLE_FIELDS = 'id, nom, code, statut';

function rangePourPage(page, pageSize) {
  if (!Number.isInteger(page) || page < 1 || !Number.isInteger(pageSize) || pageSize < 1) {
    throw new TypeError('Les paramètres de pagination sont invalides.');
  }
  return [(page - 1) * pageSize, page * pageSize - 1];
}

function escapeOrSearch(value) {
  return String(value ?? '')
    .trim()
    .replace(/[(),]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/[%_]/g, '\\$&')
    .trim();
}

function normaliserListe(data, count) {
  if (!Array.isArray(data)) {
    throw new Error('La liste des utilisateurs retournée par Supabase est invalide.');
  }
  if (!Number.isInteger(count) || count < 0) {
    throw new Error('Le nombre de résultats retourné par Supabase est invalide.');
  }
  return { data, count };
}

export async function listUtilisateurs({
  page = 1,
  pageSize = PAGE_SIZE,
  search = '',
  role = '',
  status = '',
  circleId = '',
} = {}) {
  const [from, to] = rangePourPage(page, pageSize);
  if (role && !['admin', 'agent'].includes(role)) {
    throw new TypeError('Le rôle demandé est invalide.');
  }
  if (status && !['actif', 'inactif'].includes(status)) {
    throw new TypeError('Le statut demandé est invalide.');
  }

  let query = supabase
    .from('utilisateurs')
    .select(USER_FIELDS, { count: 'exact' })
    .order('nom', { ascending: true })
    .order('prenom', { ascending: true });

  if (role) {
    query = query.eq('role', role);
  }
  if (status) {
    query = query.eq('statut', status);
  }
  if (circleId) {
    query = query.eq('cercle_id', circleId);
  }
  const safeSearch = escapeOrSearch(search);
  if (safeSearch) {
    query = query.or(
      `nom.ilike.%${safeSearch}%,prenom.ilike.%${safeSearch}%,email.ilike.%${safeSearch}%,telephone.ilike.%${safeSearch}%`,
    );
  }

  const { data, error, count } = await query.range(from, to);
  if (error) {
    throw error;
  }
  return normaliserListe(data, count);
}

export async function listCerclesPourAffectation() {
  const { data, error } = await supabase
    .from('cercles')
    .select(CIRCLE_FIELDS)
    .order('nom', { ascending: true });
  if (error) {
    throw error;
  }
  if (!Array.isArray(data)) {
    throw new Error('La liste des cercles retournée par Supabase est invalide.');
  }
  return data;
}

function normaliserChampsUtilisateur(user) {
  const nom = String(user?.nom ?? '').trim();
  const prenom = String(user?.prenom ?? '').trim();
  const telephone = String(user?.telephone ?? '').trim();
  const role = String(user?.role ?? '');
  const statut = String(user?.statut ?? '');
  const cercleId = String(user?.cercle_id ?? '').trim() || null;

  if (!nom || !prenom) {
    throw new TypeError('Le nom et le prénom sont obligatoires.');
  }
  if (!['admin', 'agent'].includes(role)) {
    throw new TypeError('Le rôle sélectionné est invalide.');
  }
  if (!['actif', 'inactif'].includes(statut)) {
    throw new TypeError('Le statut sélectionné est invalide.');
  }
  if (role === 'agent' && statut === 'actif' && !cercleId) {
    const error = new TypeError('Un agent actif doit être affecté à un cercle.');
    error.code = 'ACTIVE_AGENT_REQUIRES_CIRCLE';
    throw error;
  }

  return {
    nom,
    prenom,
    telephone: telephone || null,
    role,
    statut,
    cercle_id: cercleId,
  };
}

export async function updateUtilisateur(id, user, currentUserId) {
  if (!id) {
    throw new TypeError('Identifiant utilisateur manquant.');
  }
  if (id === currentUserId && user?.statut === 'inactif') {
    const error = new TypeError('Vous ne pouvez pas désactiver votre propre compte.');
    error.code = 'SELF_DEACTIVATION';
    throw error;
  }

  const values = normaliserChampsUtilisateur(user);
  const { data, error } = await supabase
    .from('utilisateurs')
    .update(values)
    .eq('id', id)
    .select(USER_FIELDS)
    .maybeSingle();
  if (error) {
    throw error;
  }
  if (!data) {
    throw new Error('Cet utilisateur est introuvable ou ne peut pas être modifié.');
  }
  return data;
}

function functionNonDeployee(error) {
  const status = Number(error?.context?.status ?? error?.status);
  return status === 404 && String(error?.name ?? '').includes('FunctionsHttpError');
}

export async function creerAgent(agent) {
  const email = String(agent?.email ?? '').trim();
  const nom = String(agent?.nom ?? '').trim();
  const prenom = String(agent?.prenom ?? '').trim();
  const telephone = String(agent?.telephone ?? '').trim();
  const cercleId = String(agent?.cercle_id ?? '').trim();
  const temporaryPassword = typeof agent?.mot_de_passe_temporaire === 'string'
    ? agent.mot_de_passe_temporaire
    : '';

  if (!email || !nom || !prenom || !cercleId || !temporaryPassword) {
    throw new TypeError('L’e-mail, le nom, le prénom, le cercle et le mot de passe temporaire sont obligatoires.');
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new TypeError('L’adresse e-mail n’est pas valide.');
  }
  if (temporaryPassword.length < 8) {
    throw new TypeError('Le mot de passe temporaire doit contenir au moins 8 caractères.');
  }

  const { data, error } = await supabase.functions.invoke('creer-agent', {
    body: {
      email,
      nom,
      prenom,
      telephone: telephone || null,
      cercle_id: cercleId,
      mot_de_passe_temporaire: temporaryPassword,
    },
  });
  if (error) {
    if (functionNonDeployee(error)) {
      const missingFunctionError = new Error('La fonction de création des agents n’est pas déployée.');
      missingFunctionError.code = 'AGENT_FUNCTION_NOT_DEPLOYED';
      throw missingFunctionError;
    }
    const status = Number(error?.context?.status ?? error?.status);
    if (status === 400 || status === 403 || status === 409) {
      const functionError = new Error('La fonction a refusé la demande de création.');
      functionError.code = {
        400: 'AGENT_FUNCTION_INVALID_INPUT',
        403: 'AGENT_FUNCTION_FORBIDDEN',
        409: 'AGENT_EMAIL_ALREADY_EXISTS',
      }[status];
      throw functionError;
    }
    throw error;
  }
  if (data?.error || !data?.user) {
    const functionError = new Error('La fonction n’a pas pu créer cet agent.');
    functionError.code = 'AGENT_CREATION_FAILED';
    throw functionError;
  }
  return data.user;
}

export async function envoyerLienReinitialisationUtilisateur(email) {
  return envoyerLienReinitialisation(email);
}

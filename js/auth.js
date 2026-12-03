import { supabase } from './supabaseClient.js';

let prochainMotifDeRedirection = null;

const PAGES_PUBLIQUES = new Set([
  '',
  'index.html',
]);

function estPageAuth() {
  return PAGES_PUBLIQUES.has(window.location.pathname.split('/').pop());
}

function redirigerVersConnexion(motif) {
  const url = new URL('./index.html', window.location.href);
  if (motif) {
    url.searchParams.set('auth', motif);
  }
  window.location.replace(url.href);
}

supabase.auth.onAuthStateChange((event) => {
  if (event !== 'SIGNED_OUT') {
    return;
  }

  const motif = prochainMotifDeRedirection;
  prochainMotifDeRedirection = null;
  if (!estPageAuth()) {
    redirigerVersConnexion(motif === 'signed-out' ? null : motif || 'session-expired');
  }
});

export async function login(email, password) {
  const { data, error } = await supabase.auth.signInWithPassword({
    email: String(email).trim(),
    password,
  });
  if (error) {
    throw error;
  }
  return data;
}

export async function logout({ reason = 'signed-out' } = {}) {
  prochainMotifDeRedirection = reason;
  const { error } = await supabase.auth.signOut();
  if (error) {
    prochainMotifDeRedirection = null;
    throw error;
  }
}

export async function envoyerLienReinitialisation(email) {
  const redirectTo = new URL('./reinitialiser-mot-de-passe.html', window.location.href).href;
  const { data, error } = await supabase.auth.resetPasswordForEmail(String(email).trim(), {
    redirectTo,
  });
  if (error) {
    throw error;
  }
  return data;
}

export async function mettreAJourMotDePasse(nouveau) {
  if (typeof nouveau !== 'string' || nouveau.length < 8) {
    throw new TypeError('Le mot de passe doit contenir au moins 8 caractères.');
  }
  const { data, error } = await supabase.auth.updateUser({ password: nouveau });
  if (error) {
    throw error;
  }
  return data;
}

export async function getSession() {
  const { data, error } = await supabase.auth.getSession();
  if (error) {
    throw error;
  }
  return data.session;
}

export async function getProfile() {
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError) {
    throw userError;
  }
  if (!userData.user) {
    return null;
  }

  const { data, error } = await supabase
    .from('utilisateurs')
    .select('id, nom, prenom, email, telephone, role, cercle_id, statut, cercle:cercles(id, nom, code, localite)')
    .eq('id', userData.user.id)
    .maybeSingle();
  if (error) {
    throw error;
  }
  return data;
}

export function onAuthStateChange(callback) {
  const { data } = supabase.auth.onAuthStateChange(callback);
  return data.subscription;
}

export async function requireAuth({ roles } = {}) {
  let session;
  try {
    session = await getSession();
  } catch (error) {
    console.error('Impossible de vérifier la session.', error);
    redirigerVersConnexion('profile-error');
    return null;
  }

  if (!session) {
    redirigerVersConnexion();
    return null;
  }

  let profile;
  try {
    profile = await getProfile();
  } catch (error) {
    console.error('Impossible de charger le profil utilisateur.', error);
    await terminerSessionEtRediriger('profile-error');
    return null;
  }

  if (!profile) {
    await terminerSessionEtRediriger('profile-missing');
    return null;
  }

  if (profile.statut !== 'actif') {
    await terminerSessionEtRediriger('inactive');
    return null;
  }

  if (!['admin', 'agent'].includes(profile.role)) {
    await terminerSessionEtRediriger('invalid-role');
    return null;
  }

  if (profile.role === 'agent' && !profile.cercle_id) {
    await terminerSessionEtRediriger('missing-circle');
    return null;
  }

  if (roles?.length && !roles.includes(profile.role)) {
    window.location.replace(new URL('./dashboard.html', window.location.href).href);
    return null;
  }

  return profile;
}

async function terminerSessionEtRediriger(motif) {
  try {
    await logout({ reason: motif });
  } catch (error) {
    console.error('Impossible de fermer la session invalide.', error);
  }
  redirigerVersConnexion(motif);
}

export function authErrorMessage(error, context = 'generic') {
  const code = String(error?.code ?? '').toLowerCase();
  const message = String(error?.message ?? '').toLowerCase();

  if (error?.status === 429 || code.includes('rate_limit')) {
    return 'Trop de tentatives. Veuillez patienter avant de réessayer.';
  }

  if (context === 'login') {
    if (code === 'email_not_confirmed' || message.includes('email not confirmed')) {
      return 'Veuillez confirmer votre adresse e-mail avant de vous connecter.';
    }
    if (
      code === 'invalid_credentials'
      || message.includes('invalid login credentials')
      || message.includes('invalid email or password')
    ) {
      return 'Adresse e-mail ou mot de passe incorrect.';
    }
    return 'Connexion impossible pour le moment. Vérifiez vos informations et réessayez.';
  }

  if (context === 'reset-link') {
    return 'Impossible d’envoyer le lien pour le moment. Vérifiez l’adresse saisie et réessayez.';
  }

  if (context === 'update-password') {
    if (code === 'same_password' || message.includes('same password')) {
      return 'Choisissez un mot de passe différent de l’ancien.';
    }
    return 'Impossible de modifier le mot de passe pour le moment. Réessayez.';
  }

  return 'Une erreur est survenue. Veuillez réessayer.';
}

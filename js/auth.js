import { supabase } from './supabaseClient.js';

export async function logout() {
  const { error } = await supabase.auth.signOut();
  if (error) {
    throw error;
  }
}

// Les fonctions d'authentification et de contrôle d'accès seront ajoutées avec les pages.

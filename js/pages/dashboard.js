import { requireAuth } from '../auth.js';
import { renderLayout } from '../ui.js';

const greeting = document.querySelector('#bonjour');
const roleElement = document.querySelector('#role-utilisateur');

async function initialiserDashboard() {
  const profile = await requireAuth({ roles: ['admin', 'agent'] });
  if (!profile) {
    return;
  }

  renderLayout(profile, 'dashboard');
  greeting.textContent = `Bonjour ${profile.prenom || 'et bienvenue'}`;
  roleElement.textContent = profile.role === 'admin' ? 'Administrateur' : 'Agent';
}

initialiserDashboard().catch((error) => {
  console.error('Impossible de charger le tableau de bord.', error);
  greeting.textContent = 'Le tableau de bord est momentanément indisponible.';
});

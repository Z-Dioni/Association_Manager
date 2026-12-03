import {
  authErrorMessage,
  getSession,
  login,
  requireAuth,
} from '../auth.js';

const form = document.querySelector('#form-connexion');
const emailInput = document.querySelector('#email');
const passwordInput = document.querySelector('#mot-de-passe');
const submitButton = document.querySelector('#bouton-connexion');
const messageElement = document.querySelector('#message-auth');
const passwordToggle = document.querySelector('#afficher-mot-de-passe');

const messagesAuth = {
  inactive: 'Compte désactivé ou en attente d’activation.',
  'missing-circle': 'Votre compte agent n’est rattaché à aucun cercle. Veuillez contacter l’administrateur.',
  'profile-missing': 'Votre profil utilisateur est introuvable. Veuillez contacter l’administrateur.',
  'profile-error': 'Impossible de vérifier votre compte pour le moment. Veuillez réessayer.',
  'invalid-role': 'Votre compte n’a pas de rôle autorisé. Veuillez contacter l’administrateur.',
  'session-expired': 'Votre session a expiré. Veuillez vous reconnecter.',
};

function afficherMessage(message, type = 'error') {
  messageElement.textContent = message;
  messageElement.className = `form-message form-message--${type}`;
  messageElement.hidden = false;
}

function initialiserMessageUrl() {
  const params = new URLSearchParams(window.location.search);
  const authMessage = params.get('auth');
  if (authMessage && messagesAuth[authMessage]) {
    afficherMessage(messagesAuth[authMessage]);
  }
  if (authMessage) {
    window.history.replaceState(null, '', window.location.pathname);
  }
}

passwordToggle.addEventListener('click', () => {
  const showPassword = passwordInput.type === 'password';
  passwordInput.type = showPassword ? 'text' : 'password';
  passwordToggle.textContent = showPassword ? 'Masquer' : 'Afficher';
  passwordToggle.setAttribute('aria-label', `${showPassword ? 'Masquer' : 'Afficher'} le mot de passe`);
  passwordToggle.setAttribute('aria-pressed', String(showPassword));
});

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  messageElement.hidden = true;
  if (!form.reportValidity()) {
    return;
  }

  submitButton.disabled = true;
  submitButton.textContent = 'Connexion en cours…';
  try {
    await login(emailInput.value, passwordInput.value);
    window.location.replace('./dashboard.html');
  } catch (error) {
    console.error('Échec de la connexion.', error);
    afficherMessage(authErrorMessage(error, 'login'));
    submitButton.disabled = false;
    submitButton.textContent = 'Se connecter';
  }
});

async function initialiserPage() {
  initialiserMessageUrl();
  try {
    const session = await getSession();
    if (session) {
      const profile = await requireAuth({ roles: ['admin', 'agent'] });
      if (profile) {
        window.location.replace('./dashboard.html');
      }
    }
  } catch (error) {
    console.error('Impossible de vérifier la session existante.', error);
    afficherMessage('Impossible de vérifier votre session. Veuillez recharger la page.');
  }
}

initialiserPage();

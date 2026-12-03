import {
  authErrorMessage,
  mettreAJourMotDePasse,
  onAuthStateChange,
} from '../auth.js';

const form = document.querySelector('#form-nouveau-mot-de-passe');
const passwordInput = document.querySelector('#nouveau-mot-de-passe');
const confirmationInput = document.querySelector('#confirmation-mot-de-passe');
const submitButton = document.querySelector('#bouton-enregistrement');
const messageElement = document.querySelector('#message-auth');
let recoveryAutorisee = false;
let verificationLien;

function afficherMessage(message, type) {
  messageElement.textContent = message;
  messageElement.className = `form-message form-message--${type}`;
  messageElement.hidden = false;
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  messageElement.hidden = true;

  if (!recoveryAutorisee) {
    afficherMessage('Ce lien de réinitialisation est invalide ou a expiré. Demandez un nouveau lien.', 'error');
    return;
  }
  if (!form.reportValidity()) {
    return;
  }
  if (passwordInput.value !== confirmationInput.value) {
    confirmationInput.setCustomValidity('Les mots de passe ne correspondent pas.');
    form.reportValidity();
    confirmationInput.focus();
    return;
  }

  submitButton.disabled = true;
  submitButton.textContent = 'Enregistrement…';
  try {
    await mettreAJourMotDePasse(passwordInput.value);
    afficherMessage('Votre mot de passe a été modifié. Redirection en cours…', 'success');
    window.setTimeout(() => window.location.replace('./dashboard.html'), 1000);
  } catch (error) {
    console.error('Échec de la mise à jour du mot de passe.', error);
    afficherMessage(authErrorMessage(error, 'update-password'), 'error');
    submitButton.disabled = false;
    submitButton.textContent = 'Enregistrer le mot de passe';
  }
});

confirmationInput.addEventListener('input', () => confirmationInput.setCustomValidity(''));

const subscription = onAuthStateChange((event, session) => {
  if (event === 'PASSWORD_RECOVERY' && session) {
    recoveryAutorisee = true;
    window.clearTimeout(verificationLien);
    form.hidden = false;
    afficherMessage('Choisissez un nouveau mot de passe.', 'success');
  }
});

window.addEventListener('pagehide', () => subscription.unsubscribe(), { once: true });

if (window.location.hash.includes('error=')) {
  afficherMessage('Ce lien de réinitialisation est invalide ou a expiré. Demandez un nouveau lien.', 'error');
} else {
  afficherMessage('Vérification du lien de réinitialisation…', 'success');
  verificationLien = window.setTimeout(() => {
    if (!recoveryAutorisee) {
      afficherMessage('Ce lien de réinitialisation est invalide ou a expiré. Demandez un nouveau lien.', 'error');
    }
  }, 1500);
}

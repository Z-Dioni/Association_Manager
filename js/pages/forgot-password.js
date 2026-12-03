import { authErrorMessage, envoyerLienReinitialisation } from '../auth.js';

const form = document.querySelector('#form-reinitialisation');
const emailInput = document.querySelector('#email');
const submitButton = document.querySelector('#bouton-envoi');
const messageElement = document.querySelector('#message-auth');

function afficherMessage(message, type) {
  messageElement.textContent = message;
  messageElement.className = `form-message form-message--${type}`;
  messageElement.hidden = false;
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  messageElement.hidden = true;
  if (!form.reportValidity()) {
    return;
  }

  submitButton.disabled = true;
  submitButton.textContent = 'Envoi en cours…';
  try {
    await envoyerLienReinitialisation(emailInput.value);
    afficherMessage(
      'Si un compte correspond à cette adresse, un lien de réinitialisation vous sera envoyé.',
      'success',
    );
    form.reset();
  } catch (error) {
    console.error('Échec de l’envoi du lien de réinitialisation.', error);
    afficherMessage(authErrorMessage(error, 'reset-link'), 'error');
  } finally {
    submitButton.disabled = false;
    submitButton.textContent = 'Envoyer le lien';
  }
});

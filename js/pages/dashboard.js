import { requireAuth } from '../auth.js';
import { getDashboardStats, getRecentActivities } from '../api/stats.js';
import { formatDateTime, renderLayout, showLoader, hideLoader } from '../ui.js';

const greeting = document.querySelector('#bonjour');
const roleElement = document.querySelector('#role-utilisateur');
const statsContainer = document.querySelector('#cartes-statistiques');
const dashboardError = document.querySelector('#erreur-dashboard');
const chartPanel = document.querySelector('#panneau-graphique');
const chartCanvas = document.querySelector('#graphique-membres');
const chartEmpty = document.querySelector('#graphique-vide');
const chartError = document.querySelector('#erreur-graphique');
const activityRows = document.querySelector('#lignes-activites');
const activityTable = document.querySelector('#table-activites');
const activityEmpty = document.querySelector('#activites-vides');
const activityError = document.querySelector('#erreur-activites');
const nombreFormat = new Intl.NumberFormat('fr-FR');

function afficherErreur(element, message) {
  element.textContent = message;
  element.hidden = false;
}

function creerCarteStatistique(label, value, note) {
  const card = document.createElement('article');
  card.className = 'stat-card';

  const cardLabel = document.createElement('span');
  cardLabel.className = 'stat-card__label';
  cardLabel.textContent = label;

  const cardValue = document.createElement('strong');
  cardValue.className = 'stat-card__value';
  cardValue.textContent = nombreFormat.format(value);

  const cardNote = document.createElement('span');
  cardNote.className = 'stat-card__note';
  cardNote.textContent = note;

  card.append(cardLabel, cardValue, cardNote);
  return card;
}

function afficherCartes(profile, stats) {
  const cards = profile.role === 'admin'
    ? [
      ['Total membres', stats.totalMembres, 'Membres enregistrés'],
      ['Cercles', stats.nombreCercles, 'Cercles de l’association'],
      ['Nouveaux membres du mois', stats.nouveauxMembres, 'Depuis le début du mois'],
      ['Rapports reçus', stats.rapportsRecus, 'Rapports transmis à l’association'],
      ['Rapports en attente', stats.rapportsEnAttente, 'À traiter'],
      ['Rapports validés', stats.rapportsValides, 'Rapports approuvés'],
    ]
    : [
      ['Membres de votre cercle', stats.totalMembres, 'Total enregistré'],
      ['Nouveaux membres du mois', stats.nouveauxMembres, 'Depuis le début du mois'],
      ['Rapports transmis', stats.rapportsTransmis, 'Transmis par votre cercle'],
      ['Rapports en attente', stats.rapportsEnAttente, 'À traiter'],
    ];

  statsContainer.replaceChildren(
    ...cards.map(([label, value, note]) => creerCarteStatistique(label, value, note)),
  );
  statsContainer.hidden = false;
}

function actionLisible(action) {
  const labels = {
    INSERT: 'Création',
    UPDATE: 'Modification',
    DELETE: 'Suppression',
    INSERTION: 'Création',
    MISE_A_JOUR: 'Modification',
    SUPPRESSION: 'Suppression',
  };
  const value = String(action ?? '').trim();
  return labels[value.toUpperCase()] ?? (value || 'Opération');
}

function cibleLisible(cible) {
  const labels = {
    associations: 'association',
    cercles: 'cercle',
    membres: 'membre',
    rapports: 'rapport',
    utilisateurs: 'utilisateur',
  };
  const value = String(cible ?? '').trim();
  return labels[value.toLowerCase()] ?? value;
}

function texteDetails(details) {
  if (details === null || details === undefined || details === '') {
    return '—';
  }
  if (typeof details === 'string') {
    return details;
  }
  try {
    return JSON.stringify(details);
  } catch (error) {
    console.error('Impossible de formater les détails d’une activité.', error);
    return 'Détails indisponibles';
  }
}

function nomUtilisateur(utilisateur) {
  const personne = Array.isArray(utilisateur) ? utilisateur[0] : utilisateur;
  if (!personne) {
    return 'Utilisateur inconnu';
  }
  return [personne.prenom, personne.nom].filter(Boolean).join(' ') || 'Utilisateur inconnu';
}

function creerCellule(label, text) {
  const cell = document.createElement('td');
  cell.dataset.label = label;
  cell.textContent = text;
  return cell;
}

function afficherActivites(activites) {
  activityRows.replaceChildren();
  if (activites.length === 0) {
    activityTable.hidden = true;
    activityEmpty.hidden = false;
    return;
  }

  for (const activity of activites) {
    const row = document.createElement('tr');
    const operation = [activity.action ? actionLisible(activity.action) : '', cibleLisible(activity.table_cible)]
      .filter(Boolean)
      .join(' · ') || 'Opération';
    row.append(
      creerCellule('Date', formatDateTime(activity.created_at) || '—'),
      creerCellule('Opération', operation),
      creerCellule('Détails', texteDetails(activity.details)),
      creerCellule('Utilisateur', nomUtilisateur(activity.utilisateur)),
    );
    activityRows.append(row);
  }

  activityTable.hidden = false;
  activityEmpty.hidden = true;
}

async function afficherGraphique(membresParCercle) {
  chartPanel.hidden = false;
  if (membresParCercle.length === 0) {
    chartCanvas.hidden = true;
    chartEmpty.hidden = false;
    return;
  }

  try {
    const { default: Chart } = await import('https://cdn.jsdelivr.net/npm/chart.js@4.4.4/auto/+esm');
    const primaryColor = getComputedStyle(document.documentElement)
      .getPropertyValue('--color-primary')
      .trim();

    new Chart(chartCanvas, {
      type: 'bar',
      data: {
        labels: membresParCercle.map((item) => item.cercle),
        datasets: [{
          label: 'Membres',
          data: membresParCercle.map((item) => item.nombre),
          backgroundColor: primaryColor,
          borderRadius: 5,
          maxBarThickness: 48,
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: (context) => `${nombreFormat.format(context.parsed.y)} membre(s)`,
            },
          },
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { color: '#51606e' },
          },
          y: {
            beginAtZero: true,
            ticks: { precision: 0, color: '#51606e' },
          },
        },
      },
    });
  } catch (error) {
    console.error('Impossible de charger le graphique des membres.', error);
    chartCanvas.hidden = true;
    afficherErreur(chartError, 'Le graphique est momentanément indisponible.');
  }
}

async function initialiserDashboard() {
  showLoader('Chargement du tableau de bord…');
  try {
    const profile = await requireAuth({ roles: ['admin', 'agent'] });
    if (!profile) {
      return;
    }

    renderLayout(profile, 'dashboard');
    greeting.textContent = `Bonjour ${profile.prenom || 'et bienvenue'}`;
    roleElement.textContent = profile.role === 'admin' ? 'Administrateur' : 'Agent';

    const [statsResult, activitiesResult] = await Promise.allSettled([
      getDashboardStats(profile.role),
      getRecentActivities(),
    ]);

    if (statsResult.status === 'fulfilled') {
      afficherCartes(profile, statsResult.value);
      if (profile.role === 'admin') {
        await afficherGraphique(statsResult.value.membresParCercle);
      }
    } else {
      console.error('Échec du chargement des statistiques du tableau de bord.', statsResult.reason);
      afficherErreur(dashboardError, 'Impossible de charger les statistiques. Veuillez réessayer plus tard.');
    }

    if (activitiesResult.status === 'fulfilled') {
      afficherActivites(activitiesResult.value);
    } else {
      console.error('Échec du chargement des dernières activités.', activitiesResult.reason);
      activityTable.hidden = true;
      afficherErreur(activityError, 'Impossible de charger les dernières activités. Veuillez réessayer plus tard.');
    }
  } finally {
    hideLoader();
  }
}

initialiserDashboard().catch((error) => {
  console.error('Impossible d’initialiser le tableau de bord.', error);
  afficherErreur(dashboardError, 'Le tableau de bord est momentanément indisponible.');
  hideLoader();
});

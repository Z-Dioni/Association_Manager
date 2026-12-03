import { getStatistiques, listCerclesPourStatistiques } from '../api/stats.js';
import { exportStatistiquesPDF } from '../export.js';
import { formatDate, hideLoader, showLoader, toast } from '../ui.js';
import { initialiserPageProtegee } from './protected-page.js';

const form = document.querySelector('#filtres-statistiques');
const startDateInput = document.querySelector('#statistiques-debut');
const endDateInput = document.querySelector('#statistiques-fin');
const circleFilter = document.querySelector('#statistiques-cercle');
const statsCards = document.querySelector('#cartes-statistiques');
const errorElement = document.querySelector('#erreur-statistiques');
const chartErrorElement = document.querySelector('#erreur-graphiques');
const exportButton = document.querySelector('#exporter-statistiques-pdf');
const numberFormat = new Intl.NumberFormat('fr-FR');
const charts = new Map();

const CHART_CONFIGS = [
  {
    key: 'membresParCercle',
    canvasId: 'graphique-membres-cercle',
    emptyId: 'vide-membres-cercle',
    label: 'Membres',
    type: 'bar',
    color: 'primary',
  },
  {
    key: 'membresParSexe',
    canvasId: 'graphique-membres-sexe',
    emptyId: 'vide-membres-sexe',
    label: 'Membres',
    type: 'pie',
    color: 'sex',
  },
  {
    key: 'membresParAge',
    canvasId: 'graphique-membres-age',
    emptyId: 'vide-membres-age',
    label: 'Membres',
    type: 'bar',
    color: 'primary',
  },
  {
    key: 'rapportsParCercle',
    canvasId: 'graphique-rapports-cercle',
    emptyId: 'vide-rapports-cercle',
    label: 'Rapports',
    type: 'bar',
    color: 'secondary',
  },
  {
    key: 'rapportsStatut',
    canvasId: 'graphique-rapports-statut',
    emptyId: 'vide-rapports-statut',
    label: 'Rapports',
    type: 'doughnut',
    color: 'status',
  },
];

let currentStats;
let loadSequence = 0;

function dateLocaleISO(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function creerCarte(label, value, note) {
  const card = document.createElement('article');
  card.className = 'stat-card';
  const cardLabel = document.createElement('span');
  cardLabel.className = 'stat-card__label';
  cardLabel.textContent = label;
  const cardValue = document.createElement('strong');
  cardValue.className = 'stat-card__value';
  cardValue.textContent = numberFormat.format(value);
  const cardNote = document.createElement('span');
  cardNote.className = 'stat-card__note';
  cardNote.textContent = note;
  card.append(cardLabel, cardValue, cardNote);
  return card;
}

function afficherChiffres(stats) {
  statsCards.replaceChildren(
    creerCarte('Effectif total', stats.totalMembres, 'Membres enregistrés'),
    creerCarte('Nouveaux membres', stats.nouveauxMembres, 'Sur la période sélectionnée'),
    creerCarte('Rapports validés', stats.rapportsValides, 'Sur la période sélectionnée'),
    creerCarte('Rapports rejetés', stats.rapportsRejetes, 'Sur la période sélectionnée'),
  );
  statsCards.hidden = false;
}

function detruireGraphiques() {
  for (const chart of charts.values()) {
    chart.destroy();
  }
  charts.clear();
}

function viderGraphiques() {
  detruireGraphiques();
  for (const config of CHART_CONFIGS) {
    const canvas = document.querySelector(`#${config.canvasId}`);
    canvas.hidden = true;
    canvas.parentElement.hidden = true;
    document.querySelector(`#${config.emptyId}`).hidden = true;
  }
}

function couleurTheme(name) {
  return getComputedStyle(document.documentElement)
    .getPropertyValue(name)
    .trim();
}

function dataForChart(stats, config) {
  if (config.key === 'rapportsStatut') {
    return [
      { label: 'Validés', nombre: stats.rapportsValides },
      { label: 'Rejetés', nombre: stats.rapportsRejetes },
    ];
  }
  return stats[config.key];
}

function colorsForChart(config) {
  if (config.color === 'sex') {
    return ['#267451', '#b85467', '#8492a0', '#d2a33e'];
  }
  if (config.color === 'status') {
    return ['#267451', '#b85467'];
  }
  const primary = couleurTheme('--color-primary') || '#224f69';
  return config.color === 'secondary'
    ? ['#527c93', '#7798a9', '#a2bac5', '#c4d2d8']
    : primary;
}

async function afficherGraphiques(stats, requestId) {
  detruireGraphiques();
  chartErrorElement.hidden = true;
  const chartModules = await import('https://cdn.jsdelivr.net/npm/chart.js@4.4.4/auto/+esm');
  if (requestId !== loadSequence) {
    return;
  }
  const Chart = chartModules.default;

  for (const config of CHART_CONFIGS) {
    const canvas = document.querySelector(`#${config.canvasId}`);
    const emptyState = document.querySelector(`#${config.emptyId}`);
    const series = dataForChart(stats, config);
    if (!series.length || series.every((item) => item.nombre === 0)) {
      canvas.hidden = true;
      canvas.parentElement.hidden = true;
      emptyState.hidden = false;
      continue;
    }

    emptyState.hidden = true;
    canvas.hidden = false;
    canvas.parentElement.hidden = false;
    const colors = colorsForChart(config);
    const options = {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        tooltip: {
          callbacks: {
            label: (context) => `${context.label}: ${numberFormat.format(context.parsed.y ?? context.parsed)} ${config.label.toLowerCase()}`,
          },
        },
      },
    };
    if (config.type === 'bar') {
      options.scales = {
        x: { grid: { display: false } },
        y: { beginAtZero: true, ticks: { precision: 0 } },
      };
      options.plugins.legend = { display: false };
    }

    const chart = new Chart(canvas, {
      type: config.type,
      data: {
        labels: series.map((item) => item.label),
        datasets: [{
          label: config.label,
          data: series.map((item) => item.nombre),
          backgroundColor: colors,
          borderRadius: config.type === 'bar' ? 5 : 0,
          maxBarThickness: 48,
        }],
      },
      options,
    });
    charts.set(config.key, chart);
  }
}

function optionsPDF(stats) {
  const selectedCircle = circleFilter.selectedOptions[0];
  const start = formatDate(startDateInput.value);
  const end = formatDate(endDateInput.value);
  const sections = [
    {
      titre: 'Chiffres clés',
      entetes: ['Indicateur', 'Nombre'],
      lignes: [
        ['Effectif total', stats.totalMembres],
        ['Nouveaux membres sur la période', stats.nouveauxMembres],
        ['Rapports validés', stats.rapportsValides],
        ['Rapports rejetés', stats.rapportsRejetes],
      ],
    },
    {
      titre: 'Membres par cercle',
      entetes: ['Cercle', 'Membres'],
      lignes: stats.membresParCercle.map((item) => [item.label, item.nombre]),
    },
    {
      titre: 'Membres par sexe',
      entetes: ['Sexe', 'Membres'],
      lignes: stats.membresParSexe.map((item) => [item.label, item.nombre]),
    },
    {
      titre: 'Membres par tranche d’âge',
      entetes: ['Tranche d’âge', 'Membres'],
      lignes: stats.membresParAge.map((item) => [item.label, item.nombre]),
    },
    {
      titre: 'Rapports par cercle',
      entetes: ['Cercle', 'Rapports'],
      lignes: stats.rapportsParCercle.map((item) => [item.label, item.nombre]),
    },
    {
      titre: 'Rapports validés et rejetés',
      entetes: ['Statut', 'Rapports'],
      lignes: [
        ['Validés', stats.rapportsValides],
        ['Rejetés', stats.rapportsRejetes],
      ],
    },
  ];

  return {
    titre: 'Statistiques de l’association',
    periode: `${start} au ${end}`,
    cercle: circleFilter.value ? selectedCircle.textContent : 'Tous les cercles',
    sections,
  };
}

async function chargerStatistiques() {
  const requestId = ++loadSequence;
  if (!form.reportValidity()) {
    hideLoader();
    return;
  }
  if (startDateInput.value > endDateInput.value) {
    errorElement.textContent = 'La date de début doit précéder ou être égale à la date de fin.';
    errorElement.hidden = false;
    hideLoader();
    return;
  }

  showLoader('Chargement des statistiques…');
  errorElement.hidden = true;
  chartErrorElement.hidden = true;
  statsCards.hidden = true;
  currentStats = null;
  viderGraphiques();
  try {
    const stats = await getStatistiques({
      debut: startDateInput.value,
      fin: endDateInput.value,
      cercleId: circleFilter.value,
    });
    if (requestId !== loadSequence) {
      return;
    }
    currentStats = stats;
    afficherChiffres(stats);
    try {
      await afficherGraphiques(stats, requestId);
    } catch (error) {
      if (requestId !== loadSequence) {
        return;
      }
      console.error('Échec du chargement des graphiques statistiques.', error);
      viderGraphiques();
      chartErrorElement.textContent = 'Les chiffres sont disponibles, mais les graphiques n’ont pas pu être chargés.';
      chartErrorElement.hidden = false;
    }
  } catch (error) {
    if (requestId !== loadSequence) {
      return;
    }
    console.error('Échec du chargement des statistiques.', error);
    viderGraphiques();
    errorElement.textContent = 'Impossible de charger les statistiques. Vérifiez le format des données de get_stats et réessayez.';
    errorElement.hidden = false;
  } finally {
    if (requestId === loadSequence) {
      hideLoader();
    }
  }
}

async function exporterPDF() {
  if (!currentStats) {
    toast('warning', 'Chargez les statistiques avant de les exporter.');
    return;
  }
  exportButton.disabled = true;
  showLoader('Génération du PDF…');
  try {
    exportStatistiquesPDF(optionsPDF(currentStats));
    toast('success', 'Le PDF des statistiques a été généré.');
  } catch (error) {
    console.error('Échec de l’export PDF des statistiques.', error);
    toast('error', error instanceof Error && error.message.startsWith('L’export')
      ? error.message
      : 'Impossible de générer le PDF des statistiques.');
  } finally {
    exportButton.disabled = false;
    hideLoader();
  }
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  chargerStatistiques();
});
exportButton.addEventListener('click', exporterPDF);

async function initialiserPage() {
  showLoader('Vérification des accès…');
  try {
    const profile = await initialiserPageProtegee('statistiques', ['admin']);
    if (!profile) {
      return;
    }
    const today = new Date();
    startDateInput.value = dateLocaleISO(new Date(today.getFullYear(), today.getMonth(), 1));
    endDateInput.value = dateLocaleISO(today);

    const circles = await listCerclesPourStatistiques();
    for (const circle of circles) {
      const option = document.createElement('option');
      option.value = circle.id;
      option.textContent = circle.nom;
      circleFilter.append(option);
    }
    await chargerStatistiques();
  } catch (error) {
    console.error('Impossible d’initialiser les statistiques.', error);
    errorElement.textContent = 'La page des statistiques est momentanément indisponible.';
    errorElement.hidden = false;
  } finally {
    hideLoader();
  }
}

initialiserPage();

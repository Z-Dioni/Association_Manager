import { formatDate, formatDateTime, statusLabel } from './ui.js';

const COLONNES_MEMBRES = [
  { key: 'code_membre', label: 'Code' },
  { key: 'nom', label: 'Nom' },
  { key: 'prenom', label: 'Prénom' },
  { key: 'sexe', label: 'Sexe' },
  { key: 'date_naissance', label: 'Date de naissance' },
  { key: 'telephone', label: 'Téléphone' },
  { key: 'adresse', label: 'Adresse' },
  { key: 'cercle', label: 'Cercle' },
  { key: 'statut', label: 'Statut' },
  { key: 'date_enregistrement', label: 'Date d’enregistrement' },
];

const TYPES_RAPPORT = {
  activite: 'Activité',
  reunion: 'Réunion',
  mensuel: 'Mensuel',
  annuel: 'Annuel',
  special: 'Spécial',
};

function dateFichier(prefixe) {
  const date = new Date();
  const annee = date.getFullYear();
  const mois = String(date.getMonth() + 1).padStart(2, '0');
  const jour = String(date.getDate()).padStart(2, '0');
  return `${prefixe}_${annee}-${mois}-${jour}`;
}

function bibliothequeExcel() {
  const bibliotheque = window.XLSX;
  if (!bibliotheque?.utils || typeof bibliotheque.writeFile !== 'function') {
    throw new Error('L’export Excel n’est pas disponible. Vérifiez votre connexion puis réessayez.');
  }
  return bibliotheque;
}

function documentPDF() {
  const Constructeur = window.jspdf?.jsPDF;
  if (typeof Constructeur !== 'function') {
    throw new Error('L’export PDF n’est pas disponible. Vérifiez votre connexion puis réessayez.');
  }
  const document = new Constructeur({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  if (typeof document.autoTable !== 'function') {
    throw new Error('Le composant de tableau PDF n’est pas disponible. Vérifiez votre connexion puis réessayez.');
  }
  return document;
}

function validerListe(liste, type) {
  if (!Array.isArray(liste)) {
    throw new TypeError(`La liste des ${type} à exporter est invalide.`);
  }
}

function valeursMembres(membres) {
  validerListe(membres, 'membres');
  return membres.map((membre) => ({
    code_membre: membre.code_membre ?? '',
    nom: membre.nom ?? '',
    prenom: membre.prenom ?? '',
    sexe: membre.sexe === 'M' ? 'Masculin' : membre.sexe === 'F' ? 'Féminin' : '',
    date_naissance: formatDate(membre.date_naissance),
    telephone: membre.telephone ?? '',
    adresse: membre.adresse ?? '',
    cercle: membre.cercle?.nom ?? '',
    statut: statusLabel('membre', membre.statut),
    date_enregistrement: formatDate(membre.date_enregistrement),
  }));
}

function ajouterFeuilleExcel({ rows, columns, sheetName, filename }) {
  const library = bibliothequeExcel();
  const worksheet = library.utils.json_to_sheet(rows, {
    header: columns.map((column) => column.key),
  });
  library.utils.sheet_add_aoa(
    worksheet,
    [columns.map((column) => column.label)],
    { origin: 'A1' },
  );
  worksheet['!cols'] = columns.map((column) => ({
    wch: column.width ?? 20,
  }));
  const workbook = library.utils.book_new();
  library.utils.book_append_sheet(workbook, worksheet, sheetName);
  library.writeFile(workbook, filename);
}

export function exportMembresExcel(liste) {
  const rows = valeursMembres(liste);
  ajouterFeuilleExcel({
    rows,
    columns: [
      ...COLONNES_MEMBRES.slice(0, 3).map((column) => ({ ...column, width: 24 })),
      { ...COLONNES_MEMBRES[3], width: 14 },
      { ...COLONNES_MEMBRES[4], width: 18 },
      { ...COLONNES_MEMBRES[5], width: 18 },
      { ...COLONNES_MEMBRES[6], width: 36 },
      { ...COLONNES_MEMBRES[7], width: 24 },
      { ...COLONNES_MEMBRES[8], width: 14 },
      { ...COLONNES_MEMBRES[9], width: 22 },
    ],
    sheetName: 'Membres',
    filename: `${dateFichier('membres')}.xlsx`,
  });
}

export function exportMembresPDF(liste, titre = 'Liste des membres') {
  const rows = valeursMembres(liste);
  const document = documentPDF();
  document.setFontSize(16);
  document.text(String(titre), 14, 16);
  document.setFontSize(9);
  document.text(`Export du ${formatDate(new Date())} · ${rows.length} membre(s)`, 14, 22);
  document.autoTable({
    startY: 28,
    head: [COLONNES_MEMBRES.map((column) => column.label)],
    body: rows.map((row) => COLONNES_MEMBRES.map((column) => row[column.key])),
    styles: { fontSize: 7, cellPadding: 1.6, overflow: 'linebreak' },
    headStyles: { fillColor: [34, 79, 105] },
    margin: { left: 10, right: 10 },
  });
  document.save(`${dateFichier('membres')}.pdf`);
}

export function exportRapportsExcel(liste) {
  validerListe(liste, 'rapports');
  const columns = [
    { key: 'reference', label: 'Référence', width: 20 },
    { key: 'titre', label: 'Titre', width: 36 },
    { key: 'type', label: 'Type', width: 20 },
    { key: 'date_activite', label: 'Date d’activité', width: 18 },
    { key: 'cercle', label: 'Cercle', width: 24 },
    { key: 'statut', label: 'Statut', width: 18 },
    { key: 'date_redaction', label: 'Date de rédaction', width: 22 },
    { key: 'date_transmission', label: 'Date de transmission', width: 22 },
  ];
  const rows = liste.map((rapport) => {
    const circle = Array.isArray(rapport.cercle) ? rapport.cercle[0] : rapport.cercle;
    return {
      reference: rapport.reference ?? '',
      titre: rapport.titre ?? '',
      type: TYPES_RAPPORT[rapport.type_rapport] ?? rapport.type_rapport ?? '',
      date_activite: formatDate(rapport.date_activite),
      cercle: circle?.nom ?? '',
      statut: statusLabel('rapport', rapport.statut),
      date_redaction: formatDateTime(rapport.date_redaction),
      date_transmission: formatDateTime(rapport.date_transmission),
    };
  });
  ajouterFeuilleExcel({
    rows,
    columns,
    sheetName: 'Rapports',
    filename: `${dateFichier('rapports')}.xlsx`,
  });
}

export function exportStatistiquesPDF({ titre, periode, cercle, sections }) {
  if (!Array.isArray(sections)) {
    throw new TypeError('Les tableaux de statistiques à exporter sont invalides.');
  }
  const document = documentPDF();
  document.setFontSize(16);
  document.text(String(titre || 'Statistiques de l’association'), 14, 16);
  document.setFontSize(10);
  document.text(`Période : ${String(periode || 'Toutes')}`, 14, 23);
  document.text(`Cercle : ${String(cercle || 'Tous les cercles')}`, 14, 29);

  let startY = 37;
  for (const section of sections) {
    if (
      !section
      || typeof section.titre !== 'string'
      || !Array.isArray(section.entetes)
      || !Array.isArray(section.lignes)
      || section.lignes.some((row) => !Array.isArray(row) || row.length !== section.entetes.length)
    ) {
      throw new TypeError('Un tableau de statistiques est invalide.');
    }
    if (startY > document.internal.pageSize.getHeight() - 24) {
      document.addPage();
      startY = 16;
    }
    document.setFontSize(11);
    document.text(section.titre, 14, startY);
    document.autoTable({
      startY: startY + 2,
      head: [section.entetes],
      body: section.lignes,
      styles: { fontSize: 8, cellPadding: 2, overflow: 'linebreak' },
      headStyles: { fillColor: [34, 79, 105] },
      margin: { left: 14, right: 14 },
    });
    startY = document.lastAutoTable.finalY + 9;
  }

  document.save(`${dateFichier('statistiques')}.pdf`);
}

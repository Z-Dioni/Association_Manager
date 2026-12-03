import { formatDate, statusLabel } from './ui.js';

const COLONNES_EXPORT = [
  { key: 'code_membre', label: 'Code membre' },
  { key: 'nom', label: 'Nom' },
  { key: 'prenom', label: 'Prénom' },
  { key: 'sexe', label: 'Sexe' },
  { key: 'date_naissance', label: 'Date de naissance' },
  { key: 'telephone', label: 'Téléphone' },
  { key: 'adresse', label: 'Adresse / localité' },
  { key: 'cercle', label: 'Cercle' },
  { key: 'statut', label: 'Statut' },
];

function valeursExport(membres) {
  if (!Array.isArray(membres)) {
    throw new TypeError('La liste des membres à exporter est invalide.');
  }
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
  }));
}

function dateFichier() {
  return new Date().toISOString().slice(0, 10);
}

export function exporterMembresExcel(membres) {
  const bibliotheque = window.XLSX;
  if (!bibliotheque?.utils || typeof bibliotheque.writeFile !== 'function') {
    throw new Error('L’export Excel n’est pas disponible. Vérifiez votre connexion puis réessayez.');
  }

  const lignes = valeursExport(membres);
  const feuille = bibliotheque.utils.json_to_sheet(lignes, {
    header: COLONNES_EXPORT.map((colonne) => colonne.key),
  });
  bibliotheque.utils.sheet_add_aoa(feuille, [COLONNES_EXPORT.map((colonne) => colonne.label)], { origin: 'A1' });
  feuille['!cols'] = [
    { wch: 18 }, { wch: 24 }, { wch: 24 }, { wch: 14 }, { wch: 18 },
    { wch: 18 }, { wch: 36 }, { wch: 24 }, { wch: 14 },
  ];
  const classeur = bibliotheque.utils.book_new();
  bibliotheque.utils.book_append_sheet(classeur, feuille, 'Membres');
  bibliotheque.writeFile(classeur, `membres-${dateFichier()}.xlsx`);
}

export function exporterMembresPdf(membres) {
  const constructeur = window.jspdf?.jsPDF;
  if (typeof constructeur !== 'function') {
    throw new Error('L’export PDF n’est pas disponible. Vérifiez votre connexion puis réessayez.');
  }
  const document = new constructeur({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  if (typeof document.autoTable !== 'function') {
    throw new Error('Le composant de tableau PDF n’est pas disponible. Vérifiez votre connexion puis réessayez.');
  }

  const lignes = valeursExport(membres);
  document.setFontSize(16);
  document.text('Liste des membres', 14, 16);
  document.setFontSize(9);
  document.text(`Export du ${formatDate(new Date())} · ${lignes.length} membre(s)`, 14, 22);
  document.autoTable({
    startY: 28,
    head: [COLONNES_EXPORT.map((colonne) => colonne.label)],
    body: lignes.map((ligne) => COLONNES_EXPORT.map((colonne) => ligne[colonne.key])),
    styles: { fontSize: 8, cellPadding: 2, overflow: 'linebreak' },
    headStyles: { fillColor: [34, 79, 105] },
    margin: { left: 14, right: 14 },
  });
  document.save(`membres-${dateFichier()}.pdf`);
}

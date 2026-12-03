import { supabase } from '../supabaseClient.js';

const STAT_KEYS = {
  totalMembres: ['total_membres', 'membres_total', 'membres_cercle', 'membres_du_cercle'],
  nouveauxMembres: [
    'nouveaux_membres_periode',
    'nouveaux_membres_sur_periode',
    'nouveaux_membres_mois',
    'nouveaux_membres_du_mois',
    'nouveaux_membres',
  ],
  nombreCercles: ['nombre_cercles', 'total_cercles'],
  rapportsRecus: ['rapports_recus', 'total_rapports_recus', 'rapports_transmis'],
  rapportsTransmis: ['rapports_transmis', 'nombre_rapports_transmis', 'rapports_recus'],
  rapportsEnAttente: ['rapports_en_attente', 'rapports_a_traiter'],
  rapportsValides: ['rapports_valides'],
  rapportsRejetes: ['rapports_rejetes', 'nombre_rapports_rejetes'],
  membresParCercle: ['membres_par_cercle', 'repartition_membres_par_cercle'],
  membresParSexe: ['membres_par_sexe', 'repartition_membres_par_sexe', 'repartition_par_sexe'],
  membresParAge: ['membres_par_tranche_age', 'repartition_membres_par_age', 'membres_par_age'],
  rapportsParCercle: ['rapports_par_cercle', 'repartition_rapports_par_cercle'],
};

const SERIES_CONFIG = {
  membresParCercle: {
    labelKeys: ['cercle', 'nom_cercle', 'cercle_nom', 'nom', 'label'],
    valueKeys: ['nombre_membres', 'total_membres', 'nombre', 'total', 'count', 'value'],
  },
  membresParSexe: {
    labelKeys: ['sexe', 'genre', 'label', 'nom'],
    valueKeys: ['nombre_membres', 'total_membres', 'nombre', 'total', 'count', 'value'],
  },
  membresParAge: {
    labelKeys: ['tranche_age', 'tranche', 'age_range', 'groupe_age', 'label', 'nom'],
    valueKeys: ['nombre_membres', 'total_membres', 'nombre', 'total', 'count', 'value'],
  },
  rapportsParCercle: {
    labelKeys: ['cercle', 'nom_cercle', 'cercle_nom', 'nom', 'label'],
    valueKeys: ['nombre_rapports', 'total_rapports', 'nombre', 'total', 'count', 'value'],
  },
};

function dateLocaleISO(date) {
  const annee = date.getFullYear();
  const mois = String(date.getMonth() + 1).padStart(2, '0');
  const jour = String(date.getDate()).padStart(2, '0');
  return `${annee}-${mois}-${jour}`;
}

function lireNombre(stats, keys, label) {
  const key = keys.find((candidate) => Object.hasOwn(stats, candidate));
  if (!key) {
    throw new Error(`La RPC get_stats ne retourne pas la statistique « ${label} ».`);
  }
  const value = stats[key];
  if ((typeof value !== 'number' && typeof value !== 'string') || value === '') {
    throw new Error(`La statistique « ${label} » retournée par get_stats n'est pas un nombre.`);
  }
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0) {
    throw new Error(`La statistique « ${label} » retournée par get_stats est invalide.`);
  }
  return number;
}

function lireMembresParCercle(stats) {
  return lireSeries(stats, 'membresParCercle', 'membres par cercle')
    .map((item) => ({ cercle: item.label, nombre: item.nombre }));
}

function lireSeries(stats, keyName, label) {
  const key = STAT_KEYS[keyName].find((candidate) => Object.hasOwn(stats, candidate));
  if (!key) {
    throw new Error(`La RPC get_stats ne retourne pas la répartition « ${label} ».`);
  }

  const source = stats[key];
  const entries = Array.isArray(source)
    ? source
    : source && typeof source === 'object'
      ? Object.entries(source).map(([nom, valeur]) => ({ label: nom, value: valeur }))
      : null;
  if (!entries) {
    throw new Error(`La RPC get_stats ne retourne pas une liste valide pour « ${label} ».`);
  }

  const config = SERIES_CONFIG[keyName];
  return entries.map((entry) => {
    const item = Array.isArray(entry)
      ? { label: entry[0], value: entry[1] }
      : entry;
    if (!item || typeof item !== 'object') {
      throw new Error(`Une entrée de la répartition « ${label} » est invalide.`);
    }

    let nom = item.label;
    if (nom === undefined) {
      nom = config.labelKeys.map((candidate) => item[candidate]).find((value) => value !== undefined);
    }
    if (nom && typeof nom === 'object') {
      nom = nom.nom ?? nom.label;
    }
    const nombreBrut = item.value
      ?? config.valueKeys.map((candidate) => item[candidate]).find((value) => value !== undefined);
    const nombre = Number(nombreBrut);
    if (typeof nom !== 'string' || !nom.trim() || !Number.isFinite(nombre) || nombre < 0) {
      throw new Error(`Une entrée de la répartition « ${label} » est invalide.`);
    }

    let nomAffiche = nom.trim();
    if (keyName === 'membresParSexe') {
      const sexe = nomAffiche.toUpperCase();
      if (['M', 'H', 'HOMME', 'HOMMES', 'MALE', 'MÂLE'].includes(sexe)) {
        nomAffiche = 'Masculin';
      } else if (['F', 'FEMME', 'FEMMES', 'FEMALE', 'FÉMININ', 'FEMININ'].includes(sexe)) {
        nomAffiche = 'Féminin';
      }
    }
    return { label: nomAffiche, nombre };
  });
}

function dateISOValide(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const [annee, mois, jour] = value.split('-').map(Number);
  const date = new Date(annee, mois - 1, jour);
  return date.getFullYear() === annee
    && date.getMonth() === mois - 1
    && date.getDate() === jour;
}

export async function listCerclesPourStatistiques() {
  const { data, error } = await supabase
    .from('cercles')
    .select('id, nom')
    .order('nom', { ascending: true });
  if (error) {
    throw error;
  }
  if (!Array.isArray(data)) {
    throw new Error('La liste des cercles retournée par Supabase est invalide.');
  }
  return data;
}

export async function getStatistiques({ debut, fin, cercleId = '' } = {}) {
  if (!dateISOValide(debut) || !dateISOValide(fin) || debut > fin) {
    throw new TypeError('La période sélectionnée est invalide.');
  }
  const { data, error } = await supabase.rpc('get_stats', {
    p_cercle: cercleId || null,
    p_debut: debut,
    p_fin: fin,
  });
  if (error) {
    throw error;
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('La RPC get_stats a retourné un résultat invalide.');
  }

  return {
    totalMembres: lireNombre(data, STAT_KEYS.totalMembres, 'effectif total'),
    nouveauxMembres: lireNombre(data, STAT_KEYS.nouveauxMembres, 'nouveaux membres sur la période'),
    membresParCercle: lireSeries(data, 'membresParCercle', 'membres par cercle'),
    membresParSexe: lireSeries(data, 'membresParSexe', 'membres par sexe'),
    membresParAge: lireSeries(data, 'membresParAge', 'membres par tranche d’âge'),
    rapportsParCercle: lireSeries(data, 'rapportsParCercle', 'rapports par cercle'),
    rapportsValides: lireNombre(data, STAT_KEYS.rapportsValides, 'rapports validés'),
    rapportsRejetes: lireNombre(data, STAT_KEYS.rapportsRejetes, 'rapports rejetés'),
  };
}

export async function getDashboardStats(role) {
  if (!['admin', 'agent'].includes(role)) {
    throw new TypeError('Rôle utilisateur inconnu pour charger les statistiques.');
  }

  const maintenant = new Date();
  const debutDuMois = new Date(maintenant.getFullYear(), maintenant.getMonth(), 1);
  const { data, error } = await supabase.rpc('get_stats', {
    p_cercle: null,
    p_debut: dateLocaleISO(debutDuMois),
    p_fin: dateLocaleISO(maintenant),
  });
  if (error) {
    throw error;
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('La RPC get_stats a retourné un résultat invalide.');
  }

  const resultat = {
    totalMembres: lireNombre(data, STAT_KEYS.totalMembres, 'total des membres'),
    nouveauxMembres: lireNombre(data, STAT_KEYS.nouveauxMembres, 'nouveaux membres du mois'),
    rapportsEnAttente: lireNombre(data, STAT_KEYS.rapportsEnAttente, 'rapports en attente'),
  };

  if (role === 'admin') {
    resultat.nombreCercles = lireNombre(data, STAT_KEYS.nombreCercles, 'nombre de cercles');
    resultat.rapportsRecus = lireNombre(data, STAT_KEYS.rapportsRecus, 'rapports reçus');
    resultat.rapportsValides = lireNombre(data, STAT_KEYS.rapportsValides, 'rapports validés');
    resultat.membresParCercle = lireMembresParCercle(data);
  } else {
    resultat.rapportsTransmis = lireNombre(data, STAT_KEYS.rapportsTransmis, 'rapports transmis');
  }

  return resultat;
}

export async function getRecentActivities() {
  const { data, error } = await supabase
    .from('historique')
    .select('id, action, table_cible, details, created_at, utilisateur:utilisateurs(prenom, nom)')
    .order('created_at', { ascending: false })
    .limit(10);
  if (error) {
    throw error;
  }
  if (!Array.isArray(data)) {
    throw new Error('La liste des activités retournée par Supabase est invalide.');
  }
  return data;
}

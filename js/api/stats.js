import { supabase } from '../supabaseClient.js';

const STAT_KEYS = {
  totalMembres: ['total_membres', 'membres_total', 'membres_cercle', 'membres_du_cercle'],
  nouveauxMembres: [
    'nouveaux_membres_mois',
    'nouveaux_membres_du_mois',
    'nouveaux_membres',
  ],
  nombreCercles: ['nombre_cercles', 'total_cercles'],
  rapportsRecus: ['rapports_recus', 'total_rapports_recus', 'rapports_transmis'],
  rapportsTransmis: ['rapports_transmis', 'nombre_rapports_transmis', 'rapports_recus'],
  rapportsEnAttente: ['rapports_en_attente', 'rapports_a_traiter'],
  rapportsValides: ['rapports_valides'],
  membresParCercle: ['membres_par_cercle', 'repartition_membres_par_cercle'],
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
  const key = STAT_KEYS.membresParCercle.find((candidate) => Object.hasOwn(stats, candidate));
  if (!key || !Array.isArray(stats[key])) {
    throw new Error('La RPC get_stats ne retourne pas une liste valide de membres par cercle.');
  }

  return stats[key].map((item) => {
    if (!item || typeof item !== 'object') {
      throw new Error('Une entrée de la répartition des membres par cercle est invalide.');
    }

    const nom = item.cercle
      ?? item.nom_cercle
      ?? item.cercle_nom
      ?? item.nom
      ?? item.label;
    const nomCercle = typeof nom === 'object' && nom !== null ? nom.nom : nom;
    const nombre = item.nombre_membres
      ?? item.total_membres
      ?? item.nombre
      ?? item.total
      ?? item.count;
    const nombreMembres = Number(nombre);
    if (typeof nomCercle !== 'string' || !Number.isFinite(nombreMembres) || nombreMembres < 0) {
      throw new Error('Une entrée de la répartition des membres par cercle est invalide.');
    }
    return { cercle: nomCercle, nombre: nombreMembres };
  });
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

import { supabase } from '../supabaseClient.js';

export const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024;
export const DOCUMENT_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/bmp',
  'image/tiff',
  'image/avif',
  'image/heic',
  'image/heif',
]);

const SIGNED_URL_SECONDS = 300;
const BUCKETS_DOCUMENTS = new Set(['documents-membres', 'documents-rapports']);

function verifierIdentifiants(identifiants) {
  for (const [label, value] of Object.entries(identifiants)) {
    if (typeof value !== 'string' || !value || value.includes('/')) {
      throw new TypeError(`Le chemin de stockage ne contient pas un ${label} valide.`);
    }
  }
}

function nomFichierNettoye(nom) {
  const normalise = String(nom ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/^\.+/, '')
    .replace(/\.{2,}/g, '.')
    .slice(0, 120);
  return normalise || 'document';
}

function identifiantFichierUnique() {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function validerDocument(file) {
  if (!(file instanceof File)) {
    throw new TypeError('Sélectionnez un fichier valide.');
  }
  if (!DOCUMENT_MIME_TYPES.has(file.type)) {
    throw new TypeError('Les pièces jointes doivent être au format PDF ou image pris en charge.');
  }
  if (file.size > MAX_DOCUMENT_BYTES) {
    throw new TypeError('Chaque pièce jointe doit faire 5 Mo maximum.');
  }
}

export function validerDocumentMembre(file) {
  validerDocument(file);
}

export function validerDocumentRapport(file) {
  validerDocument(file);
}

export async function uploadPhotoMembre(cercleId, membreId, blob) {
  verifierIdentifiants({ cercle: cercleId, membre: membreId });
  if (!(blob instanceof Blob) || blob.type !== 'image/jpeg') {
    throw new TypeError('La photo doit être une image JPEG préparée avant son envoi.');
  }

  const path = `${cercleId}/${membreId}/photo.jpg`;
  const { data, error } = await supabase.storage
    .from('photos-membres')
    .upload(path, blob, { contentType: 'image/jpeg', upsert: true });
  if (error) {
    throw error;
  }
  return data.path;
}

async function uploadDocument(bucket, cercleId, recordId, file) {
  verifierIdentifiants({ cercle: cercleId, enregistrement: recordId });
  validerDocument(file);
  const nom = nomFichierNettoye(file.name);
  const identifiant = identifiantFichierUnique();
  const point = nom.lastIndexOf('.');
  const nomUnique = point > 0
    ? `${nom.slice(0, point)}-${identifiant}${nom.slice(point)}`
    : `${nom}-${identifiant}`;
  const path = `${cercleId}/${recordId}/${nomUnique}`;
  const { data, error } = await supabase.storage
    .from(bucket)
    .upload(path, file, { contentType: file.type, upsert: false });
  if (error) {
    throw error;
  }
  return data.path;
}

export async function uploadDocumentMembre(cercleId, membreId, file) {
  return uploadDocument('documents-membres', cercleId, membreId, file);
}

export async function uploadDocumentRapport(cercleId, rapportId, file) {
  return uploadDocument('documents-rapports', cercleId, rapportId, file);
}

export async function creerUrlSignee(bucket, path, downloadName = '') {
  if (!['photos-membres', ...BUCKETS_DOCUMENTS].includes(bucket) || !path) {
    throw new TypeError('Le fichier demandé est invalide.');
  }
  const { data, error } = await supabase.storage
    .from(bucket)
    .createSignedUrl(
      path,
      SIGNED_URL_SECONDS,
      downloadName ? { download: nomFichierNettoye(downloadName) } : undefined,
    );
  if (error) {
    throw error;
  }
  if (!data?.signedUrl) {
    throw new Error('Supabase n’a pas retourné de lien temporaire pour le fichier.');
  }
  return data.signedUrl;
}

export async function supprimerFichierStocke(bucket, path) {
  if (!['photos-membres', ...BUCKETS_DOCUMENTS].includes(bucket) || !path) {
    throw new TypeError('Le fichier à supprimer est invalide.');
  }
  const { error } = await supabase.storage.from(bucket).remove([path]);
  if (error) {
    throw error;
  }
}

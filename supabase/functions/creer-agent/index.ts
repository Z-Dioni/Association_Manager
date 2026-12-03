import { createClient } from "npm:@supabase/supabase-js@2.45.4";

type AgentInput = {
  email: string;
  nom: string;
  prenom: string;
  telephone: string | null;
  cercle_id: string;
  mot_de_passe_temporaire: string;
};

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CORS_HEADERS = {
  "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Max-Age": "86400",
  "Vary": "Origin",
};

function jsonResponse(
  status: number,
  payload: Record<string, unknown>,
  corsHeaders: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...corsHeaders,
    },
  });
}

function allowedOrigins(): Set<string> {
  return new Set(
    (Deno.env.get("ALLOWED_ORIGINS") ?? "")
      .split(",")
      .map((origin) => origin.trim())
      .filter(Boolean),
  );
}

function corsHeadersFor(origin: string, origins: Set<string>): Record<string, string> | null {
  if (!origin || !origins.has(origin)) {
    return null;
  }
  return {
    ...CORS_HEADERS,
    "Access-Control-Allow-Origin": origin,
  };
}

function validateInput(value: unknown): { input?: AgentInput; error?: string } {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return { error: "Le corps de la requête doit être un objet JSON." };
  }

  const body = value as Record<string, unknown>;
  if (
    typeof body.email !== "string"
    || typeof body.nom !== "string"
    || typeof body.prenom !== "string"
    || typeof body.cercle_id !== "string"
    || typeof body.mot_de_passe_temporaire !== "string"
  ) {
    return { error: "Les champs e-mail, nom, prénom, cercle et mot de passe temporaire sont obligatoires." };
  }

  const email = body.email.trim().toLowerCase();
  const nom = body.nom.trim();
  const prenom = body.prenom.trim();
  const cercleId = body.cercle_id.trim();
  const temporaryPassword = body.mot_de_passe_temporaire;
  const telephone = body.telephone === undefined || body.telephone === null
    ? null
    : typeof body.telephone === "string"
      ? body.telephone.trim() || null
      : undefined;

  if (!email || email.length > 254 || !EMAIL_PATTERN.test(email)) {
    return { error: "L’adresse e-mail est invalide." };
  }
  if (!nom || nom.length > 120 || !prenom || prenom.length > 120) {
    return { error: "Le nom et le prénom sont obligatoires (120 caractères maximum)." };
  }
  if (telephone === undefined || (telephone && telephone.length > 40)) {
    return { error: "Le numéro de téléphone est invalide (40 caractères maximum)." };
  }
  if (!UUID_PATTERN.test(cercleId)) {
    return { error: "L’identifiant du cercle doit être un UUID valide." };
  }
  if (temporaryPassword.length < 8) {
    return { error: "Le mot de passe temporaire doit contenir au moins 8 caractères." };
  }

  return {
    input: {
      email,
      nom,
      prenom,
      telephone,
      cercle_id: cercleId,
      mot_de_passe_temporaire: temporaryPassword,
    },
  };
}

function isDuplicateEmailError(error: { code?: string; message?: string }): boolean {
  return error.code === "email_exists"
    || error.code === "user_already_exists"
    || /already registered|already exists|email exists/i.test(error.message ?? "");
}

Deno.serve(async (request: Request): Promise<Response> => {
  const origin = request.headers.get("origin") ?? "";
  const origins = allowedOrigins();
  const corsHeaders = corsHeadersFor(origin, origins);
  if (!corsHeaders) {
    return jsonResponse(403, { error: "Origine non autorisée." });
  }

  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders });
  }
  if (request.method !== "POST") {
    return jsonResponse(405, { error: "Méthode non autorisée." }, {
      ...corsHeaders,
      Allow: "POST, OPTIONS",
    });
  }

  const authorization = request.headers.get("Authorization");
  const bearerMatch = authorization?.match(/^Bearer\s+(\S+)$/i);
  if (!authorization || !bearerMatch) {
    return jsonResponse(401, { error: "Authentification requise." }, corsHeaders);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    console.error("Configuration Supabase manquante pour creer-agent.");
    return jsonResponse(500, { error: "La fonction est mal configurée." }, corsHeaders);
  }

  try {
    const callerClient = createClient(supabaseUrl, anonKey, {
      auth: {
        autoRefreshToken: false,
        detectSessionInUrl: false,
        persistSession: false,
      },
      global: {
        headers: { Authorization: authorization },
      },
    });
    const { data: authData, error: authError } = await callerClient.auth.getUser(bearerMatch[1]);
    if (authError || !authData.user) {
      return jsonResponse(401, { error: "La session est invalide ou expirée." }, corsHeaders);
    }

    const { data: callerProfile, error: profileError } = await callerClient
      .from("utilisateurs")
      .select("role, statut")
      .eq("id", authData.user.id)
      .maybeSingle();
    if (profileError) {
      console.error("Échec de lecture du profil appelant.", profileError.code ?? "unknown");
      return jsonResponse(500, { error: "Impossible de vérifier le profil administrateur." }, corsHeaders);
    }
    if (!callerProfile || callerProfile.role !== "admin" || callerProfile.statut !== "actif") {
      return jsonResponse(403, { error: "Réservé aux administrateurs actifs." }, corsHeaders);
    }

    let requestBody: unknown;
    try {
      requestBody = await request.json();
    } catch {
      return jsonResponse(400, { error: "Le corps de la requête doit être un JSON valide." }, corsHeaders);
    }
    const validation = validateInput(requestBody);
    if (!validation.input) {
      return jsonResponse(400, { error: validation.error ?? "Les données fournies sont invalides." }, corsHeaders);
    }

    const input = validation.input;
    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: {
        autoRefreshToken: false,
        detectSessionInUrl: false,
        persistSession: false,
      },
    });
    const { data: created, error: createError } = await adminClient.auth.admin.createUser({
      email: input.email,
      password: input.mot_de_passe_temporaire,
      email_confirm: true,
      user_metadata: {
        nom: input.nom,
        prenom: input.prenom,
        telephone: input.telephone,
      },
    });
    if (createError || !created.user) {
      if (createError) {
        console.error("Échec de création Auth.", createError.code ?? createError.status ?? "unknown");
      }
      if (createError && isDuplicateEmailError(createError)) {
        return jsonResponse(409, { error: "Cette adresse e-mail est déjà utilisée." }, corsHeaders);
      }
      if (createError && [400, 422].includes(createError.status ?? 0)) {
        return jsonResponse(400, { error: "Les informations du compte ne sont pas valides." }, corsHeaders);
      }
      return jsonResponse(500, { error: "Impossible de créer le compte agent." }, corsHeaders);
    }

    const { data: updatedProfile, error: updateError } = await adminClient
      .from("utilisateurs")
      .update({
        email: input.email,
        nom: input.nom,
        prenom: input.prenom,
        telephone: input.telephone,
        role: "agent",
        cercle_id: input.cercle_id,
        statut: "actif",
      })
      .eq("id", created.user.id)
      .select("id")
      .maybeSingle();

    if (updateError || !updatedProfile) {
      console.error("Échec de mise à jour du profil agent.", updateError?.code ?? "profile-not-found");
      const { error: rollbackError } = await adminClient.auth.admin.deleteUser(created.user.id);
      if (rollbackError) {
        console.error("Échec du rollback Auth.", rollbackError.code ?? rollbackError.status ?? "unknown");
        return jsonResponse(
          500,
          { error: "Le profil n’a pas pu être créé et le compte Auth n’a pas pu être supprimé automatiquement. Une intervention est nécessaire." },
          corsHeaders,
        );
      }
      if (updateError?.code === "23503") {
        return jsonResponse(400, { error: "Le cercle sélectionné n’existe pas." }, corsHeaders);
      }
      return jsonResponse(500, { error: "Le profil n’a pas pu être créé. Le compte Auth a été supprimé." }, corsHeaders);
    }

    return jsonResponse(201, {
      user: {
        id: created.user.id,
        email: input.email,
      },
    }, corsHeaders);
  } catch (error) {
    console.error("Erreur interne de creer-agent.", error instanceof Error ? error.name : "unknown");
    return jsonResponse(500, { error: "Une erreur interne est survenue. Réessayez plus tard." }, corsHeaders);
  }
});

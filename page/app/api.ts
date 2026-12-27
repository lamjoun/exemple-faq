/**
 * Accès à l'API des sources de l'agent (sites FAQ et documents).
 * Le chat, lui, passe par la route Next /api/agent/api (creerRoute).
 */

export const API_AGENT = (
  process.env.NEXT_PUBLIC_AGENT_URL || "http://127.0.0.1:8080"
).replace(/\/$/, "");

export type Site = {
  id: string;
  nom: string;
  url: string;
  theme: string;
  description: string;
  questions: string[];
  ajoute: boolean;
  morceaux: number;
};

export type DocumentImporte = {
  id: string;
  nom: string;
  type: string;
  taille: number;
  morceaux: number;
  questions: string[];
  ajoute_le?: string;
};

async function lire<T>(reponse: Response): Promise<T> {
  const donnees = await reponse.json().catch(() => null);
  if (!reponse.ok) {
    const brut = donnees && (donnees.detail || donnees.erreur);
    const message =
      typeof brut === "string" && brut.trim()
        ? brut
        : `Erreur HTTP ${reponse.status}`;
    throw new Error(message);
  }
  return donnees as T;
}

export async function chargerSources(): Promise<{
  sites: Site[];
  documents: DocumentImporte[];
}> {
  return lire(
    await fetch(`${API_AGENT}/sources`, { cache: "no-store" }),
  );
}

export async function ajouterSite(url: string): Promise<Site> {
  return lire(
    await fetch(`${API_AGENT}/sites`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ url }),
    }),
  );
}

export async function supprimerSite(id: string): Promise<void> {
  await lire(
    await fetch(`${API_AGENT}/sites/${encodeURIComponent(id)}`, {
      method: "DELETE",
    }),
  );
}

export async function envoyerDocument(fichier: File): Promise<DocumentImporte> {
  const formulaire = new FormData();
  formulaire.append("fichier", fichier);
  return lire(
    await fetch(`${API_AGENT}/documents`, {
      method: "POST",
      body: formulaire,
    }),
  );
}

export async function supprimerDocument(id: string): Promise<void> {
  await lire(
    await fetch(`${API_AGENT}/documents/${encodeURIComponent(id)}`, {
      method: "DELETE",
    }),
  );
}

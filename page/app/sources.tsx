"use client";

import { useRef, useState } from "react";

import type { DocumentImporte, Site } from "./api";

type ProprietesSources = {
  sites: Site[];
  documents: DocumentImporte[];
  selection: string | null;
  erreurChargement?: string | null;
  onSelectionner: (id: string | null) => void;
  onAjouterSite: (url: string) => Promise<void>;
  onSupprimerSite: (id: string) => Promise<void>;
  onEnvoyerDocument: (fichier: File) => Promise<void>;
  onSupprimerDocument: (id: string) => Promise<void>;
};

function messageErreur(erreur: unknown): string {
  return erreur instanceof Error ? erreur.message : "Une erreur est survenue.";
}

export function PanneauSources({
  sites,
  documents,
  selection,
  erreurChargement,
  onSelectionner,
  onAjouterSite,
  onSupprimerSite,
  onEnvoyerDocument,
  onSupprimerDocument,
}: ProprietesSources) {
  const [url, setUrl] = useState("");
  const [envoiSite, setEnvoiSite] = useState(false);
  const [erreurSite, setErreurSite] = useState<string | null>(null);
  const [succesSite, setSuccesSite] = useState<string | null>(null);

  const [fichier, setFichier] = useState<File | null>(null);
  const [envoiDoc, setEnvoiDoc] = useState(false);
  const [erreurDoc, setErreurDoc] = useState<string | null>(null);
  const [succesDoc, setSuccesDoc] = useState<string | null>(null);
  const fichierRef = useRef<HTMLInputElement>(null);

  async function ajouterSite() {
    const propre = url.trim();
    if (!propre || envoiSite) return;
    setEnvoiSite(true);
    setErreurSite(null);
    setSuccesSite(null);
    try {
      await onAjouterSite(propre);
      setUrl("");
      setSuccesSite("Site indexé et sélectionné.");
    } catch (erreur) {
      setErreurSite(messageErreur(erreur));
    } finally {
      setEnvoiSite(false);
    }
  }

  async function supprimerSite(id: string, nom: string) {
    setErreurSite(null);
    setSuccesSite(null);
    try {
      await onSupprimerSite(id);
      setSuccesSite(`« ${nom} » retiré de l'index.`);
    } catch (erreur) {
      setErreurSite(messageErreur(erreur));
    }
  }

  async function envoyerDocument() {
    if (!fichier || envoiDoc) return;
    setEnvoiDoc(true);
    setErreurDoc(null);
    setSuccesDoc(null);
    const nom = fichier.name;
    try {
      await onEnvoyerDocument(fichier);
      setFichier(null);
      if (fichierRef.current) fichierRef.current.value = "";
      setSuccesDoc(`« ${nom} » importé, indexé et sélectionné.`);
    } catch (erreur) {
      setErreurDoc(messageErreur(erreur));
    } finally {
      setEnvoiDoc(false);
    }
  }

  async function supprimerDocument(id: string, nom: string) {
    setErreurDoc(null);
    setSuccesDoc(null);
    try {
      await onSupprimerDocument(id);
      setSuccesDoc(`« ${nom} » retiré de l'index.`);
    } catch (erreur) {
      setErreurDoc(messageErreur(erreur));
    }
  }

  return (
    <div className="sources">
      <div className="sources-entete">
        <p className="sources-surtitre">Espace documentaire</p>
        <h2>Sources</h2>
        <p className="sources-compteur">
          {sites.length} sites · {documents.length} document
          {documents.length > 1 ? "s" : ""}
        </p>
      </div>

      {erreurChargement && (
        <p className="sources-erreur" role="alert">
          {erreurChargement}
        </p>
      )}

      <section className="sources-section" aria-label="Sites FAQ">
        <h3>Sites FAQ</h3>
        <ul className="sources-liste">
          <li>
            <button
              type="button"
              className={
                selection === null ? "sources-item actif" : "sources-item"
              }
              onClick={() => onSelectionner(null)}
            >
              <span className="sources-puce sources-puce-tous">∗</span>
              <span className="sources-item-texte">
                <strong>Toutes les sources</strong>
                <small>Sites FAQ et documents importés</small>
              </span>
              {selection === null && <span className="sources-coche">✓</span>}
            </button>
          </li>

          {sites.map((site) => (
            <li key={site.id} className="sources-ligne">
              <button
                type="button"
                className={
                  selection === site.id
                    ? "sources-item actif"
                    : "sources-item"
                }
                onClick={() => onSelectionner(site.id)}
                title={site.description || site.url}
              >
                <span className="sources-puce">
                  {(site.theme || "S").slice(0, 1).toUpperCase()}
                </span>
                <span className="sources-item-texte">
                  <strong>{site.nom}</strong>
                  <small>
                    {site.theme} · {site.morceaux} extraits
                    {site.ajoute ? " · ajouté" : ""}
                  </small>
                </span>
                {selection === site.id && (
                  <span className="sources-coche">✓</span>
                )}
              </button>
              {site.ajoute && (
                <button
                  type="button"
                  className="sources-supprimer"
                  onClick={() => void supprimerSite(site.id, site.nom)}
                  title={`Supprimer ${site.nom}`}
                  aria-label={`Supprimer ${site.nom}`}
                >
                  ×
                </button>
              )}
            </li>
          ))}
        </ul>

        <form
          className="sources-ajout"
          onSubmit={(e) => {
            e.preventDefault();
            void ajouterSite();
          }}
        >
          <input
            type="text"
            inputMode="url"
            aria-label="URL du site à ajouter"
            placeholder="https://exemple.fr/faq"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            disabled={envoiSite}
          />
          <button type="submit" disabled={envoiSite || !url.trim()}>
            {envoiSite ? "Indexation…" : "Ajouter"}
          </button>
        </form>
        {erreurSite && (
          <p className="sources-erreur" role="alert">
            {erreurSite}
          </p>
        )}
        {succesSite && (
          <p className="sources-succes" role="status">
            {succesSite}
          </p>
        )}
      </section>

      <section className="sources-section" aria-label="Documents importés">
        <h3>Documents</h3>
        {documents.length === 0 ? (
          <p className="sources-vide">
            Aucun document importé. Ajoutez un PDF, un DOCX ou un TXT pour
            l'interroger.
          </p>
        ) : (
          <ul className="sources-liste">
            {documents.map((document) => (
              <li key={document.id} className="sources-ligne">
                <button
                  type="button"
                  className={
                    selection === document.id
                      ? "sources-item actif"
                      : "sources-item"
                  }
                  onClick={() => onSelectionner(document.id)}
                  title={document.nom}
                >
                  <span className="sources-doc-type">
                    {document.type.toUpperCase()}
                  </span>
                  <span className="sources-item-texte">
                    <strong>{document.nom}</strong>
                    <small>
                      {document.type.toUpperCase()} · {document.morceaux} extraits
                    </small>
                  </span>
                  {selection === document.id && (
                    <span className="sources-coche">✓</span>
                  )}
                </button>
                <button
                  type="button"
                  className="sources-supprimer"
                  onClick={() =>
                    void supprimerDocument(document.id, document.nom)
                  }
                  title={`Supprimer ${document.nom}`}
                  aria-label={`Supprimer ${document.nom}`}
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        )}

        <form
          className="sources-upload"
          onSubmit={(e) => {
            e.preventDefault();
            void envoyerDocument();
          }}
        >
          <input
            ref={fichierRef}
            type="file"
            accept=".pdf,.docx,.txt"
            aria-label="Document à importer"
            onChange={(e) => setFichier(e.target.files?.[0] ?? null)}
            disabled={envoiDoc}
          />
          <button type="submit" disabled={!fichier || envoiDoc}>
            {envoiDoc ? "Analyse…" : "Importer le document"}
          </button>
        </form>
        <p className="sources-aide">
          PDF, DOCX ou TXT · 10 Mo maximum
        </p>
        {erreurDoc && (
          <p className="sources-erreur" role="alert">
            {erreurDoc}
          </p>
        )}
        {succesDoc && (
          <p className="sources-succes" role="status">
            {succesDoc}
          </p>
        )}
      </section>
    </div>
  );
}

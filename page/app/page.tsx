"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { Discussion } from "../chat/react/Discussion";
import { PanneauSources } from "./sources";
import {
  API_AGENT,
  ajouterSite,
  chargerSources,
  envoyerDocument,
  supprimerDocument,
  supprimerSite,
  type DocumentImporte,
  type Site,
} from "./api";

const QUESTIONS_GENERALES = [
  "Quels sont les points clés des sites FAQ ?",
  "Comment fonctionne le prélèvement à la source ?",
  "Quel est le montant du dépôt de garantie ?",
];

function echapperRegex(texte: string): string {
  return texte.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function rendreSegment(segment: string, noms: string[], cle: string) {
  if (noms.length === 0) return segment;
  const motif = new RegExp(`(${noms.map(echapperRegex).join("|")})`, "g");
  return segment.split(motif).map((morceau, index) =>
    noms.includes(morceau) ? (
      <span key={`${cle}-${index}`} className="citation">
        {morceau}
      </span>
    ) : (
      morceau
    ),
  );
}

function rendreLigne(ligne: string, noms: string[], index: number) {
  const jetons = ligne
    .split(/(\[[^\]\n]{2,120}\]|\*\*[^*\n]{1,200}\*\*)/g)
    .filter(Boolean);
  return (
    <p key={index}>
      {jetons.map((jeton, i) => {
        if (jeton.startsWith("[") && jeton.endsWith("]")) {
          return (
            <span key={i} className="citation">
              {jeton.slice(1, -1)}
            </span>
          );
        }
        if (jeton.startsWith("**") && jeton.endsWith("**")) {
          return (
            <strong key={i}>
              {rendreSegment(jeton.slice(2, -2), noms, `g${i}`)}
            </strong>
          );
        }
        return (
          <span key={i}>{rendreSegment(jeton, noms, `t${i}`)}</span>
        );
      })}
    </p>
  );
}

function rendreReponse(texte: string, noms: string[]) {
  return texte
    .split(/\n+/)
    .filter((ligne) => ligne.trim())
    .map((ligne, index) => rendreLigne(ligne, noms, index));
}

export default function Page() {
  const [sites, setSites] = useState<Site[]>([]);
  const [documents, setDocuments] = useState<DocumentImporte[]>([]);
  const [selection, setSelection] = useState<string | null>(null);
  const [erreurChargement, setErreurChargement] = useState<string | null>(null);

  useEffect(() => {
    let actif = true;
    chargerSources()
      .then((donnees) => {
        if (!actif) return;
        setSites(donnees.sites ?? []);
        setDocuments(donnees.documents ?? []);
        setErreurChargement(null);
      })
      .catch(() => {
        if (!actif) return;
        setErreurChargement(
          `Serveur documentaire injoignable (${API_AGENT}). Vérifiez que l'agent est lancé sur le port 8080.`,
        );
      });
    return () => {
      actif = false;
    };
  }, []);

  const siteSelectionne = useMemo(
    () => sites.find((site) => site.id === selection) ?? null,
    [sites, selection],
  );

  const documentSelectionne = useMemo(
    () => documents.find((document) => document.id === selection) ?? null,
    [documents, selection],
  );

  const sourceSelectionnee = siteSelectionne ?? documentSelectionne;

  const suggestions = useMemo(() => {
    if (siteSelectionne) return siteSelectionne.questions;
    if (documentSelectionne) {
      return documentSelectionne.questions?.length
        ? documentSelectionne.questions
        : QUESTIONS_GENERALES;
    }
    const base = sites
      .slice(0, 3)
      .map((site) => site.questions[0])
      .filter((question): question is string => Boolean(question));
    if (documents.length > 0) {
      base.push("Que contient mon document importé ?");
    }
    return base.length > 0 ? base : QUESTIONS_GENERALES;
  }, [siteSelectionne, documentSelectionne, sites, documents]);

  const ajouter = useCallback(async (url: string) => {
    const site = await ajouterSite(url);
    setSites((precedents) => [...precedents, site]);
    setSelection(site.id);
  }, []);

  const retirerSite = useCallback(
    async (id: string) => {
      await supprimerSite(id);
      setSites((precedents) => precedents.filter((site) => site.id !== id));
      setSelection((courante) => (courante === id ? null : courante));
    },
    [],
  );

  const envoyerDoc = useCallback(async (fichier: File) => {
    const document = await envoyerDocument(fichier);
    setDocuments((precedents) => [...precedents, document]);
    setSelection(document.id);
  }, []);

  const retirerDoc = useCallback(async (id: string) => {
    await supprimerDocument(id);
    setDocuments((precedents) =>
      precedents.filter((document) => document.id !== id),
    );
    setSelection((courante) => (courante === id ? null : courante));
  }, []);

  const preparerMessage = useCallback(
    (question: string) =>
      sourceSelectionnee
        ? `(Source : ${sourceSelectionnee.nom}) ${question}`
        : question,
    [sourceSelectionnee],
  );

  const nomsSources = useMemo(() => {
    const noms = [
      ...sites.map((site) => site.nom),
      ...documents.map((document) => document.nom),
    ];
    return Array.from(new Set(noms)).sort((a, b) => b.length - a.length);
  }, [sites, documents]);
  const afficherReponse = useCallback(
    (texte: string) => rendreReponse(texte, nomsSources),
    [nomsSources],
  );

  return (
    <Discussion
      agentUrl="/api/agent/api"
      titre="FAQ documentaire"
      sousTitre={
        sourceSelectionnee
          ? `Source sélectionnée : ${sourceSelectionnee.nom}`
          : "Interroge tous les sites FAQ et les documents importés."
      }
      panneau={
        <PanneauSources
          sites={sites}
          documents={documents}
          selection={selection}
          erreurChargement={erreurChargement}
          onSelectionner={setSelection}
          onAjouterSite={ajouter}
          onSupprimerSite={retirerSite}
          onEnvoyerDocument={envoyerDoc}
          onSupprimerDocument={retirerDoc}
        />
      }
      suggestions={suggestions}
      titreSuggestions={
        sourceSelectionnee ? "Questions sur cette source" : "Questions suggérées"
      }
      messageVide={
        <>
          <p>
            <strong>Bienvenue dans la FAQ documentaire.</strong>
          </p>
          <p>
            Choisissez un site ou un document dans le panneau de gauche pour
            afficher ses questions, ou posez directement une question sur
            l'ensemble des sites et des documents importés.
          </p>
          <p>
            Vous pouvez aussi ajouter l'URL d'un autre site FAQ ou importer un
            PDF, un DOCX ou un TXT : ses questions apparaissent dès l'import.
          </p>
        </>
      }
      rendreTexte={afficherReponse}
      preparerMessage={preparerMessage}
      placeholder={
        siteSelectionne
          ? `Une question sur « ${siteSelectionne.theme} »…`
          : documentSelectionne
            ? `Une question sur « ${documentSelectionne.nom} »…`
            : "Pose ta question sur les sources…"
      }
      messageAttente="Je cherche dans les sources…"
    />
  );
}

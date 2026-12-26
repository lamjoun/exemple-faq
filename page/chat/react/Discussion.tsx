"use client";

/**
 * La page de discussion, sans CopilotKit.
 *
 * Elle utilise le hook `useAgent` de la brique, qui parle à l'agent par
 * le protocole AG-UI. Le fil, l'envoi, le chargement, l'erreur et
 * l'annulation sont gérés par le hook ; ici on s'occupe de l'affichage.
 */

import { useAgent } from "./useAgent";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";

import { Graphique } from "./Graphique";
import {
  construireSeries,
  lireTableau,
  lireTexte,
  texteRequetes,
  type Serie,
  type TypeGraphique,
} from "../lib/reponse";

type MessageBrut = {
  id: string;
  role?: string;
  content?: string;
  toolCallId?: string;
  toolCalls?: {
    id?: string;
    function?: { name?: string; arguments?: string };
  }[];
};

type Tour = {
  id: string;
  question: string;
  texte: string;
  graphique: TypeGraphique | null;
  requetes: string[];
  series: Serie[];
};

const EXEMPLES = [
  "Qui sont les 3 meilleurs buteurs ?",
  "Quels sont les 4 premiers du classement ?",
];

const PANNE =
  "Je n'arrive pas à répondre pour le moment. Réessaie dans un instant.";

function entetes(jeton: string | null): HeadersInit | undefined {
  return jeton ? { Authorization: `Bearer ${jeton}` } : undefined;
}

export function Discussion({
  agentUrl,
  moteur = "api",
  choisirMoteur,
  recommencer,
  fil = 0,
  jeton = null,
  exemples = EXEMPLES,
  titre = "Discussion",
}: {
  agentUrl: string;
  moteur?: string;
  choisirMoteur?: (moteur: string) => void;
  recommencer?: () => void;
  fil?: number;
  jeton?: string | null;
  exemples?: string[];
  titre?: string;
}) {
  const { messages, sendMessage, isLoading, error, reset } = useAgent(agentUrl);
  const [saisie, setSaisie] = useState("");
  const [panne, setPanne] = useState<string | null>(null);
  const [annonce, setAnnonce] = useState(
    fil > 0 ? "Nouvelle discussion. Pose ta question." : "",
  );
  const bas = useRef<HTMLDivElement>(null);
  const saisieRef = useRef<HTMLInputElement>(null);

  const tours = useMemo(
    () => assembler(messages as unknown as MessageBrut[]),
    [messages],
  );

  useEffect(() => {
    bas.current?.scrollIntoView({ behavior: "smooth" });
  }, [tours.length, isLoading]);

  // Erreur de premier rang : on l'affiche directement.
  useEffect(() => {
    if (error) setPanne(error);
  }, [error]);

  const dernier = tours[tours.length - 1];
  const travailEnCours = useRef(false);
  useEffect(() => {
    if (isLoading) {
      travailEnCours.current = true;
      return;
    }
    if (!travailEnCours.current) return;
    travailEnCours.current = false;
    if (dernier && !dernier.texte && !error) {
      setPanne(PANNE);
    } else if (dernier) {
      setAnnonce(dernier.texte);
    }
    saisieRef.current?.focus();
  }, [isLoading, dernier, error]);

  async function envoyer(question: string) {
    if (!question.trim() || isLoading) return;
    setSaisie("");
    setPanne(null);
    setAnnonce("");
    try {
      await sendMessage({ role: "user", content: question });
    } catch (erreur) {
      console.error(erreur);
      setPanne(PANNE);
    }
  }

  return (
    <main className="page">
      <header>
        <div className="entete">
          <h1>{titre}</h1>
          {recommencer && (
            <button
              type="button"
              className="recommencer"
              onClick={() => {
                reset();
                recommencer();
              }}
              disabled={isLoading}
              title="Efface la discussion et repart de zéro"
            >
              Recommencer
            </button>
          )}
        </div>

        {panne && (
          <p className="panne" role="alert">
            {panne}
          </p>
        )}
      </header>

      <section className="fil" aria-label="Discussion">
        {tours.length === 0 && !isLoading && (
          <div className="exemples">
            <p>Par exemple :</p>
            {exemples.map((exemple) => (
              <button
                key={exemple}
                type="button"
                className="exemple"
                onClick={() => void envoyer(exemple)}
              >
                {exemple}
              </button>
            ))}
          </div>
        )}

        {tours.map((tour) => (
          <article key={tour.id} className="tour">
            <p className="question">{tour.question}</p>
            {tour.texte && <p className="reponse">{tour.texte}</p>}
            {tour.graphique && (
              <Graphique type={tour.graphique} series={tour.series} />
            )}
            {tour.requetes.length > 0 && (
              <Requetes requetes={tour.requetes} />
            )}
          </article>
        ))}

        {isLoading && (
          <p className="attente" role="status">
            Je consulte les données…
          </p>
        )}
        <p className="sr-only" role="status" aria-live="polite">
          {annonce}
        </p>
        <div ref={bas} />
      </section>

      <form
        className="saisie"
        onSubmit={(e) => {
          e.preventDefault();
          void envoyer(saisie);
        }}
      >
        <input
          ref={saisieRef}
          aria-label="Ta question"
          value={saisie}
          onChange={(e) => setSaisie(e.target.value)}
          placeholder="Pose ta question…"
          disabled={isLoading}
          autoFocus
        />
        <button type="submit" disabled={isLoading || !saisie.trim()}>
          Demander
        </button>
      </form>
    </main>
  );
}

function Requetes({ requetes }: { requetes: string[] }) {
  const [ouvert, setOuvert] = useState(false);
  const zone = useId();

  return (
    <div className="sql">
      <div className="sql-barre">
        <button
          type="button"
          className="lien"
          aria-expanded={ouvert}
          aria-controls={zone}
          onClick={() => setOuvert(!ouvert)}
        >
          {ouvert ? "Masquer" : "Voir"} la requête SQL
          {requetes.length > 1 ? ` (${requetes.length})` : ""}
        </button>
        {ouvert && (
          <button
            type="button"
            className="copier"
            onClick={() =>
              void navigator.clipboard.writeText(texteRequetes(requetes))
            }
          >
            Copier
          </button>
        )}
      </div>
      <div id={zone} className="sql-detail" hidden={!ouvert}>
        {requetes.map((sql, i) => (
          <pre key={i}>
            <code>{sql}</code>
          </pre>
        ))}
      </div>
    </div>
  );
}

function assembler(messages: MessageBrut[]): Tour[] {
  const tours: Tour[] = [];
  let courant: Tour | null = null;

  for (const message of messages ?? []) {
    if (message.role === "user") {
      courant = {
        id: message.id,
        question: message.content ?? "",
        texte: "",
        graphique: null,
        requetes: [],
        series: [],
      };
      tours.push(courant);
      continue;
    }

    if (!courant) continue;

    for (const appel of message.toolCalls ?? []) {
      if (appel.function?.name !== "executer_sql") continue;
      try {
        const parametres = JSON.parse(appel.function?.arguments ?? "{}");
        if (typeof parametres.sql === "string") {
          const sql = parametres.sql.replace(/\s+/g, " ").trim();
          if (!courant.requetes.includes(sql)) courant.requetes.push(sql);
        }
      } catch {
        // Arguments encore incomplets pendant le flux.
      }
    }

    if (message.role === "tool") {
      const series = construireSeries(lireTableau(message.content));
      if (series.length > 0) courant.series = series;
      continue;
    }

    if (message.role === "assistant" && message.content) {
      const { texte, graphique } = lireTexte(message.content);
      if (texte) courant.texte = texte;
      if (graphique) courant.graphique = graphique;
    }
  }

  return tours;
}

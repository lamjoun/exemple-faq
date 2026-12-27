"use client";

/**
 * La page de discussion, sans CopilotKit.
 *
 * Elle utilise le hook `useAgent` de la brique, qui parle à l'agent par
 * le protocole AG-UI. Le fil, l'envoi, le streaming, le chargement,
 * l'erreur et l'annulation sont gérés par le hook ; ici on s'occupe de
 * l'affichage.
 *
 * Le composant reste générique : l'application hôte peut fournir un
 * panneau latéral (`panneau`), des suggestions cliquables, une mise en
 * forme du texte (`rendreTexte`) et des actions d'en-tête (`actions`).
 */

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { useAgent } from "./useAgent";
import { Graphique } from "./Graphique";
import { assemblerTours } from "../lib/reponse";
import "./discussion.css";

const EXEMPLES_DEFAUT = [
  "Que peux-tu faire ?",
  "Quels sont les points clés ?",
];

export type ProprietesDiscussion = {
  /** URL de la route Next qui relaie vers l'agent AG-UI. */
  agentUrl: string;
  /** En-têtes supplémentaires envoyés à l'agent (ex. Authorization). */
  entetes?: Record<string, string>;
  titre?: ReactNode;
  sousTitre?: ReactNode;
  /** Suggestions affichées avant le premier message. */
  exemples?: string[];
  /** Prioritaire sur `exemples` : utile quand les suggestions changent selon la source. */
  suggestions?: string[];
  titreSuggestions?: string;
  /** Compteur externe : changer sa valeur remet la discussion à zéro. */
  fil?: number;
  /** Appelé après une remise à zéro demandée par l'utilisateur. */
  recommencer?: () => void;
  /** Colonne latérale optionnelle (sources, documents, filtres…). */
  panneau?: ReactNode;
  /** Rendu personnalisé du texte d'une réponse (citations, Markdown simple…). */
  rendreTexte?: (texte: string) => ReactNode;
  /** Transforme le message envoyé à l'agent (ex. ajouter un contexte de source). */
  preparerMessage?: (question: string) => string;
  /** Contenu affiché au-dessus des suggestions quand le fil est vide. */
  messageVide?: ReactNode;
  actions?: ReactNode;
  placeholder?: string;
  libelleEnvoi?: string;
  libelleArret?: string;
  messageAttente?: string;
  messageErreur?: string;
};

export function Discussion({
  agentUrl,
  entetes,
  titre = "Discussion",
  sousTitre,
  exemples,
  suggestions,
  titreSuggestions = "Questions suggérées",
  fil = 0,
  recommencer,
  panneau,
  rendreTexte,
  preparerMessage,
  messageVide,
  actions,
  placeholder = "Pose ta question…",
  libelleEnvoi = "Demander",
  libelleArret = "Arrêter",
  messageAttente = "Je consulte les sources…",
  messageErreur = "Je n'arrive pas à répondre pour le moment. Réessaie dans un instant.",
}: ProprietesDiscussion) {
  const { messages, sendMessage, isLoading, error, cancel, reset } =
    useAgent(agentUrl, { headers: entetes });
  const [saisie, setSaisie] = useState("");
  const [panneLocale, setPanneLocale] = useState<string | null>(null);
  const [annonce, setAnnonce] = useState("");
  const bas = useRef<HTMLDivElement>(null);
  const saisieRef = useRef<HTMLInputElement>(null);
  const filRef = useRef(fil);
  const travailEnCours = useRef(false);

  const tours = useMemo(() => assemblerTours(messages), [messages]);
  const dernier = tours[tours.length - 1];
  const panne = error ?? panneLocale;
  const listeSuggestions = suggestions ?? exemples ?? EXEMPLES_DEFAUT;
  const aDesMessages = messages.length > 0;

  useEffect(() => {
    bas.current?.scrollIntoView({ behavior: "smooth" });
  }, [tours.length, isLoading, dernier?.texte]);

  // Remise à zéro pilotée par le parent (compteur `fil`).
  useEffect(() => {
    if (filRef.current === fil) return;
    filRef.current = fil;
    reset();
    setPanneLocale(null);
    setSaisie("");
    setAnnonce("Nouvelle discussion. Pose ta question.");
  }, [fil, reset]);

  // Fin d'un échange : si la réponse est vide et sans erreur, on le dit.
  useEffect(() => {
    if (isLoading) {
      travailEnCours.current = true;
      return;
    }
    if (!travailEnCours.current) return;
    travailEnCours.current = false;
    if (dernier && !dernier.texte && !error) {
      setPanneLocale(messageErreur);
    } else if (dernier?.texte) {
      setAnnonce(dernier.texte);
    }
    saisieRef.current?.focus();
  }, [isLoading, dernier, error, messageErreur]);

  async function envoyer(question: string) {
    const propre = question.trim();
    if (!propre || isLoading) return;
    setSaisie("");
    setPanneLocale(null);
    setAnnonce("");
    try {
      const message = preparerMessage ? preparerMessage(propre) : propre;
      await sendMessage({ role: "user", content: message });
    } catch (erreur) {
      console.error(erreur);
      setPanneLocale(messageErreur);
    }
  }

  function recommencerFil() {
    reset();
    setPanneLocale(null);
    setSaisie("");
    setAnnonce("Nouvelle discussion. Pose ta question.");
    recommencer?.();
    saisieRef.current?.focus();
  }

  return (
    <div
      className={
        panneau ? "discussion-disposition avec-panneau" : "discussion-disposition"
      }
    >
      {panneau && <aside className="discussion-panneau">{panneau}</aside>}

      <main className="discussion-page">
        <header className="discussion-entete">
          <div className="discussion-entete-texte">
            <h1>{titre}</h1>
            {sousTitre && <p className="discussion-sous-titre">{sousTitre}</p>}
          </div>
          <div className="discussion-actions">
            {actions}
            <button
              type="button"
              className="discussion-recommencer"
              onClick={recommencerFil}
              disabled={isLoading || !aDesMessages}
              title="Efface la discussion et repart de zéro"
            >
              Recommencer
            </button>
          </div>
        </header>

        {panne && (
          <p className="discussion-panne" role="alert">
            {panne}
          </p>
        )}

        <section className="discussion-fil" aria-label="Discussion">
          {tours.length === 0 && !isLoading && (
            <div className="discussion-accueil">
              {messageVide && (
                <div className="discussion-message-vide">{messageVide}</div>
              )}
              {listeSuggestions.length > 0 && (
                <div className="discussion-suggestions">
                  <p className="discussion-suggestions-titre">
                    {titreSuggestions}
                  </p>
                  <div className="discussion-suggestions-liste">
                    {listeSuggestions.map((suggestion) => (
                      <button
                        key={suggestion}
                        type="button"
                        className="discussion-suggestion"
                        onClick={() => void envoyer(suggestion)}
                      >
                        {suggestion}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {tours.map((tour) => (
            <article key={tour.id} className="discussion-tour">
              <p className="discussion-question">{tour.question}</p>
              {tour.texte && (
                <div className="discussion-reponse">
                  {rendreTexte ? rendreTexte(tour.texte) : tour.texte}
                </div>
              )}
              {tour.graphique && (
                <Graphique type={tour.graphique} series={tour.series} />
              )}
            </article>
          ))}

          {isLoading && (
            <p className="discussion-attente" role="status">
              <span className="discussion-points" aria-hidden="true">
                <span />
                <span />
                <span />
              </span>
              {messageAttente}
            </p>
          )}
          <p className="discussion-sr-only" role="status" aria-live="polite">
            {annonce}
          </p>
          <div ref={bas} />
        </section>

        <form
          className="discussion-saisie"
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
            placeholder={placeholder}
            autoFocus
            autoComplete="off"
          />
          {isLoading ? (
            <button
              type="button"
              className="discussion-bouton discussion-arret"
              onClick={cancel}
            >
              {libelleArret}
            </button>
          ) : (
            <button
              type="submit"
              className="discussion-bouton discussion-envoyer"
              disabled={!saisie.trim()}
            >
              {libelleEnvoi}
            </button>
          )}
        </form>
      </main>
    </div>
  );
}

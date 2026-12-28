"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ActionBarPrimitive,
  AssistantRuntimeProvider,
  AuiIf,
  ComposerPrimitive,
  MessagePrimitive,
  ThreadPrimitive,
  useAui,
  useAuiState,
} from "@assistant-ui/react";
import { useAgUiRuntime } from "@assistant-ui/react-ag-ui";
import { HttpAgent } from "@ag-ui/client";
import { PanneauSources } from "../sources";
import { rendreReponse, type SourceCitation } from "../rendu";
import {
  chargerSources,
  ajouterSite,
  supprimerSite,
  envoyerDocument,
  supprimerDocument,
  type Site,
  type DocumentImporte,
} from "../api";
import "./assistant-ui.css";

const QUESTIONS_GENERALES = [
  "Quels sont les points clés des sites FAQ ?",
  "Comment fonctionne le prélèvement à la source ?",
  "Quel est le montant du dépôt de garantie ?",
];

const MESSAGE_ERREUR =
  "Je n'arrive pas à répondre pour le moment. Réessaie dans un instant.";

type ProprietesFil = {
  suggestions: string[];
  sourcesCitations: SourceCitation[];
  preparerMessage: (question: string) => string;
  placeholder: string;
  erreurChat: string | null;
  onErreurChat: (message: string | null) => void;
};

/**
 * Régénère la dernière réponse.
 *
 * `ActionBarPrimitive.Reload` rejoue la même question avec le même id de
 * message : le backend AG-UI/ADK la considère comme déjà traitée et répond par
 * un flux vide. On supprime donc le dernier échange (réponse + question) puis
 * on réenvoie la question, ce qui lui attribue un nouvel id et déclenche une
 * vraie nouvelle réponse.
 */
function BoutonRegenerer({
  onErreurChat,
}: {
  onErreurChat: (message: string | null) => void;
}) {
  const aui = useAui();
  const running = useAuiState((s) => s.thread.isRunning);

  async function regenerer() {
    if (running) return;
    onErreurChat(null);
    const messages = aui.thread.getState().messages;
    let indexAssistant = -1;
    let indexUtilisateur = -1;
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].role === "assistant" && indexAssistant === -1) {
        indexAssistant = i;
      }
      if (messages[i].role === "user" && indexAssistant !== -1) {
        indexUtilisateur = i;
        break;
      }
    }
    if (indexAssistant === -1 || indexUtilisateur === -1) return;
    const messageUtilisateur = messages[indexUtilisateur];
    const texte = messageUtilisateur.parts
      .map((part) => (part.type === "text" ? part.text : ""))
      .join("");
    if (!texte.trim()) return;
    await aui.thread.message({ id: messages[indexAssistant].id }).delete();
    await aui.thread.message({ id: messageUtilisateur.id }).delete();
    aui.thread.append(texte);
  }

  return (
    <button
      type="button"
      className="aui-action"
      onClick={() => void regenerer()}
      disabled={running}
    >
      Régénérer
    </button>
  );
}

function TourMessage({
  sourcesCitations,
  onErreurChat,
}: {
  sourcesCitations: SourceCitation[];
  onErreurChat: (message: string | null) => void;
}) {
  return (
    <MessagePrimitive.Root className="aui-tour">
      <MessagePrimitive.If user>
        <p className="aui-question">
          <MessagePrimitive.Parts
            components={{ Text: ({ text }) => <>{text}</> }}
          />
        </p>
      </MessagePrimitive.If>
      <MessagePrimitive.If assistant>
        <div className="aui-reponse">
          <MessagePrimitive.Parts
            components={{
              Text: ({ text }) => (
                <>{rendreReponse(text, sourcesCitations)}</>
              ),
            }}
          />
        </div>
        <MessagePrimitive.Error>
          <p className="aui-panne" role="alert">
            {MESSAGE_ERREUR}
          </p>
        </MessagePrimitive.Error>
        <ActionBarPrimitive.Root
          className="aui-actions-message"
          hideWhenRunning
          autohide="not-last"
        >
          <ActionBarPrimitive.Copy
            className="aui-action"
            copiedDuration={2000}
          >
            Copier
          </ActionBarPrimitive.Copy>
          <MessagePrimitive.If last>
            <BoutonRegenerer onErreurChat={onErreurChat} />
          </MessagePrimitive.If>
        </ActionBarPrimitive.Root>
      </MessagePrimitive.If>
    </MessagePrimitive.Root>
  );
}

function FilAssistantUI({
  suggestions,
  sourcesCitations,
  preparerMessage,
  placeholder,
  erreurChat,
  onErreurChat,
}: ProprietesFil) {
  const aui = useAui();
  const running = useAuiState((s) => s.thread.isRunning);
  const texte = useAuiState((s) => s.composer.text);

  function envoyer(question?: string) {
    const brut = (question ?? texte).trim();
    if (!brut || running) return;
    onErreurChat(null);
    const message = preparerMessage(brut);
    aui.composer.setText(message);
    aui.composer.send();
  }

  return (
    <>
      {erreurChat && (
        <p className="aui-panne" role="alert">
          {erreurChat}
        </p>
      )}
      <ThreadPrimitive.Root className="aui-fil">
        <ThreadPrimitive.Viewport className="aui-viewport">
          <AuiIf condition={(s) => s.thread.isEmpty}>
            <div className="aui-accueil">
              <div className="aui-message-vide">
                <p>
                  <strong>Bienvenue dans la FAQ documentaire.</strong>
                </p>
                <p>
                  Choisissez un site ou un document dans le panneau de gauche
                  pour afficher ses questions, ou posez directement une question
                  sur l&apos;ensemble des sites et des documents importés.
                </p>
              </div>
              {suggestions.length > 0 && (
                <div className="aui-suggestions">
                  <p className="aui-suggestions-titre">Questions suggérées</p>
                  <div className="aui-suggestions-liste">
                    {suggestions.map((suggestion) => (
                      <button
                        key={suggestion}
                        type="button"
                        className="aui-suggestion"
                        onClick={() => envoyer(suggestion)}
                      >
                        {suggestion}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </AuiIf>
          <ThreadPrimitive.Messages>
            {() => (
              <TourMessage
                sourcesCitations={sourcesCitations}
                onErreurChat={onErreurChat}
              />
            )}
          </ThreadPrimitive.Messages>
          {running && (
            <p className="aui-attente" role="status">
              <span className="aui-points" aria-hidden="true">
                <span />
                <span />
                <span />
              </span>
              Je cherche dans les sources…
            </p>
          )}
        </ThreadPrimitive.Viewport>
        <ComposerPrimitive.Root
          className="aui-saisie"
          onSubmit={(e) => {
            e.preventDefault();
            envoyer();
          }}
        >
          <ComposerPrimitive.Input
            placeholder={placeholder}
            aria-label="Ta question"
            className="aui-champ"
          />
          {running ? (
            <ComposerPrimitive.Cancel className="aui-bouton aui-arret">
              Arrêter
            </ComposerPrimitive.Cancel>
          ) : (
            <button
              type="submit"
              className="aui-bouton aui-envoyer"
              disabled={!texte.trim()}
            >
              Demander
            </button>
          )}
        </ComposerPrimitive.Root>
      </ThreadPrimitive.Root>
    </>
  );
}

export default function AssistantUIPage() {
  const [sites, setSites] = useState<Site[]>([]);
  const [documents, setDocuments] = useState<DocumentImporte[]>([]);
  const [selection, setSelection] = useState<string | null>(null);
  const [erreurChargement, setErreurChargement] = useState<string | null>(null);
  const [erreurChat, setErreurChat] = useState<string | null>(null);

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
        if (actif) {
          setErreurChargement(
            "Serveur documentaire injoignable. Vérifiez que l'agent est lancé sur le port 8080.",
          );
        }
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

  const sourcesCitations = useMemo<SourceCitation[]>(() => {
    const liste: SourceCitation[] = [
      ...sites.map((site) => ({ nom: site.nom, url: site.url })),
      ...documents.map((document) => ({
        nom: document.nom,
        onClic: () => setSelection(document.id),
      })),
    ];
    const vues = new Set<string>();
    return liste
      .filter((source) => {
        if (vues.has(source.nom)) return false;
        vues.add(source.nom);
        return true;
      })
      .sort((a, b) => b.nom.length - a.nom.length);
  }, [sites, documents]);

  const preparerMessage = (question: string) =>
    sourceSelectionnee
      ? `(Source : ${sourceSelectionnee.nom}) ${question}`
      : question;

  const agent = useMemo(() => new HttpAgent({ url: "/api/agent/api" }), []);
  const runtime = useAgUiRuntime({
    agent,
    onError: () => setErreurChat(MESSAGE_ERREUR),
    onCancel: () => setErreurChat(null),
  });

  return (
    <AssistantRuntimeProvider runtime={runtime}>
      <div className="aui-disposition avec-panneau">
        <aside className="aui-panneau">
          <PanneauSources
            sites={sites}
            documents={documents}
            selection={selection}
            erreurChargement={erreurChargement}
            onSelectionner={setSelection}
            onAjouterSite={async (url) => {
              const site = await ajouterSite(url);
              setSites((p) => [...p, site]);
              setSelection(site.id);
            }}
            onSupprimerSite={async (id) => {
              await supprimerSite(id);
              setSites((p) => p.filter((s) => s.id !== id));
              setSelection((c) => (c === id ? null : c));
            }}
            onEnvoyerDocument={async (fichier) => {
              const doc = await envoyerDocument(fichier);
              setDocuments((p) => [...p, doc]);
              setSelection(doc.id);
            }}
            onSupprimerDocument={async (id) => {
              await supprimerDocument(id);
              setDocuments((p) => p.filter((d) => d.id !== id));
              setSelection((c) => (c === id ? null : c));
            }}
          />
        </aside>
        <main className="aui-page">
          <header className="aui-entete">
            <div className="aui-entete-texte">
              <h1>FAQ documentaire</h1>
              <p className="aui-sous-titre">
                {sourceSelectionnee
                  ? `Source sélectionnée : ${sourceSelectionnee.nom}`
                  : "Interroge tous les sites FAQ et les documents importés."}
              </p>
            </div>
            <div className="aui-actions">
              <span className="aui-badge" title="Page spike : mêmes sources, même route /api/agent/api">
                assistant-ui · Copier / Régénérer
              </span>
            </div>
          </header>
          <FilAssistantUI
            suggestions={suggestions}
            sourcesCitations={sourcesCitations}
            preparerMessage={preparerMessage}
            placeholder={
              siteSelectionne
                ? `Une question sur « ${siteSelectionne.theme} »…`
                : documentSelectionne
                  ? `Une question sur « ${documentSelectionne.nom} »…`
                  : "Pose ta question sur les sources…"
            }
            erreurChat={erreurChat}
            onErreurChat={setErreurChat}
          />
        </main>
      </div>
    </AssistantRuntimeProvider>
  );
}

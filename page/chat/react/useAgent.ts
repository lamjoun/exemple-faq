"use client";

/**
 * Le hook qui parle à l'agent.
 *
 * Il remplace la plomberie que CopilotKit fournissait : fil stable,
 * envoi, streaming, erreur, annulation et remise à zéro. L'erreur est un
 * état de premier rang, pas une déduction.
 *
 * La communication se fait par le protocole AG-UI, via HttpAgent de
 * @ag-ui/client. Aucune API interne, aucune fonction payante, aucune
 * télémétrie.
 */

import { HttpAgent } from "@ag-ui/client";
import { useCallback, useEffect, useRef, useState } from "react";

export type Message = {
  id: string;
  role: string;
  content?: string;
  toolCallId?: string;
  toolCalls?: {
    id?: string;
    function?: { name?: string; arguments?: string };
  }[];
};

export type OptionsAgent = {
  /** En-têtes supplémentaires (ex. Authorization: Bearer ...). */
  headers?: Record<string, string>;
};

export type UseAgent = {
  /** Fil courant, dans l'ordre : messages utilisateur, outils, assistant. */
  messages: Message[];
  /** Envoie un message et diffuse la réponse au fil de l'eau. */
  sendMessage: (message: { role: string; content: string }) => Promise<void>;
  isLoading: boolean;
  /** Dernière erreur lisible, ou null. */
  error: string | null;
  /** Annule la requête en cours ; le fil conserve ce qui a déjà été reçu. */
  cancel: () => void;
  /** Efface le fil et ouvre une nouvelle discussion côté agent. */
  reset: () => void;
  /** Identifiant du fil AG-UI courant (stable d'un message à l'autre). */
  threadId: string;
};

export const MESSAGE_ECHEC =
  "Je n'arrive pas à répondre pour le moment. Réessaie dans un instant.";

function nouvelAgent(url: string, headers?: Record<string, string>): HttpAgent {
  const agent = new HttpAgent({ url, headers });
  agent.threadId = crypto.randomUUID();
  return agent;
}

export function useAgent(url: string, options?: OptionsAgent): UseAgent {
  const [messages, setMessages] = useState<Message[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [threadId, setThreadId] = useState("");

  const agentRef = useRef<HttpAgent | null>(null);
  const entetesRef = useRef<Record<string, string> | undefined>(options?.headers);
  const annuleRef = useRef(false);
  const enCoursRef = useRef(false);
  const numeroRef = useRef(0);
  const urlRef = useRef(url);

  useEffect(() => {
    entetesRef.current = options?.headers;
  });

  // Création unique de l'agent : le fil (threadId) reste le même tant
  // qu'on n'a pas demandé de recommencer.
  if (!agentRef.current) {
    agentRef.current = nouvelAgent(url, entetesRef.current);
  }

  useEffect(() => {
    return () => {
      annuleRef.current = true;
      numeroRef.current += 1;
      agentRef.current?.abortRun();
    };
  }, []);

  const sendMessage = useCallback(
    async (message: { role: string; content: string }) => {
      const agent = agentRef.current;
      if (!agent || enCoursRef.current || agent.isRunning) return;

      enCoursRef.current = true;
      annuleRef.current = false;
      const numero = ++numeroRef.current;

      setError(null);
      setIsLoading(true);

      const messageUtilisateur: Message = {
        id: crypto.randomUUID(),
        role: message.role || "user",
        content: message.content,
      };

      // HttpAgent lit les messages à envoyer dans agent.messages.
      agent.setMessages([...(agent.messages as unknown as Message[]), messageUtilisateur] as never);
      setMessages(agent.messages as unknown as Message[]);

      try {
        // onMessagesChanged est appelé à chaque événement : l'interface
        // affiche la réponse au fil de l'eau (streaming).
        await agent.runAgent(
          {},
          {
            onMessagesChanged: ({ messages: recus }) => {
              if (numeroRef.current === numero) {
                setMessages(recus as unknown as Message[]);
              }
            },
          },
        );
        if (numeroRef.current === numero) {
          setMessages(agent.messages as unknown as Message[]);
        }
      } catch (err) {
        if (numeroRef.current === numero) {
          if (!annuleRef.current) {
            console.error(err);
            setError(MESSAGE_ECHEC);
          }
          // Dans tous les cas, on garde ce qui a déjà été reçu.
          setMessages(agent.messages as unknown as Message[]);
        }
      } finally {
        if (numeroRef.current === numero) {
          enCoursRef.current = false;
          setIsLoading(false);
        }
      }
    },
    [],
  );

  const cancel = useCallback(() => {
    annuleRef.current = true;
    agentRef.current?.abortRun();
  }, []);

  const reset = useCallback(() => {
    annuleRef.current = true;
    numeroRef.current += 1;
    enCoursRef.current = false;
    agentRef.current?.abortRun();

    const agent = nouvelAgent(urlRef.current, entetesRef.current);
    agentRef.current = agent;
    setMessages([]);
    setError(null);
    setIsLoading(false);
    setThreadId(agent.threadId);
  }, []);

  // Si l'URL de l'agent change pendant la vie du composant, on repart
  // proprement sur un nouveau fil.
  useEffect(() => {
    if (urlRef.current === url) return;
    urlRef.current = url;
    reset();
  }, [url, reset]);

  return {
    messages,
    sendMessage,
    isLoading,
    error,
    cancel,
    reset,
    threadId: threadId || agentRef.current.threadId,
  };
}

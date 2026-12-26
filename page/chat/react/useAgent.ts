"use client";

/**
 * Le hook qui parle à l'agent.
 *
 * Il remplace la plomberie que CopilotKit fournissait : fil, envoi,
 * chargement, erreur, annulation. L'erreur est un état de premier rang,
 * pas une déduction (« un tour terminé sans texte = panne »).
 *
 * La communication se fait par le protocole AG-UI, via HttpAgent de
 * @ag-ui/client. Aucune API interne, aucune fonction payante, aucune
 * télémétrie.
 */

import { HttpAgent } from "@ag-ui/client";
import { useCallback, useRef, useState } from "react";

export type Message = {
  id: string;
  role: "user" | "assistant" | "tool" | "system";
  content?: string;
  toolCallId?: string;
  toolCalls?: {
    id?: string;
    function?: { name?: string; arguments?: string };
  }[];
};

export type UseAgent = {
  messages: Message[];
  sendMessage: (message: { role: string; content: string }) => Promise<void>;
  isLoading: boolean;
  error: string | null;
  reset: () => void;
};

export function useAgent(url: string): UseAgent {
  const [messages, setMessages] = useState<Message[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const agentRef = useRef<HttpAgent | null>(null);

  if (!agentRef.current) {
    agentRef.current = new HttpAgent({ url });
  }

  const sendMessage = useCallback(
    async (message: { role: string; content: string }) => {
      if (isLoading) return;
      setError(null);
      setIsLoading(true);

      const userMessage: Message = {
        id: crypto.randomUUID(),
        role: "user",
        content: message.content,
      };
      setMessages((prev) => [...prev, userMessage]);

      try {
        const result = await agentRef.current!.runAgent({
          messages: [...messages, userMessage] as any,
        });

        // HttpAgent renvoie les messages mis à jour par l'agent.
        const nouveaux = (result?.messages ?? []) as Message[];
        setMessages(nouveaux.length > 0 ? nouveaux : [...messages, userMessage]);
      } catch (err) {
        console.error(err);
        setError(
          "Je n'arrive pas à répondre pour le moment. Réessaie dans un instant.",
        );
      } finally {
        setIsLoading(false);
      }
    },
    [isLoading, messages],
  );

  const reset = useCallback(() => {
    setMessages([]);
    setError(null);
    setIsLoading(false);
  }, []);

  return { messages, sendMessage, isLoading, error, reset };
}

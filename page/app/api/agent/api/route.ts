import { creerRoute } from "../../../../chat/serveur/route";

export const POST = creerRoute({
  moteurs: ["api"],
  urlAgent: process.env.AGENT_URL || "http://127.0.0.1:8080/invocations",
  verifierAcces: async () => true,
  compterQuestion: async () => {},
  journaliser: (err) => console.error(err),
});

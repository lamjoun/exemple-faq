export { useAgent } from "./react/useAgent";
export type { UseAgent, Message } from "./react/useAgent";

export { Discussion } from "./react/Discussion";
export { Graphique } from "./react/Graphique";

export {
  lireTexte,
  lireTableau,
  construireSeries,
  texteRequetes,
} from "./lib/reponse";
export type { TypeGraphique, Serie, TourLu } from "./lib/reponse";

export { creerRoute } from "./serveur/route";
export type { ConfigRoute } from "./serveur/route";

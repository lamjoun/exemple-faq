export { useAgent, MESSAGE_ECHEC } from "./react/useAgent";
export type { UseAgent, Message, OptionsAgent } from "./react/useAgent";

export { Discussion } from "./react/Discussion";
export type { ProprietesDiscussion } from "./react/Discussion";
export { Graphique } from "./react/Graphique";

export {
  lireTexte,
  lireTableau,
  construireSeries,
  texteRequetes,
  assemblerTours,
} from "./lib/reponse";
export type {
  TypeGraphique,
  Serie,
  Tour,
  TourLu,
  MessageComme,
} from "./lib/reponse";

export { creerRoute } from "./serveur/route";
export type { ConfigRoute } from "./serveur/route";

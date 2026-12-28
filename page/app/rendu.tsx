import type { ReactNode } from "react";

export type SourceCitation = {
  nom: string;
  /** URL du site : la pastille devient un lien vers le site. */
  url?: string;
  /** Action au clic (ex. sélectionner un document dans le panneau Sources). */
  onClic?: () => void;
};

function echapperRegex(texte: string): string {
  return texte.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function rendreSource(
  nom: string,
  sources: SourceCitation[],
  cle: string,
): ReactNode {
  const source = sources.find((candidat) => candidat.nom === nom);
  if (source?.url) {
    return (
      <a
        key={cle}
        className="citation"
        href={source.url}
        target="_blank"
        rel="noreferrer"
        title={`Ouvrir ${source.nom}`}
      >
        {nom}
      </a>
    );
  }
  if (source?.onClic) {
    return (
      <button
        key={cle}
        type="button"
        className="citation citation-bouton"
        onClick={source.onClic}
        title={`Sélectionner ${source.nom}`}
      >
        {nom}
      </button>
    );
  }
  return (
    <span key={cle} className="citation">
      {nom}
    </span>
  );
}

function rendreSegment(
  segment: string,
  sources: SourceCitation[],
  cle: string,
): ReactNode {
  if (sources.length === 0) return segment;
  const motif = new RegExp(
    `(${sources.map((source) => echapperRegex(source.nom)).join("|")})`,
    "g",
  );
  let index = 0;
  return segment.split(motif).map((morceau) => {
    const estSource = sources.some((source) => source.nom === morceau);
    const cleMorceau = `${cle}-${index++}`;
    return estSource ? rendreSource(morceau, sources, cleMorceau) : morceau;
  });
}

function rendreLigne(
  ligne: string,
  sources: SourceCitation[],
  index: number,
): ReactNode {
  const jetons = ligne
    .split(/(\[[^\]\n]{2,120}\]|\*\*[^*\n]{1,200}\*\*)/g)
    .filter(Boolean);
  return (
    <p key={index}>
      {jetons.map((jeton, i) => {
        if (jeton.startsWith("[") && jeton.endsWith("]")) {
          return rendreSource(jeton.slice(1, -1), sources, `c${i}`);
        }
        if (jeton.startsWith("**") && jeton.endsWith("**")) {
          return (
            <strong key={i}>
              {rendreSegment(jeton.slice(2, -2), sources, `g${i}`)}
            </strong>
          );
        }
        return <span key={i}>{rendreSegment(jeton, sources, `t${i}`)}</span>;
      })}
    </p>
  );
}

/**
 * Rend une réponse texte simple de l'agent : citations `[Source]` et noms de
 * sources en pastilles `.citation` (lien vers le site ou action au clic pour un
 * document), `**gras**` en `<strong>`, lignes en paragraphes. Partagé par la
 * page `/` (Discussion) et la page `/assistant-ui`.
 */
export function rendreReponse(
  texte: string,
  sources: SourceCitation[],
): ReactNode {
  return texte
    .split(/\n+/)
    .filter((ligne) => ligne.trim())
    .map((ligne, index) => rendreLigne(ligne, sources, index));
}

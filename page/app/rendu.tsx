import type { ReactNode } from "react";

function echapperRegex(texte: string): string {
  return texte.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function rendreSegment(segment: string, noms: string[], cle: string): ReactNode {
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

function rendreLigne(ligne: string, noms: string[], index: number): ReactNode {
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
        return <span key={i}>{rendreSegment(jeton, noms, `t${i}`)}</span>;
      })}
    </p>
  );
}

/**
 * Rend une réponse texte simple de l'agent : citations `[Source]` et noms de
 * sources en pastilles `.citation`, `**gras**` en `<strong>`, lignes en
 * paragraphes. Partagé par la page `/` (Discussion) et la page `/assistant-ui`.
 */
export function rendreReponse(texte: string, noms: string[]): ReactNode {
  return texte
    .split(/\n+/)
    .filter((ligne) => ligne.trim())
    .map((ligne, index) => rendreLigne(ligne, noms, index));
}

"use client";

import { Discussion } from "../chat/react/Discussion";
import { useState } from "react";

export default function Page() {
  const [fil, setFil] = useState(0);

  return (
    <Discussion
      agentUrl="http://127.0.0.1:8080/invocations"
      titre="FAQ — Règlement du championnat d'Espagne"
      recommencer={() => setFil((f) => f + 1)}
      fil={fil}
      exemples={[
        "Combien de points pour une victoire ?",
        "Qui est qualifié pour la Ligue des champions ?",
        "Que se passe-t-il en cas d'égalité de points ?",
      ]}
    />
  );
}

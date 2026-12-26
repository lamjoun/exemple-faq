/**
 * Fabrique de route Next.js pour le relais vers l'agent.
 *
 * L'application hôte fournit :
 *   - la liste fermée des moteurs autorisés ;
 *   - l'URL de l'agent ;
 *   - des callbacks pour l'accès, le comptage et le journal.
 *
 * La route relaie la requête vers l'agent en streaming (AG-UI), sans
 * analyser le corps de la requête comme le faisait CopilotKit.
 */

export type ConfigRoute = {
  moteurs: string[];
  urlAgent: string;
  verifierAcces: (req: Request) => Promise<boolean> | boolean;
  compterQuestion: () => Promise<void> | void;
  journaliser: (err: unknown) => void;
};

export function creerRoute(config: ConfigRoute) {
  const { moteurs, urlAgent, verifierAcces, compterQuestion, journaliser } =
    config;

  return async function POST(
    req: Request,
    ctx: { params: Promise<{ moteur: string }> | { moteur: string } },
  ): Promise<Response> {
    const params = await (ctx.params as any);
    const moteur = params?.moteur;

    if (!moteur || !moteurs.includes(moteur)) {
      return new Response(JSON.stringify({ erreur: "moteur inconnu" }), {
        status: 400,
        headers: { "content-type": "application/json" },
      });
    }

    const autorise = await verifierAcces(req);
    if (!autorise) {
      return new Response(JSON.stringify({ erreur: "accès refusé" }), {
        status: 401,
        headers: { "content-type": "application/json" },
      });
    }

    try {
      await compterQuestion();
    } catch (err) {
      journaliser(err);
    }

    const corps = await req.text();
    const cible = `${urlAgent.replace(/\/$/, "")}/${moteur}`;

    let reponse: Response;
    try {
      reponse = await fetch(cible, {
        method: "POST",
        headers: {
          "content-type": req.headers.get("content-type") ?? "application/json",
        },
        body: corps,
      });
    } catch (err) {
      journaliser(err);
      return new Response(JSON.stringify({ erreur: "agent injoignable" }), {
        status: 502,
        headers: { "content-type": "application/json" },
      });
    }

    // Relais en streaming.
    return new Response(reponse.body, {
      status: reponse.status,
      headers: {
        "content-type":
          reponse.headers.get("content-type") ?? "text/event-stream",
        "cache-control": "no-cache",
      },
    });
  };
}

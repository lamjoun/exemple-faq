/**
 * Fabrique de route Next.js pour le relais vers l'agent.
 *
 * L'application hôte fournit :
 *   - la liste fermée des moteurs autorisés ;
 *   - l'URL de base de l'agent (ex. http://127.0.0.1:8080/invocations) ;
 *   - des callbacks pour l'accès, le comptage et le journal.
 *
 * La route relaie la requête vers l'agent en streaming (AG-UI), sans
 * analyser le corps de la requête : le protocole reste celui d'AG-UI.
 */

export type ConfigRoute = {
  /** Clés de moteurs autorisées (liste fermée). */
  moteurs: string[];
  /** URL de base de l'agent ; le moteur est ajouté en suffixe. */
  urlAgent: string;
  verifierAcces: (req: Request) => Promise<boolean> | boolean;
  compterQuestion: () => Promise<void> | void;
  journaliser: (err: unknown) => void;
};

type ContexteRoute = {
  params: Promise<{ moteur?: string }> | { moteur?: string };
};

function reponseJson(corps: unknown, status: number): Response {
  return new Response(JSON.stringify(corps), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
  });
}

export function creerRoute(config: ConfigRoute) {
  const { moteurs, urlAgent, verifierAcces, compterQuestion, journaliser } =
    config;

  return async function POST(req: Request, ctx: ContexteRoute): Promise<Response> {
    let moteur: string | undefined;
    try {
      moteur = (await ctx.params)?.moteur;
    } catch {
      moteur = undefined;
    }

    if (!moteur || !moteurs.includes(moteur)) {
      return reponseJson({ erreur: "moteur inconnu" }, 400);
    }

    let autorise = false;
    try {
      autorise = await verifierAcces(req);
    } catch (err) {
      journaliser(err);
      autorise = false;
    }
    if (!autorise) {
      return reponseJson({ erreur: "accès refusé" }, 401);
    }

    try {
      await compterQuestion();
    } catch (err) {
      // Le comptage ne doit jamais empêcher une réponse à l'utilisateur.
      journaliser(err);
    }

    const corps = await req.text();
    const cible = `${urlAgent.replace(/\/$/, "")}/${moteur}`;
    const typeContenu =
      req.headers.get("content-type") ?? "application/json";

    let reponse: Response;
    try {
      reponse = await fetch(cible, {
        method: "POST",
        headers: {
          "content-type": typeContenu,
          accept: "text/event-stream",
        },
        body: corps,
        signal: req.signal,
      });
    } catch (err) {
      journaliser(err);
      if (req.signal.aborted) {
        return reponseJson({ erreur: "requête annulée" }, 499);
      }
      return reponseJson({ erreur: "agent injoignable" }, 502);
    }

    // Relais en streaming : on recopie le corps tel quel, sans tampon.
    return new Response(reponse.body, {
      status: reponse.status,
      headers: {
        "content-type":
          reponse.headers.get("content-type") ?? "text/event-stream",
        "cache-control": "no-cache, no-transform",
        "x-accel-buffering": "no",
      },
    });
  };
}

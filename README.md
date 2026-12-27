# exemple-faq

Exemple évolué qui teste la brique [`brique-chat`](https://github.com/lamjoun/brique-chat)
(copiée dans `page/chat/`) : **conversation guidée par source**.

- **5 sites FAQ statiques** embarqués (football, santé, impôts, logement, travail)
- **Ajout de sites** par URL depuis l'interface (`POST /sites`) : récupération HTTPS,
  extraction du texte, questions cliquables proposées automatiquement
- **Import de documents** PDF, DOCX, TXT (`POST /documents`), 10 Mo maximum
- **Recherche BM25** lexicale en Python pur (aucun embeddings, aucun service externe)
- **Agent ADK + DeepSeek** avec outils `chercher_faq`, `chercher_documents`, `lister_sources`
- **Réponses citées** (`[Nom de la source]`) et mises en forme dans le chat
- La page passe par la route Next `creerRoute` (`/api/agent/api`) : elle n'appelle jamais
  l'agent AG-UI en direct

## Arborescence

```text
agent/
  corpus.py       les 5 sites FAQ statiques
  extraction.py   PDF / DOCX / TXT / HTML, découpage, validation d'URL
  moteur.py       index BM25, sites ajoutés, documents, persistance data/etat.json
  outils.py       outils ADK (chercher_faq, chercher_documents, lister_sources)
  agent.py        agent ADK + instructions de citation
  serveur.py      FastAPI : AG-UI /invocations/api + API /sites et /documents
page/
  app/page.tsx    page FAQ (Discussion + panneau Sources)
  app/sources.tsx panneau Sources (sites, ajout d'URL, documents)
  app/api.ts      appels à l'API des sources
  app/api/agent/[moteur]/route.ts   route Next créée par creerRoute
  chat/           copie de la brique brique-chat/src
tests/            tests pytest (extraction, BM25, API)
data/             généré au runtime (hors Git)
```

## Lancer en local

```powershell
# Agent (port 8080)
$env:DEEPSEEK_API_KEY="sk-..."
python agent\serveur.py

# Page (port 3000)
cd page
npm install
npm run dev
```

`page/.env.local` (voir `.env.example`) :

```env
AGENT_URL=http://127.0.0.1:8080/invocations
NEXT_PUBLIC_AGENT_URL=http://127.0.0.1:8080
```

## Tests

```powershell
# Depuis la racine de exemple-faq (44 tests : extraction, BM25, API)
python -m pytest tests -q

# Page
cd page
npm run typecheck
npm run build
```

## API du serveur documentaire

| Méthode | Route | Rôle |
|---|---|---|
| `GET` | `/ping` | santé |
| `GET` | `/sources` | sites + documents |
| `GET` | `/sites` | liste des sites |
| `POST` | `/sites` | `{ "url": "https://..." }` → site indexé + questions |
| `DELETE` | `/sites/{id}` | retire un site ajouté (les 5 de départ sont protégés) |
| `GET` | `/documents` | liste des documents |
| `POST` | `/documents` | upload multipart `fichier` (PDF/DOCX/TXT) |
| `DELETE` | `/documents/{id}` | retire un document |
| `POST` | `/invocations/api` | endpoint AG-UI utilisé par la route Next |

Garde-fous : URL `http(s)` publiques uniquement (adresses internes refusées), page limitée
à 2 Mo et 8 s, document limité à 10 Mo.

## Mettre à jour la copie de la brique

Après une modification dans `brique-chat/src`, recopier le contenu dans `page/chat/`.

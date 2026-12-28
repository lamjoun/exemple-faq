# exemple-faq

Exemple complet et évolué qui teste la brique
[`brique-chat`](https://github.com/lamjoun/brique-chat) de bout en bout : une
**FAQ documentaire** où l'on interroge 5 sites FAQ, des sites ajoutés par URL et des
documents PDF / DOCX / TXT importés, avec des **réponses citées**.

> **Version 0.2.1** (page et agent) · Dépôt privé · **47 tests** pytest · build Next.js OK
> Brique consommée par copie dans `page/chat/` (aucune dépendance npm interne).
> Deux interfaces sur le même agent : **`/`** (`Discussion` de la brique) et
> **`/assistant-ui`** (démo optionnelle assistant-ui).

## Sommaire

- [En bref](#en-bref)
- [Architecture](#architecture)
- [Fonctionnement du chat](#fonctionnement-du-chat)
- [Recherche et RAG (PDF et URL)](#recherche-et-rag-pdf-et-url)
- [Arborescence](#arborescence)
- [Prérequis](#prérequis)
- [Installation et lancement](#installation-et-lancement)
- [Guide d'utilisation](#guide-dutilisation)
- [Page `/assistant-ui` (démo assistant-ui)](#page-assistant-ui-démo-assistant-ui)
- [Configuration](#configuration)
- [Changer les ports](#changer-les-ports)
- [API du serveur](#api-du-serveur)
- [Garde-fous et limites](#garde-fous-et-limites)
- [Données et persistance](#données-et-persistance)
- [Tests et commandes](#tests-et-commandes)
- [Dépannage](#dépannage)
- [Lien avec la brique](#lien-avec-la-brique)
- [Versions et suite](#versions-et-suite)

## En bref

- **5 sites FAQ statiques** embarqués : football (Liga), santé (Ameli), impôts, logement,
  travail (`agent/corpus.py`).
- **Ajout de sites par URL** depuis le panneau Sources : téléchargement de la page,
  extraction du texte utile, **3 questions cliquables** générées automatiquement (ou
  questions génériques de repli), site **supprimable**.
- **Import de documents** PDF, DOCX et TXT (10 Mo maximum) : extraction du texte, découpage,
  **3 questions cliquables** générées automatiquement (phrases interrogatives du document,
  sinon questions génériques « ce document »), **sélection comme un site** (filtre + questions),
  supprimables.
- **RAG lexical (BM25) en Python pur** : stopwords français, tokenisation sans accents,
  aucun embeddings, aucun service externe. Le modèle ne répond qu'à partir des extraits
  retrouvés (top 4) et cite ses sources.
- **Agent Google ADK + LiteLLM + DeepSeek** avec trois outils : `chercher_faq`,
  `chercher_documents`, `lister_sources`.
- **Réponses citées** `[Nom de la source]` et mises en forme dans le chat (citations en
  **pastilles cliquables** : un site ouvre son URL dans un nouvel onglet, un document
  importé le sélectionne dans le panneau Sources ; gras, listes).
- **Deux interfaces sur le même agent** : `/` (`Discussion` de la brique) et
  `/assistant-ui` (démo optionnelle assistant-ui : mêmes sources, mêmes citations, plus
  les actions **Copier** et **Régénérer**).
- **Le chat passe par la route Next `creerRoute`** (`/api/agent/api`) : le navigateur
  n'appelle jamais l'agent AG-UI en direct.
- **Persistance locale** dans `data/etat.json`, hors Git.

## Architecture

> **Lire les schémas** : sur GitHub, chaque schéma s'affiche dans sa zone avec des
> contrôles de zoom et de déplacement (survoler le schéma, puis **Open dialog** pour
> l'ouvrir en plein écran). Les schémas sont volontairement **verticaux et compacts**
> pour rester lisibles à leur taille native, sans réduction automatique.

```mermaid
%%{init: {"themeVariables": {"fontSize": "14px"}, "flowchart": {"diagramPadding": 12, "nodeSpacing": 20, "rankSpacing": 26, "padding": 10, "wrappingWidth": 240}}}%%
flowchart TB
    NAV["<b>Navigateur</b><br/>/ : page.tsx : Discussion (page/chat : brique)<br/>/assistant-ui : assistant-ui/page.tsx<br/>+ PanneauSources · rendu.tsx · sources.tsx"]
    ROUTE["<b>Next.js :3000</b><br/>/api/agent/[moteur] · creerRoute"]
    AGUI["<b>Agent FastAPI :8080</b><br/>/invocations/api · AG-UI · SSE"]
    ADK["Agent ADK<br/>deepseek-flash + LiteLLM"]
    OUTILS["Outils ADK<br/>chercher_faq · chercher_documents<br/>lister_sources"]
    MOTEUR["Moteur BM25 + API REST<br/>/sites · /documents · /sources · /ping"]
    ETAT[("data/etat.json<br/>hors Git")]
    NAV -->|"chat : POST /api/agent/api"| ROUTE
    ROUTE -->|"AG-UI · SSE"| AGUI --> ADK --> OUTILS --> MOTEUR
    MOTEUR <--> ETAT
    NAV -.->|"sources : REST"| MOTEUR
```

Deux flux distincts :

| Flux | Chemin | Rôle |
|---|---|---|
| **Chat** | Navigateur → `/api/agent/api` (route Next `creerRoute`) → `POST /invocations/api` (AG-UI) → agent ADK → outils → BM25 | questions, réponses streamées et citées |
| **Sources** | Navigateur → `http://127.0.0.1:8080` (`/sites`, `/documents`, `/sources`) | ajout de site, import de document, suppression |

### Cycle d'une question

```mermaid
%%{init: {"themeVariables": {"fontSize": "14px"}, "flowchart": {"diagramPadding": 12, "nodeSpacing": 20, "rankSpacing": 26, "padding": 10, "wrappingWidth": 240}}}%%
flowchart TB
    U["1. Utilisateur<br/>clic suggestion ou saisie"] --> D["2. Discussion (brique)<br/>préfixe (Source : …) si sélection"]
    D -->|"POST /api/agent/api<br/>via la route Next creerRoute"| A["3. Agent AG-UI<br/>/invocations/api · SSE<br/>chercher_faq / chercher_documents"]
    A --> M["4. Outils ADK + Moteur BM25<br/>top 4 extraits, filtrés sur la source"]
    M -->|"extraits + noms des sources"| R["5. Réponse streamée citée<br/>[Nom de la source]"]
    R -->|"SSE relayé par la route"| V["6. Discussion<br/>citations en pastilles"]
```

### Cycle « ajouter un site par URL »

```mermaid
%%{init: {"themeVariables": {"fontSize": "14px"}, "flowchart": {"diagramPadding": 12, "nodeSpacing": 20, "rankSpacing": 26, "padding": 10, "wrappingWidth": 240}}}%%
flowchart TB
    U["1. Vous<br/>URL puis Ajouter"] -->|"POST /sites { url }"| S["2. Panneau → FastAPI /sites<br/>verifier_url_publique(url)"]
    S -->|"httpx GET · 8 s max"| W["3. Site public<br/>2 Mo max · 5 redirections"]
    W -->|"HTML"| X["4. Extraction, découpage<br/>3 questions, index BM25"]
    X -->|"201 site (id, nom, questions…)"| P["5. Site sélectionné<br/>questions cliquables · bouton ×"]
```

### Cycle « importer un document »

```mermaid
%%{init: {"themeVariables": {"fontSize": "14px"}, "flowchart": {"diagramPadding": 12, "nodeSpacing": 20, "rankSpacing": 26, "padding": 10, "wrappingWidth": 240}}}%%
flowchart TB
    U["1. Vous<br/>PDF · DOCX · TXT (10 Mo max)"] -->|"POST /documents<br/>multipart"| S["2. Panneau → FastAPI /documents<br/>extraire_document(nom, octets)"]
    S --> F["3. Texte extrait<br/>couche PDF · paragraphes DOCX<br/>ou contenu TXT"]
    F --> X["4. Découpage (~900 car.) · 3 questions<br/>index BM25 · sauvegarde etat.json"]
    X -->|"201 document (id, nom, type…)"| P["5. Document sélectionné<br/>questions cliquables · bouton ×"]
```

## Fonctionnement du chat

Les deux pages (`/` avec `Discussion` et `/assistant-ui` avec assistant-ui) suivent le même
cycle, partagent la même route Next `/api/agent/api` (`creerRoute`) et le même panneau
Sources.

1. **Sélection de source** : si un site **ou un document importé** est sélectionné dans le
   panneau, la page préfixe le message par `(Source : <nom de la source>)` grâce à
   `preparerMessage` de la brique.
2. **Agent** : les instructions demandent au modèle d'appeler toujours un outil de recherche
   et d'utiliser ce nom comme argument `source` pour limiter la recherche à cette source
   (`chercher_faq` pour un site, `chercher_documents` pour un document).
3. **Outils** : `chercher_faq(requete, source="")`, `chercher_documents(requete, source="")`
   et `lister_sources()`. La recherche BM25 renvoie les meilleurs extraits (4 par défaut)
   avec le nom de leur source.
4. **Réponse citée** : le modèle doit appuyer chaque affirmation sur les extraits et citer
   entre crochets, par exemple `[Logement — Location et dépôt de garantie]` ou
   `[reglement-club.pdf]`. S'il ne trouve rien, il le dit explicitement.
5. **Rendu** : `rendreTexte` de la page transforme les `[citations]` et les noms de sources
   (sites et documents) en pastilles `.citation`, les `**gras**` en `<strong>` et les lignes
   en paragraphes. Les pastilles sont **cliquables** : un site ouvre son URL dans un nouvel
   onglet, un document importé le sélectionne dans le panneau Sources. Les suggestions
   affichées sont les 3 questions de la source sélectionnée (site ou document), ou un mélange
   des sites + « Que contient mon document importé ? ».

## Recherche et RAG (PDF et URL)

### 1. Le processus pour un PDF et pour une URL : du RAG ?

Oui, c'est bien du **RAG** (*Retrieval-Augmented Generation*), avec une variante lexicale :
la recherche utilise **BM25**, sans embeddings ni base vectorielle.

Le point commun : PDF et URL font exactement le même traitement après l'extraction du
texte : découpage → index BM25 → top 4 extraits → le LLM ne répond qu'à partir de ces
extraits et cite ses sources.

```mermaid
%%{init: {"themeVariables": {"fontSize": "14px"}, "flowchart": {"diagramPadding": 12, "nodeSpacing": 20, "rankSpacing": 26, "padding": 10, "wrappingWidth": 240}}}%%
flowchart TB
    ENTREES["Entrées<br/>PDF / DOCX / TXT<br/>pypdf · python-docx · décodage<br/>URL : httpx GET (2 Mo, 8 s) → HTML<br/>BeautifulSoup : main/article<br/>sans nav, footer ni script"] --> TEXTE["Texte normalisé"]
    TEXTE --> CHUNKS["Découpage<br/>~900 caractères"]
    CHUNKS --> INDEX["Index BM25 en mémoire<br/>sauvegardé dans data/etat.json"]
    INDEX --> RECH["Recherche BM25 sur la question<br/>top 4 extraits (600 car.)"]
    RECH --> LLM["DeepSeek<br/>+ consigne de citation"]
    LLM --> REP["Réponse citée [source]"]
```

**PDF** :

1. Upload → `POST /documents` (10 Mo max). `pypdf` lit le texte page par page ; un PDF sans
   couche texte est refusé (pas d'OCR).
2. Découpage en morceaux d'environ 900 caractères, qui deviennent des fragments indexés
   (`source` = nom du fichier, `type: document`).
3. Questions : 3 questions cliquables extraites du document (ou génériques « ce document »).

**URL** :

1. `POST /sites` → validation de l'URL (http/https uniquement, adresses internes refusées),
   `httpx` avec timeout 8 s, 2 Mo max, 5 redirections.
2. `BeautifulSoup` garde le titre et le contenu principal (`main`/`article`), retire
   navigation, pied de page, scripts.
3. Même pipeline que le PDF : découpage ~900 caractères, 3 questions cliquables, index BM25
   (`source` = titre de la page ou nom d'hôte).

### RAG — ce qui est utilisé / ce qui ne l'est pas

| Utilisé | Non utilisé |
|---|---|
| Retrieval BM25 (k1=1,5 ; b=0,75), stopwords français, tokenisation sans accents | Embeddings, base vectorielle, recherche sémantique |
| Top 4 extraits renvoyés aux outils de l'agent, puis au LLM | Reranker, réécriture de requête, recherche hybride |
| Prompt qui interdit d'inventer et impose les citations `[Source]` | Chunks avec chevauchement |

En bref : **RAG lexical (sparse)** plutôt que RAG vectoriel. Pour des FAQ et documents
courts, c'est rapide, déterministe, gratuit et testable hors ligne.

## Arborescence

```text
exemple-faq/
├── README.md
├── EXPLOITATION.md     commandes complètes (lancement, arrêt des processus, ports, recette)
├── requirements.txt
├── .gitignore
├── .gitattributes
├── agent/
│   ├── corpus.py       5 sites FAQ statiques + questions génériques de repli (site, document)
│   ├── extraction.py   PDF / DOCX / TXT / HTML, découpage, questions, validation d'URL
│   ├── moteur.py       index BM25, sites ajoutés, documents, persistance data/etat.json
│   ├── outils.py       outils ADK (chercher_faq, chercher_documents, lister_sources)
│   ├── agent.py        agent ADK + instructions de citation
│   └── serveur.py      FastAPI : AG-UI /invocations/api + API /sites, /documents, /sources
├── page/
│   ├── package.json
│   ├── tsconfig.json
│   ├── .env.example
│   ├── app/
│   │   ├── page.tsx        page / : Discussion + PanneauSources + suggestions
│   │   ├── rendu.tsx       rendu des citations (pastilles cliquables), partagé par / et /assistant-ui
│   │   ├── assistant-ui/   page /assistant-ui (démo assistant-ui)
│   │   │   ├── page.tsx    Thread/Message/Composer/ActionBar + useAgUiRuntime + HttpAgent
│   │   │   └── assistant-ui.css   styles aui-*
│   │   ├── sources.tsx     panneau Sources (sites, ajout d'URL, documents)
│   │   ├── api.ts          appels à l'API des sources (NEXT_PUBLIC_AGENT_URL)
│   │   ├── globals.css     styles de la page, du panneau Sources et des citations
│   │   ├── layout.tsx      métadonnées et lang="fr"
│   │   ├── icon.svg        icône de l'application
│   │   ├── favicon.ico
│   │   └── api/agent/[moteur]/route.ts   route Next créée par creerRoute
│   └── chat/               copie de brique-chat/src (useAgent, Discussion,
│                           discussion.css, Graphique, reponse, creerRoute, index)
├── tests/
│   ├── conftest.py
│   ├── test_extraction.py  PDF, DOCX, TXT, HTML, découpage, questions, URL
│   ├── test_moteur.py      BM25, filtres, sites ajoutés, documents, persistance
│   ├── test_api.py         TestClient FastAPI (/sites, /documents, /sources, AG-UI)
│   └── fixtures/           reglement-club.txt / .pdf / .docx (essais manuels)
└── data/                   créé au runtime : etat.json (hors Git)
```

## Prérequis

| Outil | Version | Remarque |
|---|---|---|
| Python | 3.12+ | avec `pip` |
| Node.js / npm | 22+ / 10+ | Next.js 16 |
| Clé API DeepSeek | — | `DEEPSEEK_API_KEY` ; tout modèle compatible LiteLLM peut être choisi via `AGENT_MODELE` |

Les commandes ci-dessous sont données pour **PowerShell** (Windows). Sur macOS/Linux,
remplacer `$env:VAR="…"`, `.venv\Scripts\python.exe` et `Copy-Item` par `export VAR=…`,
`.venv/bin/python` et `cp`.

## Installation et lancement

### 1. Agent (port 8080)

```powershell
cd exemple-faq
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt

$env:DEEPSEEK_API_KEY = "sk-..."
python agent\serveur.py
```

Vérification dans un autre terminal :

```powershell
curl.exe -s http://127.0.0.1:8080/ping
# {"status":"Healthy"}
```

### 2. Page Next.js (port 3000)

```powershell
cd exemple-faq\page
Copy-Item .env.example .env.local   # renseigner AGENT_URL et NEXT_PUBLIC_AGENT_URL
npm install
npm run dev
```

`.env.local` :

```env
AGENT_URL=http://127.0.0.1:8080/invocations
NEXT_PUBLIC_AGENT_URL=http://127.0.0.1:8080
```

Ouvrir **http://localhost:3000**. Les deux pages sont servies par le même serveur Next :

- **http://localhost:3000/** → `Discussion` (brique `brique-chat`) ;
- **http://localhost:3000/assistant-ui** → démo assistant-ui (mêmes sources, même agent).

> `DEEPSEEK_API_KEY` reste dans l'environnement de l'agent : la page n'en a pas besoin.
> `AGENT_URL` sert à la route Next `creerRoute` (côté serveur) ; `NEXT_PUBLIC_AGENT_URL`
> sert au navigateur pour le panneau Sources.

### Démarrage rapide

| Terminal | Commande |
|---|---|
| 1 — agent | `cd exemple-faq; $env:DEEPSEEK_API_KEY="sk-..."; python agent\serveur.py` |
| 2 — page | `cd exemple-faq\page; npm run dev` |
| Navigateur | http://localhost:3000/ et http://localhost:3000/assistant-ui |

### Arrêter les processus

```powershell
# Voir ce qui écoute sur 3000 et 8080, puis tout arrêter d'un coup
Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue |
  Where-Object { $_.LocalPort -in 3000,8080 } |
  ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }
```

Détail (arrêt en deux temps, réinitialisation des données, recette complète) :
[`EXPLOITATION.md`](EXPLOITATION.md).

## Guide d'utilisation

### Panneau Sources (gauche)

- **Toutes les sources** : interroge les 5 sites, les sites ajoutés et les documents.
- **Choisir un site ou un document** : le filtre pour les questions suivantes et affiche
  ses 3 questions cliquables dans le chat.
- **Ajouter un site** : saisir une URL publique (`https://…`) puis **Ajouter**. Le site est
  téléchargé, indexé, sélectionné et ajouté à la liste avec la mention « ajouté » ; un
  bouton **×** permet de le retirer. Les 5 sites de départ ne sont pas supprimables.
- **Documents** : choisir un fichier `.pdf`, `.docx` ou `.txt` (10 Mo max) puis **Importer
  le document**. Il apparaît dans la liste avec son type, son nombre d'extraits et un
  bouton **×** pour le retirer. Il est **automatiquement sélectionné** et ses 3 questions
  cliquables s'affichent ; on peut ensuite le sélectionner ou le désélectionner comme un
  site (état actif ✓, sous-titre et suggestions mis à jour).

### Discussion (droite)

- **Questions suggérées** : cliquables, elles changent selon la source sélectionnée
  (site ou document).
- **Champ libre** : poser n'importe quelle question puis **Demander**.
- **Arrêter** : annule la réponse en cours (le flux est interrompu côté route Next).
- **Recommencer** : vide le fil et revient à l'écran d'accueil.
- **Réponses** : streamées en direct, avec citations en **pastilles cliquables** (site →
  URL dans un nouvel onglet ; document importé → sélection dans le panneau Sources).

### Page `/assistant-ui` (démo assistant-ui)

Même panneau Sources, mêmes suggestions, mêmes citations et même bouton **Arrêter** que
`/` ; l'interface est construite avec les composants natifs **assistant-ui**
(`ThreadPrimitive`, `MessagePrimitive`, `ComposerPrimitive`, `ActionBarPrimitive`) branchés
sur `useAgUiRuntime` + `HttpAgent({ url: "/api/agent/api" })`.

- **Copier** : sous chaque réponse, copie le texte dans le presse-papiers (retour visuel
  « Copié »).
- **Régénérer** : sur la dernière réponse, supprime le dernier échange (réponse + question)
  et réenvoie la question pour obtenir une nouvelle réponse. (Le `Reload` standard
  d'assistant-ui n'est pas utilisé : il rejoue la même question avec le même id de
  message, que le backend `ag_ui_adk` ignore.)
- **Citations cliquables**, **Arrêter** et **erreurs** : identiques à `/`.

### Parcours de test conseillé

1. Cliquer une question suggérée (ex. « Quel est le montant maximal du dépôt de garantie ? »)
   → réponse citée `[Logement — Location et dépôt de garantie]`.
2. Ajouter `https://www.banque-france.fr/foire-aux-questions` ou
   `https://www.demarches-simplifiees.fr/faq` → 3 questions cliquables apparaissent.
3. Importer `tests/fixtures/reglement-club.pdf` (ou `.docx` / `.txt`) → le document est
   sélectionné et ses 3 questions s'affichent ; cliquer une question, ou demander :
   « Quel est le tarif de la cotisation annuelle et quels sont les horaires de la piscine ? »
   → réponse citée `[reglement-club.pdf]`. Basculer sur **Toutes les sources** puis
   recliquer le document : les suggestions changent ; le supprimer avec **×** remet la
   sélection sur **Toutes les sources**.
4. Tester les erreurs : ajouter `http://127.0.0.1:8080/ping` (adresse interne refusée) ou
   deux fois la même URL (doublon refusé).
5. Supprimer le site ajouté et les documents avec **×** : retour à 5 sites et 0 document.
6. Comparer avec **http://localhost:3000/assistant-ui** : poser la même question, vérifier
   les **pastilles cliquables**, **Copier**, **Régénérer** (mono et multi-tours), **Arrêter**.

## Configuration

### Agent (variables d'environnement)

| Variable | Défaut | Rôle |
|---|---|---|
| `DEEPSEEK_API_KEY` | — | clé du modèle (obligatoire pour répondre) |
| `AGENT_MODELE` | `deepseek/deepseek-flash` | modèle LiteLLM (`fournisseur/modele`) |
| `AGENT_HOTE` | `127.0.0.1` | interface d'écoute FastAPI |
| `AGENT_PORT` | `8080` | port du serveur |
| `FAQ_DATA_DIR` | `exemple-faq/data` | dossier de persistance (`etat.json`) |

### Page (`.env.local`)

| Variable | Défaut dans le code | Rôle |
|---|---|---|
| `AGENT_URL` | `http://127.0.0.1:8080/invocations` | base utilisée par `creerRoute` ; le moteur `api` est ajouté en suffixe |
| `NEXT_PUBLIC_AGENT_URL` | `http://127.0.0.1:8080` | base appelée par le navigateur pour `/sites`, `/documents`, `/sources` |

Après modification de `NEXT_PUBLIC_AGENT_URL`, relancer `npm run dev` (ou reconstruire).

## Changer les ports

| Élément | Où c'est défini | Défaut | Comment changer |
|---|---|---|---|
| Port de l'agent | variable `AGENT_PORT` lue dans `agent\serveur.py` (`uvicorn.run`) | `8080` | `$env:AGENT_PORT = "8090"` avant `python agent\serveur.py` (ou modifier le défaut dans `serveur.py`) |
| Port de la page Next | script `dev` de `page\package.json` : `"dev": "next dev -p 3000"` | `3000` | modifier `-p 3000` en `-p 3001` dans `package.json`, ou lancer `npx next dev -p 3001` |
| URL de l'agent côté page | `page\.env.local` : `AGENT_URL`, `NEXT_PUBLIC_AGENT_URL` | `http://127.0.0.1:8080/...` | si le port agent change : `AGENT_URL=http://127.0.0.1:8090/invocations` et `NEXT_PUBLIC_AGENT_URL=http://127.0.0.1:8090`, puis relancer la page |
| CORS de l'agent | `allow_origins` dans `agent\serveur.py` | `localhost`/`127.0.0.1` sur `3000` et `3001` | si la page tourne sur un autre port, ajouter `http://localhost:<port>` et `http://127.0.0.1:<port>`, puis relancer l'agent |

Après un changement de port, adapter aussi les commandes d'arrêt (`-in 3000,8080`) au
nouveau couple de ports. Recette complète et exemples : [`EXPLOITATION.md`](EXPLOITATION.md) §18.

## API du serveur

| Méthode | Route | Corps | Réponse |
|---|---|---|---|
| `GET` | `/ping` | — | `{"status":"Healthy"}` |
| `GET` | `/sources` | — | `{"sites":[…],"documents":[…]}` |
| `GET` | `/sites` | — | `{"sites":[…]}` |
| `POST` | `/sites` | `{"url":"https://…","nom":"optionnel"}` | `201` site indexé (`id`, `nom`, `url`, `theme`, `questions`, `ajoute`, `morceaux`) ; `400` si URL refusée, doublon, page illisible ou trop lourde |
| `DELETE` | `/sites/{id}` | — | `{"ok":true}` ; `400` pour un site de départ ; `404` inconnu |
| `GET` | `/documents` | — | `{"documents":[…]}` |
| `POST` | `/documents` | multipart `fichier` | `201` document (`id`, `nom`, `type`, `taille`, `morceaux`, `questions`, `ajoute_le`) ; `400` si format, taille ou texte invalide |
| `DELETE` | `/documents/{id}` | — | `{"ok":true}` ; `404` inconnu |
| `POST` | `/invocations/api` | JSON AG-UI | flux SSE AG-UI (utilisé par la route Next, pas par le navigateur) |

Exemples :

```powershell
# Ajouter un site
curl.exe -s -X POST http://127.0.0.1:8080/sites `
  -H "Content-Type: application/json" `
  -d '{\"url\":\"https://www.demarches-simplifiees.fr/faq\"}'

# Importer un document
curl.exe -s -X POST http://127.0.0.1:8080/documents `
  -F "fichier=@tests/fixtures/reglement-club.pdf"

# Lister les sources
curl.exe -s http://127.0.0.1:8080/sources
```

CORS est ouvert pour le développement aux origines `http://localhost:3000`,
`http://127.0.0.1:3000`, `http://localhost:3001` et `http://127.0.0.1:3001`.

## Garde-fous et limites

| Sujet | Règle |
|---|---|
| Schéma d'URL | `http` ou `https` uniquement ; sans schéma, `https://` est ajouté |
| Adresses internes | refusées : `localhost`, `127.0.0.1`, `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `169.254.0.0/16`, `[::1]`, IP privées / réservées / multicast, hôtes `.local`, `.internal`, noms sans point |
| Téléchargement de page | HTML/XML uniquement, **2 Mo** max, **8 s** de délai (connexion 5 s), **5** redirections max ; erreurs HTTP, timeout et page sans texte → message lisible |
| Site ajouté | **une seule page** indexée (pas de crawl), découpée en extraits d'environ 900 caractères ; 3 questions extraites des phrases interrogatives (10–120 caractères, dédupliquées) ou questions génériques de repli ; doublon d'URL refusé |
| Sites de départ | les 5 FAQ statiques ne peuvent pas être supprimées |
| Documents | `.pdf`, `.docx`, `.txt` uniquement ; **10 Mo** max ; texte vide ou illisible refusé ; PDF scannés sans couche texte non pris en charge (pas d'OCR) ; 3 questions extraites des phrases interrogatives (10–120 caractères, dédupliquées) ou questions génériques « ce document » ; sélection et filtre `source` comme un site |
| Recherche | BM25 lexical pur Python, 4 extraits par défaut ; pas d'embeddings, pas de recherche sémantique |
| Stockage | `data/etat.json` local (les textes des extraits y sont stockés pour reconstruire l'index au démarrage) |
| Démo locale | pas d'authentification ; l'agent écoute sur `127.0.0.1` par défaut |

## Données et persistance

- Les **5 sites de départ** viennent de `agent/corpus.py` et ne sont jamais écrits dans
  `data/`.
- Les **sites ajoutés** et les **documents importés** (avec leurs textes découpés) sont
  enregistrés dans `data/etat.json` à chaque ajout ou suppression, puis rechargés au
  démarrage.
- **Réinitialiser** : arrêter l'agent, supprimer `data/etat.json` (ou le dossier `data/`),
  relancer l'agent → retour aux 5 sites et 0 document.
- `data/`, `.env.local`, `node_modules/`, `.next/`, `__pycache__/`, `.pytest_cache/` sont
  ignorés par Git.

## Tests et commandes

Toutes les commandes se lancent depuis la **racine du dépôt** (disque local de préférence,
pas un partage réseau) :

```powershell
# Tests Python : 47 tests (extraction, BM25/sites/documents, API FastAPI)
python -m pytest tests -q

# Page Next.js
cd page
npm run typecheck      # tsc --noEmit
npm run build          # build de production
npm run dev            # serveur de développement, port 3000
```

- Les tests Python n'appellent **jamais** le LLM et **jamais** le réseau : le moteur utilise
  un dossier temporaire (`tmp_path`) et `_telecharger_page` est remplacé par un HTML de test ;
  l'API est testée avec `fastapi.testclient.TestClient` (clé DeepSeek factice dans
  `tests/conftest.py`).
- `tests/fixtures/` contient trois fichiers du même règlement (TXT, PDF, DOCX) pour les
  essais manuels dans le navigateur ; les tests fabriquent leurs propres échantillons.
- Le build Next.js 16 peut réécrire `page/tsconfig.json` (ajout de `allowJs`,
  `incremental`, `.next/types`, `plugins`) : c'est normal.

## Dépannage

| Symptôme | Cause probable | Solution |
|---|---|---|
| Le panneau affiche « Serveur documentaire injoignable (http://127.0.0.1:8080) » | agent arrêté ou `NEXT_PUBLIC_AGENT_URL` incorrect | lancer `python agent\serveur.py`, vérifier `GET /ping`, relancer `npm run dev` après modification de `.env.local` |
| Le chat répond `502 agent injoignable` ou « je n'arrive pas à répondre » | agent arrêté ou `AGENT_URL` incorrecte | vérifier `AGENT_URL=http://127.0.0.1:8080/invocations` (sans `/api` à la fin) |
| Erreur CORS dans la console du navigateur | page servie sur un autre port que 3000/3001 | lancer `npm run dev` (port 3000) ou ajouter l'origine dans `allow_origins` de `serveur.py` (voir « Changer les ports ») |
| **Régénérer** ne relance pas la réponse | `ActionBarPrimitive.Reload` rejoue le même id de message, ignoré par `ag_ui_adk` (flux vide) | le bouton custom supprime le dernier échange et réenvoie la question (nouvel id) — comportement normal de la page |
| L'agent démarre mais ne répond pas | `DEEPSEEK_API_KEY` absente ou invalide | relancer l'agent avec `$env:DEEPSEEK_API_KEY="sk-..."` |
| « Le site a répondu avec le code HTTP 403/404 » | site protégé ou inexistant | essayer une autre page FAQ publique |
| « La page ne contient pas de texte exploitable » | page rendue uniquement en JavaScript ou composée de liens/scripts | essayer une page HTML statique avec le contenu dans `<main>` ou `<article>` |
| Le site ajouté n'est pas une FAQ | la page est un sommaire de liens | l'extraction n'indexe que la page fournie ; préférer une page qui contient les réponses |
| « PDF illisible » ou document vide | PDF scanné sans couche texte, ou fichier vide | utiliser un PDF avec texte, un DOCX ou un TXT |
| Port 8080 ou 3000 déjà utilisé | ancien processus | `Get-NetTCPConnection -LocalPort 8080` puis `Stop-Process -Id <pid> -Force` |
| Les tests pytest échouent à l'import | mauvaise racine | lancer `python -m pytest tests -q` depuis la racine `exemple-faq` |
| Le build Next réécrit `tsconfig.json` | comportement de Next.js 16 | accepter les modifications ou les committer |

## Lien avec la brique

- `page/chat/` est une **copie** de `brique-chat/src` (v0.2.0) : `useAgent`, `Discussion`,
  `discussion.css`, `Graphique`, `reponse.ts`, `creerRoute`, `index.ts`.
- La page consomme la brique par imports relatifs :
  `import { Discussion } from "../chat/react/Discussion"`.
- La route Next `app/api/agent/[moteur]/route.ts` est créée par `creerRoute` avec
  `moteurs: ["api"]` et `urlAgent: process.env.AGENT_URL`.
- Pour mettre à jour la copie après une évolution de la brique :

```powershell
Remove-Item -Recurse -Force page\chat
Copy-Item -Recurse -Force ..\brique-chat\src page\chat
```

- Ne pas modifier `page/chat/` directement : les corrections vont dans `brique-chat`, puis
  sont recopiées.
- La page `/assistant-ui` **n'utilise pas** `page/chat/` pour l'interface : elle branche
  assistant-ui sur la même route `creerRoute` (`/api/agent/api`) et le même agent ; le
  rendu des citations est partagé via `page/app/rendu.tsx`. Le code de `brique-chat` reste
  inchangé (seul son README documente l'option assistant-ui).

## Versions et suite

| Version | Contenu |
|---|---|
| **v0.2.1** | sélection des documents importés comme les sites : 3 questions cliquables générées à l'import (ou génériques « ce document »), document sélectionné automatiquement, filtre `chercher_documents(requete, source="")`, préfixe `(Source : …)` et citations des documents reconnues, complétion des documents déjà présents dans `data/etat.json` ; **47 tests** |
| v0.2.0 | agent ADK + BM25 + 5 FAQ + ajout de sites par URL + documents PDF/DOCX/TXT + réponses citées + panneau Sources + route Next `creerRoute` + persistance `data/etat.json` + 44 tests + README complet |
| v0.1.0 | première version : agent ADK minimal, page Next pointant en direct sur l'agent, sans ajout de site ni document |

**Démo assistant-ui (page `/assistant-ui`, optionnelle)** — spike **concluant** (28/12/2026),
fusionné dans `main` (merge `b1aaaa6`) aux côtés de `/`. assistant-ui se plugge sur le même
client AG-UI et la même route `creerRoute`. La page utilise les composants natifs
(`AssistantRuntimeProvider`, `ThreadPrimitive`, `MessagePrimitive`, `ComposerPrimitive`,
`ActionBarPrimitive`) branchés sur `useAgUiRuntime` + `HttpAgent` pointant sur
`/api/agent/api`. `tsc --noEmit` et `npm run build` passent.

- **Page existante** : http://localhost:3000/ (interface `Discussion`, v0.2.1)
- **Page démo** : http://localhost:3000/assistant-ui (composants assistant-ui)
- **Fonctionnalité mise en évidence** : **Copier** (`ActionBarPrimitive.Copy`) et
  **Régénérer** (bouton custom sur la dernière réponse, car `Reload` rejoue un id déjà
  traité que `ag_ui_adk` ignore) — absents de `Discussion`.
- **Parité avec `/`** : panneau Sources, suggestions, citations en pastilles **cliquables**
  (site → URL dans un nouvel onglet, document → sélection dans le panneau Sources), préfixe
  `(Source : …)`, bouton Arrêter, erreurs.
- **Dépendances ajoutées** : `@assistant-ui/react` (`^0.16.0`), `@assistant-ui/react-ag-ui`
  (`^0.1.21`) ; `@ag-ui/client@1.0.5` reste épinglé (vérifier `npm ls @ag-ui/client`).
- **Fichiers ajoutés** : `page/app/assistant-ui/page.tsx`, `page/app/assistant-ui/assistant-ui.css`,
  `page/app/rendu.tsx` (extraction de `rendreReponse` de `page.tsx`, importée par `/` et
  `/assistant-ui`).
- **Verdict** : **concluant**, consigné dans `PILOTAGE.md` §7 (détail : `SPIKE-assistant-ui.md`).

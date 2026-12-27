"""Moteur documentaire : sites FAQ, documents importés, index BM25 lexical.

Aucune dépendance à un service externe : l'index est reconstruit en mémoire
à partir des textes stockés localement dans `data/etat.json` (hors Git).
"""

from __future__ import annotations

import datetime
import json
import math
import os
import re
import threading
import unicodedata
import uuid
from pathlib import Path
from urllib.parse import urlsplit

import httpx

from .corpus import QUESTIONS_GENERIQUES_DOCUMENT, SITES_INITIAUX
from .extraction import (
    decouper,
    extraire_document,
    extraire_html,
    questions_depuis_texte,
    verifier_url_publique,
)

TAILLE_MAX_PAGE = 2_000_000  # 2 Mo
TAILLE_MAX_DOCUMENT = 10_000_000  # 10 Mo
DELAI_SITE = 8.0

MOTS_VIDES = {
    "au", "aux", "avec", "ce", "ces", "dans", "de", "des", "du", "elle", "en",
    "est", "et", "eux", "il", "ils", "je", "la", "le", "les", "leur", "leurs",
    "lui", "ma", "mais", "me", "meme", "mes", "moi", "mon", "ne", "nos", "notre",
    "nous", "on", "ou", "par", "pas", "pour", "qu", "que", "quel", "quelle",
    "quelles", "quels", "qui", "sa", "se", "ses", "son", "sur", "ta", "te",
    "tes", "toi", "ton", "tu", "un", "une", "vos", "votre", "vous", "y", "a",
    "ai", "as", "avait", "avez", "avoir", "c", "ca", "cela", "d", "elle", "fait",
    "faire", "faut", "l", "plus", "sans", "sont", "tres", "tout", "tous", "toute",
    "toutes", "etre", "comment", "pourquoi", "quand", "combien", "dont", "si",
}


def normaliser(texte: str) -> str:
    decompose = unicodedata.normalize("NFKD", (texte or "").lower())
    return "".join(c for c in decompose if not unicodedata.combining(c))


def tokeniser(texte: str) -> list[str]:
    mots = re.findall(r"[a-z0-9]+", normaliser(texte))
    return [mot for mot in mots if len(mot) >= 2 and mot not in MOTS_VIDES]


def _slug(texte: str) -> str:
    morceaux = re.findall(r"[a-z0-9]+", normaliser(texte))
    return "-".join(morceaux)[:32] or "site"


class Moteur:
    def __init__(self, dossier_donnees: str | Path | None = None) -> None:
        self.dossier = Path(
            dossier_donnees
            or os.environ.get("FAQ_DATA_DIR")
            or Path(__file__).resolve().parents[1] / "data"
        )
        self.fichier_etat = self.dossier / "etat.json"
        self.verrou = threading.RLock()

        self.sites: list[dict] = []
        self.documents: list[dict] = []
        self.morceaux: list[dict] = []

        self._tokens: list[list[str]] = []
        self._df: dict[str, int] = {}
        self._longueurs: list[int] = []
        self._longueur_moyenne: float = 1.0

        self._charger_sites_initiaux()
        self._charger_etat()
        self.reconstruire()

    # ------------------------------------------------------------------ index

    def _charger_sites_initiaux(self) -> None:
        for modele in SITES_INITIAUX:
            textes = decouper(modele["contenu"])
            site = {
                "id": modele["id"],
                "nom": modele["nom"],
                "url": modele["url"],
                "theme": modele["theme"],
                "description": modele["description"],
                "questions": list(modele["questions"]),
                "ajoute": False,
                "morceaux": len(textes),
                "textes": textes,
            }
            self.sites.append(site)
            self._indexer_textes(site["id"], site["nom"], "site", site["url"], textes)

    def _ajouter_morceaux(
        self, source_id: str, source: str, type_source: str, url: str, textes: list[str]
    ) -> None:
        self.morceaux = [m for m in self.morceaux if m["source_id"] != source_id]
        for indice, texte in enumerate(textes):
            self.morceaux.append(
                {
                    "id": f"{source_id}-{indice}",
                    "source_id": source_id,
                    "source": source,
                    "url": url,
                    "type": type_source,
                    "texte": texte,
                }
            )

    def _indexer_textes(
        self, source_id: str, source: str, type_source: str, url: str, textes: list[str]
    ) -> None:
        self._ajouter_morceaux(source_id, source, type_source, url, textes)

    def reconstruire(self) -> None:
        self._tokens = []
        self._df = {}
        self._longueurs = []
        for morceau in self.morceaux:
            tokens = tokeniser(morceau["source"] + " " + morceau["texte"])
            self._tokens.append(tokens)
            self._longueurs.append(len(tokens))
            for mot in set(tokens):
                self._df[mot] = self._df.get(mot, 0) + 1
        total = sum(self._longueurs)
        self._longueur_moyenne = (total / len(self._longueurs)) if self._longueurs else 1.0

    def chercher(
        self,
        requete: str,
        limite: int = 4,
        type_source: str | None = None,
        source: str | None = None,
        source_id: str | None = None,
    ) -> list[dict]:
        """Recherche BM25 ; `source` filtre par nom ou identifiant (sous-chaîne)."""
        with self.verrou:
            mots = tokeniser(requete)
            if not mots or not self.morceaux:
                return []

            n = len(self.morceaux)
            k1, b = 1.5, 0.75
            filtre = (source or "").strip().casefold()
            resultats: list[tuple[float, int]] = []

            for i, morceau in enumerate(self.morceaux):
                if type_source and morceau["type"] != type_source:
                    continue
                if source_id and morceau["source_id"] != source_id:
                    continue
                if filtre and filtre not in morceau["source"].casefold() and filtre not in morceau["source_id"].casefold():
                    continue

                tokens = self._tokens[i]
                longueur = self._longueurs[i] or 1
                frequences: dict[str, int] = {}
                for mot in tokens:
                    frequences[mot] = frequences.get(mot, 0) + 1

                score = 0.0
                for mot in set(mots):
                    tf = frequences.get(mot, 0)
                    if tf == 0:
                        continue
                    df = self._df.get(mot, 0)
                    idf = math.log(1 + (n - df + 0.5) / (df + 0.5))
                    denominateur = tf + k1 * (1 - b + b * longueur / self._longueur_moyenne)
                    score += idf * (tf * (k1 + 1) / denominateur)
                if score > 0:
                    resultats.append((score, i))

            resultats.sort(key=lambda paire: (-paire[0], paire[1]))
            sortie = []
            for score, i in resultats[: max(1, limite)]:
                morceau = self.morceaux[i]
                sortie.append(
                    {
                        "id": morceau["id"],
                        "source_id": morceau["source_id"],
                        "source": morceau["source"],
                        "url": morceau["url"],
                        "type": morceau["type"],
                        "extrait": morceau["texte"][:600],
                        "score": round(score, 3),
                    }
                )
            return sortie

    # ------------------------------------------------------------ vue publique

    @staticmethod
    def _public(element: dict) -> dict:
        return {
            cle: valeur
            for cle, valeur in element.items()
            if cle not in {"textes", "contenu"} and not cle.startswith("_")
        }

    def lister_sites(self) -> list[dict]:
        with self.verrou:
            return [self._public(site) for site in self.sites]

    def lister_documents(self) -> list[dict]:
        with self.verrou:
            return [self._public(document) for document in self.documents]

    def lister_sources(self) -> list[dict]:
        with self.verrou:
            return [
                {"id": s["id"], "nom": s["nom"], "type": "site", "url": s["url"]}
                for s in self.sites
            ] + [
                {"id": d["id"], "nom": d["nom"], "type": d["type"]}
                for d in self.documents
            ]

    # -------------------------------------------------------------------- sites

    def _telecharger_page(self, url: str) -> str:
        entetes = {"User-Agent": "exemple-faq/0.2 (brique-chat)"}
        try:
            with httpx.Client(
                follow_redirects=True,
                timeout=httpx.Timeout(DELAI_SITE, connect=5.0),
                max_redirects=5,
                headers=entetes,
            ) as client:
                with client.stream("GET", url) as reponse:
                    if reponse.status_code >= 400:
                        raise ValueError(
                            f"Le site a répondu avec le code HTTP {reponse.status_code}."
                        )
                    type_contenu = reponse.headers.get("content-type", "").lower()
                    if "html" not in type_contenu and "xml" not in type_contenu:
                        raise ValueError("La page n'est pas une page HTML.")
                    contenu = bytearray()
                    for bloc in reponse.iter_bytes():
                        contenu.extend(bloc)
                        if len(contenu) > TAILLE_MAX_PAGE:
                            raise ValueError("La page est trop volumineuse (2 Mo maximum).")
                    encodage = reponse.encoding or "utf-8"
                    return bytes(contenu).decode(encodage, errors="replace")
        except ValueError:
            raise
        except httpx.TimeoutException as erreur:
            raise ValueError("Le site n'a pas répondu à temps (délai de 8 secondes).") from erreur
        except httpx.HTTPError as erreur:
            raise ValueError(f"Impossible de récupérer le site : {erreur}") from erreur

    def ajouter_site(self, url: str, nom: str | None = None) -> dict:
        url_valide = verifier_url_publique(url)
        with self.verrou:
            if any(site["url"].rstrip("/") == url_valide.rstrip("/") for site in self.sites):
                raise ValueError("Ce site est déjà indexé.")

            html = self._telecharger_page(url_valide)
            titre, texte = extraire_html(html, url_valide)
            textes = decouper(texte)
            if not textes:
                raise ValueError("La page ne contient pas de texte exploitable.")

            hote = urlsplit(url_valide).netloc.removeprefix("www.") or "site"
            identifiant = f"site-{_slug(hote)}-{uuid.uuid4().hex[:6]}"
            nom_final = (nom or titre or hote).strip()[:120] or hote
            questions = questions_depuis_texte(texte, 3)

            site = {
                "id": identifiant,
                "nom": nom_final,
                "url": url_valide,
                "theme": "Site ajouté",
                "description": f"Site ajouté ({hote})",
                "questions": questions,
                "ajoute": True,
                "morceaux": len(textes),
                "textes": textes,
            }
            self.sites.append(site)
            self._indexer_textes(identifiant, nom_final, "site", url_valide, textes)
            self.reconstruire()
            self.sauvegarder()
            return self._public(site)

    def supprimer_site(self, site_id: str) -> None:
        with self.verrou:
            site = next((s for s in self.sites if s["id"] == site_id), None)
            if not site:
                raise KeyError(site_id)
            if not site.get("ajoute"):
                raise ValueError("Les sites de départ ne peuvent pas être supprimés.")
            self.sites = [s for s in self.sites if s["id"] != site_id]
            self.morceaux = [m for m in self.morceaux if m["source_id"] != site_id]
            self.reconstruire()
            self.sauvegarder()

    # --------------------------------------------------------------- documents

    def ajouter_document(self, nom_fichier: str, donnees: bytes) -> dict:
        if len(donnees) > TAILLE_MAX_DOCUMENT:
            raise ValueError("Le document est trop volumineux (10 Mo maximum).")
        type_document, texte = extraire_document(nom_fichier, donnees)
        textes = decouper(texte)
        if not textes:
            raise ValueError("Le document ne contient pas de texte exploitable.")

        with self.verrou:
            identifiant = f"doc-{uuid.uuid4().hex[:8]}"
            nom_propre = Path(nom_fichier).name[:120]
            questions = questions_depuis_texte(texte, 3, QUESTIONS_GENERIQUES_DOCUMENT)
            document = {
                "id": identifiant,
                "nom": nom_propre,
                "type": type_document,
                "taille": len(donnees),
                "morceaux": len(textes),
                "questions": questions,
                "ajoute_le": datetime.datetime.now().isoformat(timespec="seconds"),
                "textes": textes,
            }
            self.documents.append(document)
            self._indexer_textes(identifiant, nom_propre, "document", "", textes)
            self.reconstruire()
            self.sauvegarder()
            return self._public(document)

    def supprimer_document(self, document_id: str) -> None:
        with self.verrou:
            document = next((d for d in self.documents if d["id"] == document_id), None)
            if not document:
                raise KeyError(document_id)
            self.documents = [d for d in self.documents if d["id"] != document_id]
            self.morceaux = [m for m in self.morceaux if m["source_id"] != document_id]
            self.reconstruire()
            self.sauvegarder()

    # ------------------------------------------------------------- persistance

    def _charger_etat(self) -> None:
        if not self.fichier_etat.exists():
            return
        try:
            etat = json.loads(self.fichier_etat.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            return

        for site in etat.get("sites_ajoutes", []):
            textes = site.get("textes") or []
            if not site.get("id") or not textes:
                continue
            site["ajoute"] = True
            site["morceaux"] = len(textes)
            self.sites.append(site)
            self._indexer_textes(site["id"], site["nom"], "site", site.get("url", ""), textes)

        for document in etat.get("documents", []):
            textes = document.get("textes") or []
            if not document.get("id") or not textes:
                continue
            document["morceaux"] = len(textes)
            if not document.get("questions"):
                # État écrit avant l'ajout des questions sur les documents.
                document["questions"] = questions_depuis_texte(
                    "\n\n".join(textes), 3, QUESTIONS_GENERIQUES_DOCUMENT
                )
            self.documents.append(document)
            self._indexer_textes(document["id"], document["nom"], "document", "", textes)

    def sauvegarder(self) -> None:
        self.dossier.mkdir(parents=True, exist_ok=True)
        etat = {
            "sites_ajoutes": [s for s in self.sites if s.get("ajoute")],
            "documents": self.documents,
        }
        temporaire = self.fichier_etat.with_suffix(".json.tmp")
        temporaire.write_text(
            json.dumps(etat, ensure_ascii=False, indent=2), encoding="utf-8"
        )
        temporaire.replace(self.fichier_etat)


# Instance utilisée par le serveur et les outils de l'agent.
moteur = Moteur()

"""Outils ADK de l'agent : recherche BM25 dans les sites FAQ et les documents."""

from __future__ import annotations

import json

from .moteur import moteur


def chercher_faq(requete: str, source: str = "") -> str:
    """Cherche des extraits dans les sites FAQ indexés (FAQ de départ et sites ajoutés).

    Args:
        requete: Mots-clés ou question en français.
        source: Nom ou identifiant facultatif d'un site pour limiter la recherche à ce site.

    Returns:
        Un JSON avec la liste des extraits trouvés (source, url, extrait, score).
    """
    resultats = moteur.chercher(
        requete, limite=4, type_source="site", source=source or None
    )
    return json.dumps({"resultats": resultats}, ensure_ascii=False)


def chercher_documents(requete: str, source: str = "") -> str:
    """Cherche des extraits dans les documents importés (PDF, DOCX, TXT).

    Args:
        requete: Mots-clés ou question en français.
        source: Nom ou identifiant facultatif d'un document pour limiter la recherche à ce document.

    Returns:
        Un JSON avec la liste des extraits trouvés (source, extrait, score).
    """
    resultats = moteur.chercher(
        requete, limite=4, type_source="document", source=source or None
    )
    return json.dumps({"resultats": resultats}, ensure_ascii=False)


def lister_sources() -> str:
    """Liste les sources indexées : sites FAQ (id, nom, url) et documents importés.

    Returns:
        Un JSON avec les sites et les documents disponibles.
    """
    return json.dumps({"sources": moteur.lister_sources()}, ensure_ascii=False)

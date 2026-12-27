"""Extraction de texte : documents (PDF, DOCX, TXT), pages HTML et découpage."""

from __future__ import annotations

import io
import ipaddress
import re
from urllib.parse import urlsplit

from bs4 import BeautifulSoup

from .corpus import QUESTIONS_GENERIQUES

TAILLE_MORCEAU = 900
EXTENSIONS_DOCUMENTS = {".pdf": "pdf", ".docx": "docx", ".txt": "txt"}


def normaliser_texte(texte: str) -> str:
    texte = texte.replace("\r\n", "\n").replace("\r", "\n")
    texte = re.sub(r"[ \t]+", " ", texte)
    texte = re.sub(r"\n{3,}", "\n\n", texte)
    lignes = [ligne.strip() for ligne in texte.split("\n")]
    return "\n".join(lignes).strip()


def decouper(texte: str, taille: int = TAILLE_MORCEAU) -> list[str]:
    """Découpe un texte en morceaux d'environ `taille` caractères."""
    texte = normaliser_texte(texte)
    if not texte:
        return []

    paragraphes = [p.strip() for p in re.split(r"\n\s*\n", texte) if p.strip()]
    unites: list[str] = []
    for paragraphe in paragraphes:
        if len(paragraphe) <= taille:
            unites.append(paragraphe)
            continue
        phrases = [p.strip() for p in re.split(r"(?<=[.!?])\s+", paragraphe) if p.strip()]
        for phrase in phrases:
            if len(phrase) <= taille:
                unites.append(phrase)
                continue
            mots = phrase.split()
            morceau = ""
            for mot in mots:
                candidat = f"{morceau} {mot}".strip()
                if len(candidat) > taille and morceau:
                    unites.append(morceau)
                    morceau = mot
                else:
                    morceau = candidat
            if morceau:
                unites.append(morceau)

    morceaux: list[str] = []
    courant = ""
    for unite in unites:
        candidat = f"{courant}\n\n{unite}".strip() if courant else unite
        if len(candidat) > taille and courant:
            morceaux.append(courant)
            courant = unite
        else:
            courant = candidat
    if courant:
        morceaux.append(courant)
    return morceaux


def extraire_txt(donnees: bytes) -> str:
    for encodage in ("utf-8-sig", "utf-8", "cp1252", "latin-1"):
        try:
            return normaliser_texte(donnees.decode(encodage))
        except UnicodeDecodeError:
            continue
    return normaliser_texte(donnees.decode("utf-8", errors="replace"))


def extraire_pdf(donnees: bytes) -> str:
    from pypdf import PdfReader

    try:
        lecteur = PdfReader(io.BytesIO(donnees))
        pages = []
        for page in lecteur.pages:
            pages.append(page.extract_text() or "")
        return normaliser_texte("\n\n".join(pages))
    except Exception as erreur:  # pypdf lève des types variés
        raise ValueError(
            "PDF illisible : le fichier est peut-être corrompu ou protégé par mot de passe."
        ) from erreur


def extraire_docx(donnees: bytes) -> str:
    from docx import Document

    try:
        document = Document(io.BytesIO(donnees))
    except Exception as erreur:
        raise ValueError(
            "DOCX illisible : le fichier est peut-être corrompu ou n'est pas un document Word."
        ) from erreur

    blocs: list[str] = []
    for paragraphe in document.paragraphs:
        if paragraphe.text.strip():
            blocs.append(paragraphe.text.strip())
    for tableau in document.tables:
        for ligne in tableau.rows:
            cellules = [cellule.text.strip() for cellule in ligne.cells if cellule.text.strip()]
            if cellules:
                blocs.append(" | ".join(cellules))
    return normaliser_texte("\n\n".join(blocs))


def extraire_document(nom_fichier: str, donnees: bytes) -> tuple[str, str]:
    """Rend (type, texte) pour un fichier PDF, DOCX ou TXT."""
    nom = (nom_fichier or "").strip()
    if not nom or "." not in nom:
        raise ValueError("Nom de fichier invalide.")
    extension = "." + nom.rsplit(".", 1)[1].lower()
    type_document = EXTENSIONS_DOCUMENTS.get(extension)
    if not type_document:
        raise ValueError(
            "Format non pris en charge. Formats acceptés : PDF, DOCX, TXT."
        )
    if not donnees:
        raise ValueError("Le fichier est vide.")

    if type_document == "pdf":
        texte = extraire_pdf(donnees)
    elif type_document == "docx":
        texte = extraire_docx(donnees)
    else:
        texte = extraire_txt(donnees)

    if len(texte.strip()) < 20:
        raise ValueError(
            "Le document ne contient pas de texte exploitable (20 caractères minimum)."
        )
    return type_document, texte


def extraire_html(html: str | bytes, url: str = "") -> tuple[str, str]:
    """Rend (titre, texte principal) d'une page HTML."""
    soupe = BeautifulSoup(html, "html.parser")
    for balise in soupe(["script", "style", "noscript", "svg", "template", "iframe"]):
        balise.decompose()

    titre = ""
    if soupe.title and soupe.title.get_text(strip=True):
        titre = soupe.title.get_text(" ", strip=True)
    if not titre:
        h1 = soupe.find("h1")
        if h1:
            titre = h1.get_text(" ", strip=True)
    if not titre:
        titre = soupe.find("meta", attrs={"property": "og:title"})
        titre = titre.get("content", "").strip() if titre else ""
    if not titre and url:
        titre = urlsplit(url).netloc.removeprefix("www.")

    zone = soupe.find("main") or soupe.find("article") or soupe.find("[role=main]") or soupe.body
    if zone is None:
        raise ValueError("La page ne contient pas de texte exploitable.")
    for balise in zone(["nav", "footer", "header", "aside", "form"]):
        balise.decompose()
    texte = zone.get_text("\n", strip=True)
    texte = normaliser_texte(texte)
    if len(texte) < 20:
        raise ValueError("La page ne contient pas de texte exploitable.")
    return titre[:120], texte


def questions_depuis_texte(
    texte: str,
    limite: int = 3,
    generiques: list[str] | None = None,
) -> list[str]:
    """Tire jusqu'à `limite` questions cliquables d'un texte (site ajouté ou document).

    Les phrases interrogatives du texte sont retenues en priorité ; les `generiques`
    complètent la liste (questions sur un site par défaut).
    """
    questions: list[str] = []
    vus: set[str] = set()
    for trouve in re.finditer(r"([^.!?\n]{8,140}\?)", texte):
        candidate = re.sub(r"^[\s\-–—•*\d.)]+", "", trouve.group(1)).strip()
        candidate = re.sub(r"\s+", " ", candidate)
        if len(candidate) < 10 or len(candidate) > 120:
            continue
        cle = candidate.casefold()
        if cle in vus:
            continue
        vus.add(cle)
        questions.append(candidate[0].upper() + candidate[1:])
        if len(questions) >= limite:
            break
    for generique in generiques or QUESTIONS_GENERIQUES:
        if len(questions) >= limite:
            break
        if generique.casefold() not in vus:
            questions.append(generique)
    return questions[:limite]


def verifier_url_publique(url: str) -> str:
    """Valide une URL http(s) publique et refuse les adresses internes."""
    url = (url or "").strip()
    if not url:
        raise ValueError("URL manquante.")
    if "://" not in url:
        url = "https://" + url
    morceaux = urlsplit(url)
    if morceaux.scheme not in ("http", "https"):
        raise ValueError("Seules les URL http ou https sont acceptées.")
    hote = (morceaux.hostname or "").strip().lower().rstrip(".")
    if not hote:
        raise ValueError("URL invalide : nom d'hôte manquant.")
    if hote in {"localhost", "0.0.0.0"} or hote.endswith(".local") or hote.endswith(".internal"):
        raise ValueError("Les adresses internes ou locales ne sont pas autorisées.")

    try:
        adresse = ipaddress.ip_address(hote)
    except ValueError:
        adresse = None
    if adresse is not None:
        if (
            adresse.is_private
            or adresse.is_loopback
            or adresse.is_link_local
            or adresse.is_reserved
            or adresse.is_multicast
            or adresse.is_unspecified
        ):
            raise ValueError("Les adresses internes ou réservées ne sont pas autorisées.")
    elif "." not in hote:
        raise ValueError("URL invalide : nom d'hôte public attendu.")

    return url

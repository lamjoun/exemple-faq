"""Tests de l'extraction PDF, DOCX, TXT et HTML."""

import io

import pytest
from docx import Document

from agent.corpus import QUESTIONS_GENERIQUES_DOCUMENT
from agent.extraction import (
    decouper,
    extraire_document,
    extraire_html,
    questions_depuis_texte,
    verifier_url_publique,
)


def pdf_avec_texte(texte: str) -> bytes:
    """Construit un PDF minimal valide contenant une ligne de texte."""
    flux = f"BT /F1 12 Tf 72 720 Td ({texte}) Tj ET".encode("latin-1")
    objets = [
        b"<< /Type /Catalog /Pages 2 0 R >>",
        b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] "
        b"/Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
        b"<< /Length " + str(len(flux)).encode() + b" >>\nstream\n" + flux + b"\nendstream",
    ]
    sortie = bytearray(b"%PDF-1.4\n")
    offsets = []
    for numero, contenu in enumerate(objets, start=1):
        offsets.append(len(sortie))
        sortie += f"{numero} 0 obj\n".encode() + contenu + b"\nendobj\n"
    debut_xref = len(sortie)
    sortie += f"xref\n0 {len(objets) + 1}\n".encode()
    sortie += b"0000000000 65535 f \n"
    for offset in offsets:
        sortie += f"{offset:010d} 00000 n \n".encode()
    sortie += (
        f"trailer\n<< /Size {len(objets) + 1} /Root 1 0 R >>\n"
        f"startxref\n{debut_xref}\n%%EOF\n"
    ).encode()
    return bytes(sortie)


def test_decouper_respecte_la_taille_et_conserve_le_texte():
    texte = "Premier paragraphe sur le logement.\n\n" + (
        "Le depot de garantie est limite a un mois de loyer pour un logement vide. " * 20
    )
    morceaux = decouper(texte, taille=300)
    assert len(morceaux) > 1
    assert all(len(m) <= 320 for m in morceaux)
    assert "Premier paragraphe" in morceaux[0]
    assert "depot de garantie" in " ".join(morceaux)


def test_decouper_texte_vide():
    assert decouper("") == []
    assert decouper("   \n\n  ") == []


def test_extraire_document_txt():
    type_doc, texte = extraire_document("notes.txt", "Bonjour le monde, ceci est un texte.".encode("utf-8"))
    assert type_doc == "txt"
    assert "Bonjour le monde" in texte


def test_extraire_document_docx():
    document = Document()
    document.add_paragraph("Le preavis de depart est de trois mois pour un logement vide.")
    tableau = document.add_table(rows=1, cols=2)
    tableau.cell(0, 0).text = "Depot de garantie"
    tableau.cell(0, 1).text = "Un mois"
    tampon = io.BytesIO()
    document.save(tampon)

    type_doc, texte = extraire_document("bail.docx", tampon.getvalue())
    assert type_doc == "docx"
    assert "preavis de depart" in texte
    assert "Depot de garantie | Un mois" in texte


def test_extraire_document_pdf():
    type_doc, texte = extraire_document(
        "reglement.pdf", pdf_avec_texte("Victoire trois points et nul un point")
    )
    assert type_doc == "pdf"
    assert "Victoire" in texte
    assert "trois points" in texte


def test_extraire_document_refuse_les_cas_invalides():
    with pytest.raises(ValueError, match="Format non pris en charge"):
        extraire_document("image.png", b"abc")
    with pytest.raises(ValueError, match="vide"):
        extraire_document("notes.txt", b"")
    with pytest.raises(ValueError, match="pas de texte exploitable"):
        extraire_document("vide.txt", b"   \n  ")
    with pytest.raises(ValueError, match="PDF illisible"):
        extraire_document("casse.pdf", b"pas un pdf")


def test_extraire_html_garde_le_contenu_principal_et_retire_le_bruit():
    html = """
    <html><head><title>FAQ Logement</title><script>alert('x')</script></head>
    <body>
      <nav>Menu accueil contact</nav>
      <main>
        <h1>Questions fréquentes</h1>
        <p>Le dépôt de garantie est d'un mois pour un logement vide.</p>
        <p>Quel est le préavis pour un logement meublé ?</p>
      </main>
      <footer>Mentions légales</footer>
    </body></html>
    """
    titre, texte = extraire_html(html, "https://exemple.fr/faq")
    assert titre == "FAQ Logement"
    assert "dépôt de garantie" in texte
    assert "Menu accueil" not in texte
    assert "Mentions légales" not in texte
    assert "alert" not in texte


def test_extraire_html_sans_texte_leve_une_erreur():
    with pytest.raises(ValueError, match="pas de texte"):
        extraire_html("<html><body><script>x</script></body></html>")


def test_questions_depuis_texte():
    texte = (
        "Bienvenue. Comment faire une demande de logement social ? "
        "Voici la procédure. Quel est le délai de réponse ? "
        "Quels justificatifs fournir ? Quel est le délai de réponse ?"
    )
    questions = questions_depuis_texte(texte, 3)
    assert questions == [
        "Comment faire une demande de logement social ?",
        "Quel est le délai de réponse ?",
        "Quels justificatifs fournir ?",
    ]


def test_questions_depuis_texte_repli_generique():
    questions = questions_depuis_texte("Aucune question dans ce texte.", 3)
    assert len(questions) == 3
    assert questions[0] == "Quels sont les points clés de ce site ?"


def test_questions_depuis_texte_generiques_personnalises():
    questions = questions_depuis_texte(
        "Aucune question dans ce document.", 3, QUESTIONS_GENERIQUES_DOCUMENT
    )
    assert questions == QUESTIONS_GENERIQUES_DOCUMENT


@pytest.mark.parametrize(
    "url",
    [
        "https://exemple.fr/faq",
        "http://exemple.fr/page",
        "exemple.fr/faq",
    ],
)
def test_verifier_url_publique_accepte(url):
    assert verifier_url_publique(url).startswith("http")


@pytest.mark.parametrize(
    "url",
    [
        "",
        "ftp://exemple.fr/fichier",
        "http://localhost:8080/secret",
        "http://127.0.0.1/admin",
        "http://10.0.0.5/",
        "http://192.168.1.20/",
        "http://172.16.0.1/",
        "http://169.254.169.254/latest/meta-data",
        "http://intranet/",
        "http://machine.local/",
        "http://[::1]/",
    ],
)
def test_verifier_url_publique_refuse_les_adresses_internes(url):
    with pytest.raises(ValueError):
        verifier_url_publique(url)

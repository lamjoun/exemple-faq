"""Tests du moteur BM25, des sites ajoutés et des documents."""

import io

import pytest
from docx import Document

from agent.moteur import Moteur, tokeniser

HTML_LOGEMENT = """
<html><head><title>FAQ déménagement</title></head>
<body><main>
  <h1>Aide au déménagement</h1>
  <p>L'aide au déménagement est versée aux salariés qui changent de résidence pour un nouvel emploi.</p>
  <p>Quel est le montant de l'aide au déménagement ?</p>
  <p>Quels justificatifs faut-il fournir pour l'aide au déménagement ?</p>
  <p>Comment demander l'aide au déménagement ?</p>
</main></body></html>
"""


def test_index_contient_les_cinq_sites_initiaux():
    m = Moteur()
    sites = m.lister_sites()
    assert len(sites) == 5
    assert {s["id"] for s in sites} == {
        "foot-liga", "sante-ameli", "impots", "logement", "travail",
    }
    assert all(s["ajoute"] is False for s in sites)
    assert all(len(s["questions"]) == 3 for s in sites)
    assert all("textes" not in s for s in sites)


@pytest.mark.parametrize(
    "question, source_attendue",
    [
        ("Combien de points rapporte une victoire ?", "foot-liga"),
        ("Comment fonctionne la carte Vitale ?", "sante-ameli"),
        ("Quand déclarer ses revenus en ligne ?", "impots"),
        ("Quel est le montant du dépôt de garantie ?", "logement"),
        ("Quel est le préavis en cas de démission ?", "travail"),
    ],
)
def test_bm25_trouve_le_bon_site(question, source_attendue):
    m = Moteur()
    resultats = m.chercher(question, type_source="site")
    assert resultats
    assert resultats[0]["source_id"] == source_attendue
    assert resultats[0]["score"] > 0


def test_filtrer_par_source_et_par_type():
    m = Moteur()
    resultats = m.chercher("dépôt de garantie", type_source="site", source="Logement")
    assert resultats
    assert all("Logement" in r["source"] for r in resultats)
    assert m.chercher("dépôt de garantie", type_source="document") == []
    assert m.chercher("   ", type_source="site") == []


def test_ajouter_site_par_url_et_le_retrouver(tmp_path, monkeypatch):
    m = Moteur(tmp_path)
    monkeypatch.setattr(m, "_telecharger_page", lambda url: HTML_LOGEMENT)

    site = m.ajouter_site("https://exemple.fr/aide-demenagement")

    assert site["ajoute"] is True
    assert site["nom"] == "FAQ déménagement"
    assert site["url"] == "https://exemple.fr/aide-demenagement"
    assert site["questions"][0] == "Quel est le montant de l'aide au déménagement ?"
    assert len(m.lister_sites()) == 6

    resultats = m.chercher("aide au déménagement salarié", type_source="site")
    assert resultats[0]["source_id"] == site["id"]

    # Persistance : un nouveau moteur relit le site ajouté.
    m2 = Moteur(tmp_path)
    assert any(s["id"] == site["id"] for s in m2.lister_sites())
    assert m2.chercher("aide au déménagement", source_id=site["id"])


def test_ajouter_site_refuse_doublon_et_url_interne(tmp_path, monkeypatch):
    m = Moteur(tmp_path)
    appels = []
    monkeypatch.setattr(m, "_telecharger_page", lambda url: appels.append(url) or HTML_LOGEMENT)

    with pytest.raises(ValueError, match="adresses internes"):
        m.ajouter_site("http://127.0.0.1:8080/ping")
    assert appels == []

    m.ajouter_site("https://exemple.fr/demenagement")
    with pytest.raises(ValueError, match="déjà indexé"):
        m.ajouter_site("https://exemple.fr/demenagement/")


def test_supprimer_un_site_ajoute_mais_pas_un_site_de_depart(tmp_path, monkeypatch):
    m = Moteur(tmp_path)
    monkeypatch.setattr(m, "_telecharger_page", lambda url: HTML_LOGEMENT)
    site = m.ajouter_site("https://exemple.fr/demenagement")

    with pytest.raises(ValueError, match="sites de départ"):
        m.supprimer_site("logement")
    with pytest.raises(KeyError):
        m.supprimer_site("inconnu")

    m.supprimer_site(site["id"])
    assert len(m.lister_sites()) == 5
    assert m.chercher("aide au déménagement", source_id=site["id"]) == []
    m2 = Moteur(tmp_path)
    assert len(m2.lister_sites()) == 5


def test_ajouter_document_texte_et_le_supprimer(tmp_path):
    m = Moteur(tmp_path)
    contenu = (
        "Règlement intérieur de l'association sportive.\n\n"
        "Les créneaux de la salle de musculation sont ouverts de 7 heures à 22 heures. "
        "L'accès à la piscine est réservé aux licenciés à jour de leur cotisation annuelle."
    ).encode("utf-8")
    document = m.ajouter_document("reglement.txt", contenu)

    assert document["type"] == "txt"
    assert document["nom"] == "reglement.txt"
    assert document["morceaux"] >= 1
    assert "textes" not in document

    resultats = m.chercher("piscine licenciés cotisation", type_source="document")
    assert resultats
    assert resultats[0]["source_id"] == document["id"]
    assert resultats[0]["source"] == "reglement.txt"

    # Les sites ne sont pas renvoyés par la recherche documentaire.
    assert all(r["type"] == "document" for r in m.chercher("piscine", type_source="document"))
    # Persistance
    m2 = Moteur(tmp_path)
    assert [d["id"] for d in m2.lister_documents()] == [document["id"]]

    m.supprimer_document(document["id"])
    assert m.lister_documents() == []
    assert m.chercher("piscine", type_source="document") == []
    with pytest.raises(KeyError):
        m.supprimer_document("doc-inconnu")


def test_ajouter_document_docx(tmp_path):
    document_word = Document()
    document_word.add_paragraph("La cotisation annuelle de l'association est de 45 euros.")
    tampon = io.BytesIO()
    document_word.save(tampon)

    m = Moteur(tmp_path)
    document = m.ajouter_document("cotisation.docx", tampon.getvalue())
    assert document["type"] == "docx"
    resultats = m.chercher("cotisation annuelle", type_source="document")
    assert resultats and resultats[0]["source_id"] == document["id"]


def test_ajouter_document_refuse_taille_format_et_vide(tmp_path):
    m = Moteur(tmp_path)
    with pytest.raises(ValueError, match="trop volumineux"):
        m.ajouter_document("gros.txt", b"a" * (10_000_001))
    with pytest.raises(ValueError, match="Format non pris en charge"):
        m.ajouter_document("photo.png", b"abc")
    with pytest.raises(ValueError, match="pas de texte exploitable"):
        m.ajouter_document("vide.txt", b"   ")


def test_tokeniser_retire_accents_et_mots_vides():
    assert tokeniser("Quel est le DÉPÔT de garantie ?") == ["depot", "garantie"]
    assert tokeniser("") == []

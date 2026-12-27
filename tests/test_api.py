"""Tests de l'API HTTP du serveur (sites, documents, routes AG-UI)."""

import pytest
from fastapi.testclient import TestClient

from agent import serveur
from agent.moteur import Moteur

HTML_SITE = """
<html><head><title>FAQ Piscine</title></head><body><main>
<p>La piscine municipale est ouverte du lundi au dimanche de 7 heures à 21 heures.</p>
<p>Quels sont les horaires d'ouverture de la piscine ?</p>
<p>Quel est le tarif d'entrée pour les enfants ?</p>
<p>Comment réserver un créneau de natation ?</p>
</main></body></html>
"""


@pytest.fixture()
def client(tmp_path, monkeypatch):
    m = Moteur(tmp_path)
    monkeypatch.setattr(serveur, "moteur", m)
    with TestClient(serveur.application) as c:
        yield c, m


def test_ping_et_sites_initiaux(client):
    c, _ = client
    assert c.get("/ping").json() == {"status": "Healthy"}
    reponse = c.get("/sites")
    assert reponse.status_code == 200
    sites = reponse.json()["sites"]
    assert len(sites) == 5
    assert c.get("/sources").json()["documents"] == []


def test_ajout_site_puis_suppression(client, monkeypatch):
    c, m = client
    monkeypatch.setattr(m, "_telecharger_page", lambda url: HTML_SITE)

    reponse = c.post("/sites", json={"url": "https://piscine.exemple.fr/faq"})
    assert reponse.status_code == 201
    site = reponse.json()
    assert site["nom"] == "FAQ Piscine"
    assert site["ajoute"] is True
    assert "horaires d'ouverture de la piscine ?" in site["questions"][0]

    assert len(c.get("/sites").json()["sites"]) == 6

    suppression = c.delete(f"/sites/{site['id']}")
    assert suppression.status_code == 200
    assert suppression.json() == {"ok": True}
    assert len(c.get("/sites").json()["sites"]) == 5

    assert c.delete("/sites/inconnu").status_code == 404
    assert c.delete("/sites/foot-liga").status_code == 400


def test_ajout_site_url_invalide_renvoie_une_erreur_lisible(client):
    c, _ = client
    reponse = c.post("/sites", json={"url": "http://127.0.0.1:8080/ping"})
    assert reponse.status_code == 400
    assert "internes" in reponse.json()["detail"]


def test_upload_document_texte_et_suppression(client):
    c, m = client
    contenu = "Le règlement interieur précise que la salle de sport ferme à 22 heures.".encode("utf-8")
    reponse = c.post(
        "/documents",
        files={"fichier": ("reglement.txt", contenu, "text/plain")},
    )
    assert reponse.status_code == 201
    document = reponse.json()
    assert document["nom"] == "reglement.txt"
    assert document["type"] == "txt"
    assert len(document["questions"]) == 3
    assert all("document" in question for question in document["questions"])

    documents = c.get("/documents").json()["documents"]
    assert [d["id"] for d in documents] == [document["id"]]
    assert c.get("/sources").json()["documents"][0]["questions"] == document["questions"]

    # Le document est interrogeable par la recherche du moteur.
    resultats = m.chercher("salle de sport", type_source="document")
    assert resultats and resultats[0]["source"] == "reglement.txt"

    assert c.delete(f"/documents/{document['id']}").status_code == 200
    assert c.get("/documents").json()["documents"] == []
    assert c.delete("/documents/inconnu").status_code == 404


def test_upload_document_refuse_format_et_taille(client):
    c, _ = client
    mauvais = c.post(
        "/documents",
        files={"fichier": ("photo.png", b"abc", "image/png")},
    )
    assert mauvais.status_code == 400
    assert "Format non pris en charge" in mauvais.json()["detail"]

    vide = c.post("/documents", files={"fichier": ("vide.txt", b"   ", "text/plain")})
    assert vide.status_code == 400


def test_route_ag_ui_enregistree(client):
    c, _ = client
    chemins = {getattr(route, "path", "") for route in serveur.application.routes}
    assert "/invocations/api" in chemins

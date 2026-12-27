"""Serveur de l'exemple FAQ.

- AG-UI sur `/invocations/api` (utilisé par la route Next `creerRoute`).
- API des sources sur `/sites` et `/documents` (sites ajoutés, upload de
  documents, suppression), consommée par la page Next.
- `/ping` pour la vérification de santé.
"""

from __future__ import annotations

import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from ag_ui_adk import ADKAgent, add_adk_fastapi_endpoint
from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from agent.agent import APPLICATION, construire_agent
from agent.moteur import TAILLE_MAX_DOCUMENT, moteur

import uvicorn

application = FastAPI(title="exemple-faq")

application.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://localhost:3001",
        "http://127.0.0.1:3001",
    ],
    allow_methods=["*"],
    allow_headers=["*"],
)


class DemandeSite(BaseModel):
    url: str
    nom: str | None = None


@application.get("/ping")
def ping():
    return {"status": "Healthy"}


@application.get("/sources")
def sources():
    return {
        "sites": moteur.lister_sites(),
        "documents": moteur.lister_documents(),
    }


@application.get("/sites")
def lister_sites():
    return {"sites": moteur.lister_sites()}


@application.post("/sites", status_code=201)
def ajouter_site(demande: DemandeSite):
    try:
        site = moteur.ajouter_site(demande.url, demande.nom)
    except ValueError as erreur:
        raise HTTPException(status_code=400, detail=str(erreur)) from erreur
    return site


@application.delete("/sites/{site_id}")
def supprimer_site(site_id: str):
    try:
        moteur.supprimer_site(site_id)
    except KeyError as erreur:
        raise HTTPException(status_code=404, detail="Site introuvable.") from erreur
    except ValueError as erreur:
        raise HTTPException(status_code=400, detail=str(erreur)) from erreur
    return {"ok": True}


@application.get("/documents")
def lister_documents():
    return {"documents": moteur.lister_documents()}


@application.post("/documents", status_code=201)
async def ajouter_document(fichier: UploadFile = File(...)):
    if not fichier.filename:
        raise HTTPException(status_code=400, detail="Nom de fichier manquant.")
    donnees = await fichier.read(TAILLE_MAX_DOCUMENT + 1)
    await fichier.close()
    try:
        document = moteur.ajouter_document(fichier.filename, donnees)
    except ValueError as erreur:
        raise HTTPException(status_code=400, detail=str(erreur)) from erreur
    return document


@application.delete("/documents/{document_id}")
def supprimer_document(document_id: str):
    try:
        moteur.supprimer_document(document_id)
    except KeyError as erreur:
        raise HTTPException(status_code=404, detail="Document introuvable.") from erreur
    return {"ok": True}


add_adk_fastapi_endpoint(
    application,
    ADKAgent(
        adk_agent=construire_agent(),
        app_name=APPLICATION,
        user_id="utilisateur",
    ),
    path="/invocations/api",
)

if __name__ == "__main__":
    uvicorn.run(
        application,
        host=os.environ.get("AGENT_HOTE", "127.0.0.1"),
        port=int(os.environ.get("AGENT_PORT", "8080")),
    )

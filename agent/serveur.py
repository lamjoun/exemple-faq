"""Serveur de l'agent FAQ : AG-UI sur /invocations."""

import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from ag_ui_adk import ADKAgent, add_adk_fastapi_endpoint
from fastapi import FastAPI

from agent.agent import APPLICATION, construire_agent

import uvicorn

application = FastAPI(title="exemple-faq")

add_adk_fastapi_endpoint(
    application,
    ADKAgent(
        adk_agent=construire_agent(),
        app_name=APPLICATION,
        user_id="utilisateur",
    ),
    path="/invocations",
)

@application.get("/ping")
def ping():
    return {"status": "Healthy"}

if __name__ == "__main__":
    uvicorn.run(
        application,
        host=os.environ.get("AGENT_HOTE", "127.0.0.1"),
        port=int(os.environ.get("AGENT_PORT", "8080")),
    )

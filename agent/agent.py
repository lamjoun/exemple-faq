"""Agent minimal qui répond à des questions sur un règlement sportif.

Utilise Google ADK + LiteLLM + DeepSeek. Pas de base de données, pas d'outil
SQL : l'agent répond directement à partir de ses instructions.
"""

from google.adk.agents import Agent
from google.adk.models.lite_llm import LiteLlm

REGLEMENT = """
Règlement du championnat d'Espagne de football (extrait) :

1. Le classement se fait par points : victoire = 3 points, nul = 1 point,
   défaite = 0 point.
2. En cas d'égalité de points, on départage par différence de buts, puis
   par buts marqués, puis par confrontations directes.
3. La saison régulière compte 38 journées.
4. Les 4 premiers sont qualifiés pour la Ligue des champions.
5. Les 5e et 6e sont qualifiés pour la Ligue Europa.
6. Les 3 derniers sont relégués en deuxième division.
7. Le vainqueur de la Coupe du Roi est qualifié pour la Ligue Europa.
8. Le fair-play financier impose un plafond salarial par club.
"""

APPLICATION = "exemple-faq"

def construire_agent(modele: str | None = None):
    return Agent(
        name="faq_agent",
        model=LiteLlm(model=modele or "deepseek/deepseek-flash"),
        instruction=(
            "Tu es un assistant qui répond à des questions sur le règlement "
            "du championnat d'Espagne de football. Voici le règlement :\n\n"
            + REGLEMENT
            + "\n\nRéponds en français, de façon concise et précise. "
            "Si la réponse n'est pas dans le règlement, dis-le."
        ),
    )

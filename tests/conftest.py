"""Configuration pytest : racine du dépôt dans sys.path, clé factice pour l'import."""

import os
import sys
from pathlib import Path

RACINE = Path(__file__).resolve().parents[1]
if str(RACINE) not in sys.path:
    sys.path.insert(0, str(RACINE))

os.environ.setdefault("DEEPSEEK_API_KEY", "cle-de-test-non-utilisee")

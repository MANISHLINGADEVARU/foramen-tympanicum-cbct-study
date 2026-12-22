#!/usr/bin/env python3
"""Top-level entry point to run the Foramen Tympanicum Autonomous Research Agent without pip install."""

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SRC = ROOT / "src"
if str(SRC) not in sys.path:
    sys.path.insert(0, str(SRC))

from ft_agent.cli import main  # noqa: E402

if __name__ == "__main__":
    sys.exit(main())

#!/usr/bin/env bash
# One-time setup on macOS or Linux. Run from the project folder: bash setup.sh
set -e
python3 -m venv .venv
. .venv/bin/activate
python -m pip install --upgrade pip
pip install -r requirements.txt
(cd frontend && npm install && npm run build)
echo
echo "Setup finished. Start the app with: bash run.sh"

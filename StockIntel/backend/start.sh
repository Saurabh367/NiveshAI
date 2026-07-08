#!/bin/bash
# ══════════════════════════════════════════════════
#  NiveshAI — One-Click Start Script
#  Starts both the Intelligence Engine + API Server
# ══════════════════════════════════════════════════
set -e

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$DIR"

echo ""
echo "╔══════════════════════════════════════════════╗"
echo "║   NiveshAI Backend Startup                  ║"
echo "╚══════════════════════════════════════════════╝"
echo ""

# Check Python
if ! command -v python3 &>/dev/null; then
  echo "❌ Python3 not found. Install from https://python.org"
  exit 1
fi

# Setup and activate virtual environment
if [ ! -d "venv" ]; then
  echo "📦 Creating virtual environment 'venv'..."
  python3 -m venv venv
fi

echo "🔌 Activating virtual environment..."
source venv/bin/activate

# Install dependencies if needed
echo "📦 Checking and installing dependencies..."
pip install -q -r requirements.txt

echo ""
echo "🚀 Starting NiveshAI Intelligence Engine..."
echo "   → Fetches live NSE/BSE data every 5 minutes"
echo "   → Fetches IPOs, News, MF NAVs automatically"
echo "   → Sends email alerts when conditions are met"
echo "   → API available at http://localhost:5001"
echo ""
echo "   Press Ctrl+C to stop."
echo ""

# Start API server in background
python server.py &
SERVER_PID=$!
echo "✅ API Server started (PID $SERVER_PID) — http://localhost:5001"

sleep 2

# Start engine in foreground
python engine.py

# Cleanup on exit
kill $SERVER_PID 2>/dev/null || true
echo "NiveshAI stopped."

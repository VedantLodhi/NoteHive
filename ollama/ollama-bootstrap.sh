#!/bin/sh

# Set defaults if not provided in environment
PRIMARY=${OLLAMA_PRIMARY_MODEL:-gemma3:4b}
EMBEDDING=${OLLAMA_EMBEDDING_MODEL:-nomic-embed-text}

echo "[BOOTSTRAP] Starting Ollama server in background..."
ollama serve &
PID=$!

echo "[BOOTSTRAP] Waiting for Ollama server to respond..."
until curl -s http://127.0.0.1:11434/api/tags > /dev/null; do
  sleep 2
done
echo "[BOOTSTRAP] Ollama server is responsive!"

# Function to check if model is installed
model_installed() {
  curl -s http://127.0.0.1:11434/api/tags | grep -q "$1"
}

# Pull Primary Generation Model
if model_installed "$PRIMARY"; then
  echo "[BOOTSTRAP] Model '$PRIMARY' already installed."
else
  echo "[BOOTSTRAP] Pulling primary model: $PRIMARY..."
  ollama pull "$PRIMARY"
fi

# Pull Embedding Model
if model_installed "$EMBEDDING"; then
  echo "[BOOTSTRAP] Model '$EMBEDDING' already installed."
else
  echo "[BOOTSTRAP] Pulling embedding model: $EMBEDDING..."
  ollama pull "$EMBEDDING"
fi

echo "[BOOTSTRAP] NoteHive AI Models are ready!"

# Wait on Ollama background process to persist container execution
wait $PID

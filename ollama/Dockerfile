# Use official Ollama base image
FROM ollama/ollama:latest

# Set working directory
WORKDIR /usr/share/ollama

# Copy bootstrap script
COPY ollama-bootstrap.sh ./ollama-bootstrap.sh

# Ensure script is executable
RUN chmod +x ./ollama-bootstrap.sh

# Expose Ollama port
EXPOSE 11434

# Use the bootstrap script as entrypoint
ENTRYPOINT ["./ollama-bootstrap.sh"]

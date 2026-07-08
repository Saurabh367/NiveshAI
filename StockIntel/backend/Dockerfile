FROM python:3.10-slim

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

# Run both the engine and the API server
CMD ["sh", "-c", "python engine.py & gunicorn server:app --bind 0.0.0.0:${PORT:-8080}"]

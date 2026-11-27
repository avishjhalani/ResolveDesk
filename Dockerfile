# Stage 1: Build React + Vite frontend
FROM node:20-alpine AS frontend-builder
WORKDIR /app/frontend-ui
COPY frontend-ui/package*.json ./
RUN npm ci
COPY frontend-ui/ ./
RUN npm run build

# Stage 2: FastAPI + LangGraph runtime
FROM python:3.11-slim
WORKDIR /app

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt

COPY app/ ./app/
COPY data/ ./data/
COPY test/ ./test/
COPY --from=frontend-builder /app/frontend-ui/dist ./frontend-ui/dist

EXPOSE 8000
CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]

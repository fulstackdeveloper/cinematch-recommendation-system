FROM node:22-slim AS ui
WORKDIR /ui
COPY package*.json ./
RUN npm ci
COPY web web
COPY site site
RUN npm run build

FROM python:3.11-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY --from=ui /ui/site site
COPY build.py api.py engine.py dashboard.py storage.py accounts.py ./
COPY catalog.json.gz .
RUN gzip -dc catalog.json.gz > site/catalog.json && useradd -m cine
USER cine
EXPOSE 8000
HEALTHCHECK CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/health',timeout=5)"
CMD ["uvicorn","api:app","--host","0.0.0.0","--port","8000"]


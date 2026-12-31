FROM python:3.11-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY site site
COPY build.py api.py engine.py dashboard.py ./
RUN python build.py && useradd -m cine
USER cine
EXPOSE 8000
CMD ["uvicorn","api:app","--host","0.0.0.0","--port","8000"]


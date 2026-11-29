FROM python:3.12-slim
WORKDIR /app/backend
RUN pip install --no-cache-dir uv==0.13.9
COPY backend/pyproject.toml backend/uv.lock ./
RUN uv sync --frozen --no-dev
COPY --chown=10001:10001 backend/src src
COPY --chown=10001:10001 datasets /app/datasets
COPY --chown=10001:10001 benchmarks /app/benchmarks
RUN useradd --system --uid 10001 forge && mkdir -p /data && chown forge /data
ENV PYTHONPATH=/app/backend/src PATH="/app/backend/.venv/bin:$PATH" PYTHONUNBUFFERED=1
USER forge
EXPOSE 8000
CMD ["uvicorn","forgemind.api.main:app","--host","0.0.0.0","--port","8000"]

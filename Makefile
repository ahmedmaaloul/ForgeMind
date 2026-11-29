.PHONY: up down setup api web test lint bench data
up:
	docker compose up
down:
	docker compose down
setup:
	cd backend && uv sync --frozen
	cd frontend && npm ci
api:
	cd backend && PYTHONPATH=src uv run uvicorn forgemind.api.main:app --reload
web:
	cd frontend && npm run dev
test:
	cd backend && uv run pytest --cov=forgemind --cov-report=term-missing
lint:
	cd backend && uv run ruff check . && uv run ruff format --check .
	cd frontend && npm run typecheck
bench:
	cd backend && PYTHONPATH=src uv run python -m forgemind.evaluation.cli
data:
	python3 datasets/generate.py

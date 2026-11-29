from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from dataclasses import dataclass

from forgemind.application.config import Settings
from forgemind.engines.base import AgentEngine
from forgemind.engines.openai.engine import SDKEngine
from forgemind.infrastructure.store import Store
from forgemind.tools.catalog import Catalog


@dataclass
class Runtime:
    store: Store
    catalog: Catalog
    engine: AgentEngine


@asynccontextmanager
async def runtime(cfg: Settings) -> AsyncIterator[Runtime]:
    store, catalog = Store(cfg.database_url), Catalog()
    engine = SDKEngine(cfg, store, catalog)
    try:
        await engine.setup()
        yield Runtime(store, catalog, engine)
    finally:
        if engine.client:
            await engine.client.close()
        store.engine.dispose()

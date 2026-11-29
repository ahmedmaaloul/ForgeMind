from collections.abc import Callable
from copy import deepcopy

from agents import AgentOutputSchema


class EvidenceOutputSchema(AgentOutputSchema):
    """Constrain live citations to the records available at each SDK model turn."""

    def __init__(self, output_type: type, available_ids: Callable[[], list[str]]):
        super().__init__(output_type)
        self.available_ids = available_ids

    def json_schema(self) -> dict:
        schema = deepcopy(super().json_schema())
        ids = self.available_ids()
        if ids:
            for model in (schema, *schema.get("$defs", {}).values()):
                citations = model.get("properties", {}).get("evidence_ids")
                if citations:
                    citations["items"]["enum"] = ids
        return schema

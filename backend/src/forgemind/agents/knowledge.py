from forgemind.domain.models import KnowledgeFinding

OUTPUT = KnowledgeFinding
INSTRUCTIONS = "Search the local manual and compare equipment limits and failure signatures. Mention manual document IDs in the observation text. In evidence_ids, copy only the exact top-level id of the tool response, including any query suffix. Nested document IDs identify manual sections and belong only in the text. A documented signature is a hypothesis."

from typing import Protocol

from forgemind.domain.models import ApprovalDecision, InvestigationState


class AgentEngine(Protocol):
    async def investigate(self, state: InvestigationState) -> None: ...
    async def resume(self, state: InvestigationState, decision: ApprovalDecision) -> None: ...

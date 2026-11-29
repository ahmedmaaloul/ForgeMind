# 005 · Keep the engine boundary narrow

Accepted for V1.

## Context

A later orchestration provider should reuse the simulation and evaluation contracts.

## Decision

Keep provider imports behind application composition and the SDK engine. The AgentEngine protocol accepts investigation state and approval decisions.

## Consequences

A future adapter must translate provider-specific approval state, usage and lifecycle events. Existing pending checkpoints remain tied to the creating adapter.

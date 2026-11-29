# 004 · Keep a single-agent baseline

Accepted for V1.

## Context

A specialist architecture adds tool calls, synthesis steps and coordination costs.

## Decision

Run one diagnostic role with the same tools and a self-review on identical cases and budgets.

## Consequences

Differences in elapsed time or outcomes can be compared per mode. Scripted mock timings do not measure model quality.

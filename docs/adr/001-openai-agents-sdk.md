# 001 · Use the OpenAI Agents SDK

Accepted for V1.

## Context

ForgeMind needs Responses-backed tool dispatch, typed outputs, traces and resumable human review.

## Decision

Use the native runner, approval interruption, RunState serialization and agents-as-tools. Lock the verified SDK version.

## Consequences

SDK-specific checkpoints require compatible application and SDK versions across deployments.

# 003 · Require typed agent communication

Accepted for V1.

## Context

Natural-language-only outputs cannot enforce evidence links or stable evaluation fields.

## Decision

Use role-specific Pydantic outputs and validate each citation against the current investigation.

## Consequences

A structurally valid report can still misinterpret measurements. The critic and evaluation predicates address a subset of semantic errors.

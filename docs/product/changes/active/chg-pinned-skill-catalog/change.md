---
id: CHG-PINNED-SKILL-CATALOG
type: product-change
title: Distribute a reproducible agent skill baseline
status: draft
base-revision: '444fcaf8664db6bb1637f8579b4da8948d751be7'
operations:
  add:
    - FR-SKILL-BASELINE
  modify: []
  remove: []
---

## Problem

Selected methods currently depend on personal installations or incomplete references, and adopters lack an explicit retirement route when the baseline changes its skill selection.

## Intended Product Outcome

The selected SDLC artifact distributes complete reviewed methods with immutable provenance. Commands remain wrappers composing skills under their existing stage and authority contracts. Repository preparation connects Lighthouse's layout, selected profiles and canonical ProductShape and ArcShape sources. An ownership-aware foundation update retires unchanged obsolete managed methods and installs the selected catalog transactionally.

## Rationale

The catalog review identifies useful replacements and complementary methods while preserving product and lifecycle ownership. Reproducible resources and a bounded migration make the adoption inspectable and repeatable.

## Affected Product Areas

SDLC method distribution, repository preparation, foundation updates and adopter evidence.

## Open Questions

None. Product approval and acceptance remain human decisions; this draft does not record either.

## Product Acceptance

The definition requires complete method resources, versions, licenses and hashes; it distinguishes commands from skills; it scopes repository preparation to the adopted Lighthouse context. Upgrades remove only obsolete resources proven unchanged by recorded ownership, stop ambiguous changes and restore prior files and ownership state after failure.

## Out of Scope

Provider-managed content, personal/global installations, lifecycle gates, worker execution authority, publishing and deployment permissions.

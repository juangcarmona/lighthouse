---
id: FR-SKILL-BASELINE
type: functional-requirement
title: Distribute and update a reproducible agent skill baseline
status: draft
derived-from: [UC-RUN-SDLC, UC-UPDATE-FOUNDATION, BR-SDLC-PACKAGE-BOUNDARY, BR-OWNED-AUTHORITY, BR-FAIL-CLOSED]
verification:
  - scenario: A selected package exposes the complete reviewed methods with immutable source revision, versions, licenses and resource hashes without requiring personal installations or mutable downloads.
  - scenario: An adopter distinguishes command wrappers from their composed skills and uses repository preparation guidance connected to Lighthouse layout, selected profiles and canonical product and architecture authorities.
  - scenario: A preview changes no files; apply installs the selected catalog and retires only unchanged obsolete local resources whose ownership is recorded.
  - scenario: An unowned, customized or unsafe affected resource blocks apply before mutation; a failed write or post-update verification restores prior bytes, modes and ownership state.
uses-terms: [TERM-SDLC-PACKAGE, TERM-MANAGED-PROJECTION, TERM-UPGRADE-PLAN]
---

## Requirement

The SDLC artifact MUST distribute its selected agent methods with their complete conditional references, licenses, immutable source revision, versions and resource hashes. Commands MUST remain wrappers that may compose several skills under their existing lifecycle contracts. Repository preparation guidance MUST connect Lighthouse layout, selected profiles and canonical product and architecture authorities without creating competing definitions.

When changing its selected skill baseline, the update route MUST preview the affected files and install the complete selected catalog. It MUST retire only obsolete local resources whose ownership and unchanged contents are established by recorded hashes. Unowned, customized or unsafe affected resources MUST block replacement before mutation. Failed writes or post-update verification MUST restore prior bytes, modes and ownership state. Personal installations and provider-owned content remain outside this retirement scope.

## Rationale

Complete, pinned resources and a bounded migration make method selection inspectable and repeatable without turning skills into lifecycle authority or overwriting adopter-owned guidance.

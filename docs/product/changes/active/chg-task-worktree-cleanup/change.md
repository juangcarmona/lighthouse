---
id: CHG-TASK-WORKTREE-CLEANUP
type: product-change
title: Safely complete task worktrees
status: draft
base-revision: 'bb5d211ce82a6c01b31b6e4b7d14a40a406072d8'
operations:
  add: [BR-TASK-WORKTREE-PRESERVATION, FR-TASK-WORKTREE-COMPLETION, SB-TASK-WORKTREE-INTEGRATED, SB-TASK-WORKTREE-UNCERTAIN]
  modify: []
  remove: []
---

## Problem

Task worktrees and their disposable resources can remain after integration and consume host storage and inodes. The current definition does not specify when task worktrees may be removed or how uncertain ownership and activity are preserved.

## Intended Product Outcome

A supported delivery route can complete an integrated task by removing its proven-owned disposable worktree and resources after verifying integration and safety. Missing or uncertain evidence preserves the work and reports an actionable reason.

## Rationale

Prompt cleanup recovers capacity without risking local changes, active work or resources owned by others.

## Affected Product Areas

Change implementation, integration evidence, host resource ownership and adopter delivery.

## Open Questions

No additional owner decision is identified. The proposed rule adds an impact on `BC-FOUNDATION` that still needs review. The host retains its observations and operating authority; this change does not transfer runtime ownership to Lighthouse.

## Product Acceptance

The definition distinguishes a confirmed integrated task from an uncertain one, including squash integration, and preserves work whenever ownership, integration, activity or dependencies cannot be established.

## Out of Scope

Periodic inventory, specification-provider policy, automated deletion of historical unowned worktrees, release and deployment.

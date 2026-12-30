---
id: SB-TASK-WORKTREE-UNCERTAIN
type: structured-behaviour
title: Uncertain task work is preserved
status: draft
illustrates: [UC-IMPLEMENT-CHANGE, BR-TASK-WORKTREE-PRESERVATION]
given:
  - A task worktree has local or unpublished work, active dependencies, a mismatched integrated head or incomplete ownership or host evidence.
when: Completion is requested for the task.
then:
  - The worktree and any resources whose safety cannot be established are preserved.
  - The result identifies the missing or conflicting evidence and an actionable next step.
uses-terms: [TERM-GUARDRAIL, TERM-WORKFLOW-STATE]
---

## Intent

Prevent uncertain cleanup from destroying work or disrupting another session.

## Boundaries

A registered worktree name, age or merged pull request alone does not establish disposal authority.

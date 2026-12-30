# Safe task worktree cleanup

Issue: #830. This delivery plan is temporary and must be removed from the branch before merging.

## Problem

Task worktrees can remain after a pull request is merged and consume space and inodes. The existing execution cleanup journal covers owned worker resources; it does not establish ownership of an arbitrary developer worktree.

## Intended behaviour

A Lighthouse-owned completion route can identify and clean only the task worktree and disposable resources whose ownership and safety it establishes. A merged squash pull request counts only when the remote repository, target branch and exact pull request head match the worktree and integration evidence. Unknown evidence, changed or unpublished work, another session, an active process, a lock, a mount or a service dependency preserves the worktree and produces an actionable reason. Existing worktrees require the owner's explicit permission in this delivery.

The main checkout, persistent volumes, databases, shared caches and foreign or unidentified resources are outside the cleanup boundary. Check space and inodes and respect host admission. A periodic report-only inventory is tracked separately in #831.

## Design questions to resolve during implementation

- Identify the trusted creator and durable ownership record for a worktree, including session and process identity. Historical directories without such a record remain unknown.
- Identify the host-controlled completion entry point and the authoritative GitHub response for the merged pull request, including repository numeric identity, base and head. Check current values immediately before any removal.
- Determine how to observe child processes, nested mounts and service or container dependencies without treating missing visibility as absence. Avoid race conditions by revalidating identity and state at removal.
- Reuse the execution cleanup journal for resources that it already owns. Never infer container or temporary-file ownership from a name alone.
- Separate a safe report from an authorized effect. An unavailable observation blocks removal, not the rest of the user's work.

## Delivery checklist

- [ ] Trace existing lifecycle, resource ownership and adopter entry points.
- [ ] Establish and implement the smallest safe ownership and cleanup contract.
- [ ] Verify squash and non-squash integration, ownership, local changes, process and dependency failures with negative controls.
- [ ] Verify task-owned resource cleanup and space/inode reporting without touching existing user worktrees.
- [ ] Document supported environments, failure reasons, adoption and recovery.
- [ ] Run applicable repository and clean-consumer checks; review exact candidate and remove this temporary plan before the PR is ready.

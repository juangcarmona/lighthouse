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

## Host evidence and concurrency

The worker container cannot establish host-wide process or service absence. On the current development host, the unprivileged process inventory returns an unknown result because it cannot inspect every process. A privileged observer would need a narrowly scoped, operator-owned interface and a way to prove that it observes the relevant host and namespaces. It must not expose arbitrary host commands to the worker.

A successful inventory is a snapshot. The host must also coordinate task-session admission and cleanup so another supported session cannot begin using the worktree between inspection and removal. The design must account for references from services and containers as well as running processes and mounts. If that coordination or the completeness of an observation cannot be established, the worktree stays in place. Historical worktrees without a trustworthy ownership record remain outside automatic cleanup.

The current observation functions detect some blocking conditions, but they do not prove host-wide absence and are not an authorization to remove anything. Resolve the host boundary and demonstrate both actual cleanup and refusal paths before connecting a destructive command.

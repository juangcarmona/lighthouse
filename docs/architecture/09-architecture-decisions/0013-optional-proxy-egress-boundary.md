---
name: optional-proxy-egress-boundary
description: Restrict optional Docker workload egress without changing lifecycle or provider selection.
status: Proposed
date: 2026-12-11
deciders: [juangcarmona]
tags: [sdlc, execution, network]
---

# ADR-0013: Optional proxy egress boundary

## Context

The baseline Docker executor has unrestricted outbound access and provider authentication inside the agent. The owner requested implementation of the remaining backlog for personal short-project trials, deferring comparative and expanded operational evidence. The host boundary in [ADR-0007](0007-host-execution-boundary.md) keeps infrastructure and credentials under operator control.

## Proposed decision

Offer an explicit operator-selected hardened profile using run-owned isolated internal Docker bridges and an exact-host HTTP/HTTPS proxy. Keep provider authentication inside the agent and absent from the proxy and independent checks. Validate public IPv4 DNS answers and pin the destination address before connecting. A repository can require this profile; unavailable controls stop execution without falling back. This record remains Proposed; implementation availability does not establish architectural acceptance or broad host qualification.

## Consequences and alternatives

The optional adapter reuses the existing package, ownership journals and phase cleanup. It requires Docker's isolated gateway mode, proxy-aware clients and an explicit destination inventory. It restricts destinations rather than isolating provider credentials from the agent. Baseline execution remains available. A vendor-specific firewall or credential gateway would add deployment and authentication changes outside this increment; merely inspecting a normal bridge would not enforce an egress boundary.

## References

- [Execution profiles and configuration](../../../src/packages/sdlc/execution-environments.md#optional-hardened-executor)
- [Release scope](../../process/20261211-backlog-release/README.md)

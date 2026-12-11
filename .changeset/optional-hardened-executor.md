---
"@juangcarmona/lighthouse-sdlc": minor
---

# Optional hardened executor

Add an opt-in Docker executor with isolated internal workload networks and an exact-host HTTP/HTTPS proxy. Reject private and metadata destinations, pin checked DNS answers, qualify allowed and denied routes before execution, and retain image, policy and execution identities. Independent checks use their own network and receive no provider authentication. Repositories can require the profile without silently falling back to baseline execution.

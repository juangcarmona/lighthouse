---
"@juangcarmona/lighthouse-sdlc": patch
---

# Bound execution container swap

Disable swap for managed execution containers by setting their combined memory and swap limit equal to the existing memory limit. This prevents agent execution and deterministic checks from adding host swap pressure beyond their RAM allocation.

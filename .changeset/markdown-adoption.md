---
"@juangcarmona/lighthouse": minor
"@juangcarmona/lighthouse-sdlc": patch
---

<!-- markdownlint-disable MD041 -->

Require working Markdown verification during Lighthouse adoption. Preview and install the pinned markdownlint policy, preserve existing rules and scripts, and provide `lighthouse reconcile --scope markdown` for existing consumers. Run the adopted command during foundation verification and add a dedicated PR workflow. Report missing policy, broken commands and publisher incompatibility with concrete repairs.

Stop SDLC Markdown publication when the admitted repository has no lint command instead of silently skipping the check. Document the narrowly excluded ProductShape 0.26.1 generated README and keep team-authored product and architecture documents under lint.

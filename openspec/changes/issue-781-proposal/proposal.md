# Proposal

<!-- pdac-scope: cited -->
<!-- pdac:cite id="FR-EVIDENCE-COVERAGE" digest="sha256:5f9316ea22f9f45d24a9bf14d2c8bbd8ff23bb5ff0058b48f18ab89aa118e505" -->
<!-- pdac:cite id="BR-HUMAN-AUTHORITY" digest="sha256:404ea1496978d61bee268ee8dbd95709620c12725b2f65e8cd44bb450878e403" -->

## Why

Issue #781 continues #780 and closes a demonstrated gap in #642: the current pipeline authenticates image bytes and final-tree attachment, but accepts agent-declared capture time and coverage. The existing product definition already requires capture-time identity and independently declared completeness; no Product Change or authority replacement is needed.

## What Changes

- Admit bounded required route/view, state, viewport and appearance identities from the existing repository configuration boundary, independently of submitted images.
- Extend the existing host producer and publisher with credential-free isolated browser captures of admitted-before and final-candidate snapshots. Reuse the existing receipt, PNG storage and protected immutable evidence branch.
- Recheck rendering inputs at publication and refuse stale, incomplete or failed captures. Preserve historical receipts with their original, narrower claims.

## Capabilities

### New Capabilities

- `product-visual-evidence`: required coverage and capture-time freshness.

## Impact

SDLC source, admission/context, packaged guidance and focused/gallery tests change. The existing Chromium and Node runtime supply the bounded capture driver without another dependency or evidence store. Publication, installation, native worker qualification, visual judgement, user acceptance, merge and deployment remain separate.

# Catalog distribution and migration

<!-- pdac-scope: cited -->

## Decisions

Vendor the complete MIT resources from the reviewed immutable skills revision. The catalog binds every upstream file to its SHA256 and every skill to its version. Package verification and projection reject corruption. Keep Lighthouse lifecycle skills as compositions and preserve provider ownership.

Project methods into .agents/skills and the source inventory into .lighthouse/skills.json. Add Lighthouse-authored audience and repository preparation compositions. Existing commands discover these methods without new command aliases per skill.

Use the existing upgrade ownership state to classify each new or retired resource. Retire only recorded unchanged files. Block customizations, ambiguous ownership, symlinks and unsafe paths before writing. Snapshot all affected bytes and modes, verify writes, restore prior resources and state after failure, and retain deterministic idempotence. Global/personal installations and existing project-owned instructions require separate reconciliation.

## Distribution boundaries

Packaged consumers and generated standalone starters receive the same complete catalog. Existing worker harness pins need an operator-selected immutable revision and image through their existing route; a source PR does not deploy that runtime. No workflow activation or provider inference is part of this delivery.

## Alternatives

Live skills.sh installs would introduce network availability and mutable resolution during delivery. Entrypoint-only copies omit conditional references and licenses. Replacing lifecycle skills by similarly named methods would lose gates and host boundaries. The selected complete package preserves reproducibility and contracts.

## Product grounding

This delivery uses the existing lifecycle, tool, packaging and safe-upgrade requirements. The proposed explicit catalog requirement remains in the validated draft Product Change CHG-PINNED-SKILL-CATALOG; implementation does not approve or apply the definition.

<!-- pdac:cite id="FR-SDLC-LIFECYCLE" digest="sha256:7f6d303a8a5c52294a1c3011807993ce121b2e274c57b88efd6a8ee9474160b8" -->
<!-- pdac:cite id="FR-FOUNDATION-UPGRADE" digest="sha256:a0bb73ab253c0bc2bac7aa20292b1fce8cabaf8fcfa09beaad49218eae912972" -->
<!-- pdac:cite id="FR-HARNESS-CONTRACT" digest="sha256:e8cdac0d4373bf108b58b66591176e2988d6e6882f6a9074824eb778895ce127" -->
<!-- pdac:cite id="FR-PACKAGE-DELIVERY" digest="sha256:96c8c287766e5b391617ce33020e0b3c5b13fd11e4ed9bd5b34f45ed8fe454a3" -->

# Pinned skill catalog

<!-- pdac-scope: cited -->

## ADDED Requirements

### Requirement: Complete reproducible methods

The package SHALL distribute all reviewed catalog resources with source revision, individual versions, licenses and SHA256 hashes. Commands SHALL remain wrappers over the existing lifecycle contracts.

#### Scenario: Initialize an adopter

- **WHEN** an adopter initializes the baseline
- **THEN** the complete catalog and Lighthouse selection and preparation guidance are projected locally
- **AND** no global skill installation or mutable network download is required

<!-- pdac:cite id="FR-SDLC-LIFECYCLE" digest="sha256:7f6d303a8a5c52294a1c3011807993ce121b2e274c57b88efd6a8ee9474160b8" -->
<!-- pdac:cite id="FR-FOUNDATION-UPGRADE" digest="sha256:a0bb73ab253c0bc2bac7aa20292b1fce8cabaf8fcfa09beaad49218eae912972" -->
<!-- pdac:cite id="FR-HARNESS-CONTRACT" digest="sha256:e8cdac0d4373bf108b58b66591176e2988d6e6882f6a9074824eb778895ce127" -->
<!-- pdac:cite id="FR-PACKAGE-DELIVERY" digest="sha256:96c8c287766e5b391617ce33020e0b3c5b13fd11e4ed9bd5b34f45ed8fe454a3" -->

### Requirement: Ownership-aware replacement

A catalog upgrade SHALL preview its changes without mutation, remove only recorded unchanged obsolete resources, block unowned, customized or unsafe affected paths, and restore prior files and ownership state after apply failure.

#### Scenario: Migrate a managed legacy installation

- **WHEN** an adopter applies the reviewed catalog upgrade
- **THEN** retired managed entrypoints are absent and complete new methods are installed
- **AND** a repeated preview has no remaining catalog changes

#### Scenario: Preserve uncertain ownership

- **WHEN** an affected old or new resource is customized, unowned or reached through a symbolic link
- **THEN** apply stops before changing the installation

#### Scenario: Recover from interrupted writes

- **WHEN** an apply write or post-write verification fails
- **THEN** prior bytes, modes and ownership state are restored

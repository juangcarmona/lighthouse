# Product visual evidence

<!-- pdac-scope: cited -->
<!-- pdac:cite id="FR-EVIDENCE-COVERAGE" digest="sha256:5f9316ea22f9f45d24a9bf14d2c8bbd8ff23bb5ff0058b48f18ab89aa118e505" -->
<!-- pdac:cite id="BR-HUMAN-AUTHORITY" digest="sha256:404ea1496978d61bee268ee8dbd95709620c12725b2f65e8cd44bb450878e403" -->

## ADDED Requirements

### Requirement: Capture-time identity and complete declared coverage

Newly admitted visual implementation evidence SHALL cover every independently declared route/view, state, viewport and appearance using the existing host producer and publisher. The host SHALL capture the actual running product from source snapshots and SHALL verify all rendering-input identities against the final assessed candidate before publication. Agent-authored completion claims or final-tree attachment alone SHALL NOT establish freshness or browser execution.

#### Scenario: Current complete browser captures

- **WHEN** the trusted browser executes every admitted source-before and candidate state with matching identities and unchanged inputs
- **THEN** the existing publisher retains the captures and their provenance on the protected evidence branch without granting visual acceptance

#### Scenario: Stale or incomplete capture

- **WHEN** a rendering input changes after capture, a required identity is absent or mismatched, the browser fails, or required publication is unavailable
- **THEN** current complete evidence is refused with its responsible maintainer action and historical evidence remains intact

#### Scenario: Inert host metadata

- **WHEN** only exact enumerated host-owned OpenSpec scaffold metadata changes and no rendering input changes
- **THEN** the rendering-input identity remains current without excluding other planning content

#### Scenario: Historical receipt

- **WHEN** an earlier admitted request is inspected or reconciled
- **THEN** its existing identity, content and immutable-history checks remain valid with its original agent-declared provenance and no new capture-time claim

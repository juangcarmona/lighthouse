# @juangcarmona/lighthouse

## 0.16.0

### Minor Changes

- da7ef5b: <!-- markdownlint-disable MD041 -->

  Require working Markdown verification during Lighthouse adoption. Preview and install the pinned markdownlint policy, preserve existing rules and scripts, and provide `lighthouse reconcile --scope markdown` for existing consumers. Run the adopted command during foundation verification and add a dedicated PR workflow. Report missing policy, broken commands and publisher incompatibility with concrete repairs.

  Stop SDLC Markdown publication when the admitted repository has no lint command instead of silently skipping the check. Document the narrowly excluded ProductShape 0.26.1 generated README and keep team-authored product and architecture documents under lint.

### Patch Changes

- 16470c4: <!-- markdownlint-disable MD041 -->

  Fail Markdown adoption and verification when an existing CLI2 configuration has no affirmative discovery globs. Preserve the adopter's rules and exclusions and require a reviewed glob before the pinned command can be accepted. Generated .NET projects include the JSONC and YAML parser dependencies needed by their copied Markdown verifier.

- Updated dependencies [da7ef5b]
- Updated dependencies [f463b43]
  - @juangcarmona/lighthouse-sdlc@0.34.1

## 0.15.2

### Patch Changes

- Require the patched .NET SDK 10.0.116 baseline and pin Microsoft.Bcl.Cryptography 10.0.16 in the example and packaged starter, resolving GHSA-jhxf-6qff-p2jg without suppressing NuGet audit.

- Updated dependencies [1b7cdf7]
  - @juangcarmona/lighthouse-sdlc@0.34.0

## 0.15.1

### Patch Changes

- eae70fd: # Reject agent harness signatures

  The managed commit hook and `lighthouse.yml` workflow now reject agent harness signatures in commit messages and pull request descriptions. Run `lighthouse upgrade` to receive the updated guard and workflow.

- Updated dependencies [7279aea]
- Updated dependencies [52c2c11]
  - @juangcarmona/lighthouse-sdlc@0.33.0

## 0.15.0

### Minor Changes

- Ship the complete reviewed juangcarmona skill catalog with immutable provenance. Preserve commands as lifecycle wrappers and compose repository preparation with Lighthouse's product, architecture and profile boundaries. Add a dry-run-first, ownership-aware upgrade that retires obsolete managed resources, blocks customized or unowned replacements and restores prior files when apply fails.

### Patch Changes

- Updated dependencies [911894c]
- Updated dependencies
  - @juangcarmona/lighthouse-sdlc@0.32.0

## 0.14.1

### Patch Changes

- Updated dependencies [5939a97]
  - @juangcarmona/lighthouse-sdlc@0.31.0

## 0.14.0

### Minor Changes

- 044479a: # Optional standalone CSS semantic-token checking

  Add separately opt-in standalone CSS semantic-token verification with adopted authority checks, explicit coverage and exact reviewed product exceptions. Preserve existing visual-profile compliance and gallery appearance.

### Patch Changes

- Updated dependencies [044479a]
  - @juangcarmona/lighthouse-ui@0.2.2
  - @juangcarmona/lighthouse-sdlc@0.30.3

## 0.13.28

### Patch Changes

- Updated dependencies [c8ec873]
- Updated dependencies [4b1fb05]
- Updated dependencies [7a6b102]
- Updated dependencies [868640f]
- Updated dependencies [264a848]
- Updated dependencies [7b42e99]
- Updated dependencies [82fc243]
  - @juangcarmona/lighthouse-sdlc@0.30.2

## 0.13.27

### Patch Changes

- Updated dependencies [6541616]
  - @juangcarmona/lighthouse-sdlc@0.30.1

## 0.13.26

### Patch Changes

- Updated dependencies [09c1309]
  - @juangcarmona/lighthouse-sdlc@0.30.0

## 0.13.25

### Patch Changes

- Updated dependencies [cf1d742]
- Updated dependencies [aa28f90]
- Updated dependencies [8407a9e]
- Updated dependencies [ba1e109]
- Updated dependencies [8aeb4c4]
  - @juangcarmona/lighthouse-sdlc@0.29.0

## 0.13.24

### Patch Changes

- Updated dependencies [de559d0]
  - @juangcarmona/lighthouse-sdlc@0.28.1

## 0.13.23

### Patch Changes

- 3f08e6a: # Provenance-aware measurements

  Define and derive a bounded set of delivery and attention measurements from retained observations with explicit formulas, source coverage and unavailable outcomes.

- c5e0c4c: # Read-only GitHub observation report

  Collect a bounded repository/window snapshot with read-only GitHub permissions and render a reproducible static report with explicit coverage, source links and operator findings.

- Updated dependencies [3f08e6a]
- Updated dependencies [c5e0c4c]
  - @juangcarmona/lighthouse-sdlc@0.28.0

## 0.13.22

### Patch Changes

- 18048c9: # Source-bound delivery acceptance

  Add an explicitly adopted owner delivery-decision producer and independent source verifier, with exact candidate bindings and append-only correction history.

- Updated dependencies [18048c9]
  - @juangcarmona/lighthouse-sdlc@0.27.0

## 0.13.21

### Patch Changes

- Updated dependencies [bf877d7]
  - @juangcarmona/lighthouse-sdlc@0.26.0

## 0.13.20

### Patch Changes

- Updated dependencies [05e620d]
- Updated dependencies [a570c38]
  - @juangcarmona/lighthouse-sdlc@0.25.3

## 0.13.19

### Patch Changes

- Updated dependencies [25c5818]
  - @juangcarmona/lighthouse-sdlc@0.25.2

## 0.13.18

### Patch Changes

- Updated dependencies [96eaab8]
  - @juangcarmona/lighthouse-sdlc@0.25.1

## 0.13.17

### Patch Changes

- e6d22ee: # Engineering practice evidence

  Add the shared engineering practice catalog, exact source observations, deterministic cumulative L0–L3 evaluation, read-only GitHub test evidence collection and compatible historical summaries. Report incomplete evidence and missing CI/merge enforcement explicitly. Keep mutation complementary and nonblocking.

- Updated dependencies [e6d22ee]
  - @juangcarmona/lighthouse-sdlc@0.25.0

## 0.13.16

### Patch Changes

- Updated dependencies [93c2c8e]
  - @juangcarmona/lighthouse-sdlc@0.24.5

## 0.13.15

### Patch Changes

- Updated dependencies [b4e9c11]
  - @juangcarmona/lighthouse-sdlc@0.24.4

## 0.13.14

### Patch Changes

- Updated dependencies [0e7d69e]
  - @juangcarmona/lighthouse-sdlc@0.24.3

## 0.13.13

### Patch Changes

- Updated dependencies [6769fb9]
  - @juangcarmona/lighthouse-sdlc@0.24.2

## 0.13.12

### Patch Changes

- Updated dependencies [58b8c6a]
  - @juangcarmona/lighthouse-sdlc@0.24.1

## 0.13.11

### Patch Changes

- 4901b4e: # Preserve earlier ownership inventories

  Allow existing adopters with selected profiles and the earlier base ownership inventory to upgrade to managed housekeeping. Preserve profile files and continue rejecting unknown ownership paths.

## 0.13.10

### Patch Changes

- e4323cc: # Daily repository housekeeping

  Deliver the shared daily maintenance inspection through reviewed init, reconcile and SDLC upgrades without activating execution. Preserve custom files, retain complete-scan evidence separately from recovery effects, and classify authenticated terminal PR publications without repeating candidate CI. Package publication and native adopter activation remain separate release steps.

- Updated dependencies [e4323cc]
- Updated dependencies [c8637b4]
  - @juangcarmona/lighthouse-sdlc@0.24.0

## 0.13.9

### Patch Changes

- Updated dependencies [f34b8c9]
  - @juangcarmona/lighthouse-sdlc@0.23.9

## 0.13.8

### Patch Changes

- Updated dependencies [da842ab]
  - @juangcarmona/lighthouse-sdlc@0.23.8

## 0.13.7

### Patch Changes

- Updated dependencies [1213fc7]
  - @juangcarmona/lighthouse-sdlc@0.23.7

## 0.13.6

### Patch Changes

- Updated dependencies [c14d00a]
  - @juangcarmona/lighthouse-sdlc@0.23.6

## 0.13.5

### Patch Changes

- Updated dependencies [a2ab1c9]
  - @juangcarmona/lighthouse-sdlc@0.23.5

## 0.13.4

### Patch Changes

- Updated dependencies [57afde5]
  - @juangcarmona/lighthouse-sdlc@0.23.4

## 0.13.3

### Patch Changes

- Updated dependencies [bd94698]
  - @juangcarmona/lighthouse-sdlc@0.23.3

## 0.13.2

### Patch Changes

- Updated dependencies [f281900]
  - @juangcarmona/lighthouse-sdlc@0.23.2

## 0.13.1

### Patch Changes

- Updated dependencies [6adeb66]
  - @juangcarmona/lighthouse-sdlc@0.23.1

## 0.13.0

### Minor Changes

- 1e13729: # PDaC v1alpha2 adoption and verification

  Require explicit, provider-validated PDaC v1alpha2 for Lighthouse adoption and verification. Report missing, legacy, conflicting and unsupported product configuration with reviewed migration guidance. Include lifecycle and structured-behaviour definitions in worker context, trace scenarios to actual test results, and preserve historical outcomes when evidence citations become stale.

### Patch Changes

- Updated dependencies [6d4d3e1]
- Updated dependencies [c0e8e7f]
- Updated dependencies [1e13729]
- Updated dependencies [e9a5ecb]
  - @juangcarmona/lighthouse-sdlc@0.23.0

## 0.12.73

### Patch Changes

- 17606cd: # Upgrade the ProductShape authority

  Upgrade the bundled ProductShape CLI to 0.26.0 so authority initialization and adoption use the same version as the repository and Product Explorer publication.

## 0.12.72

### Patch Changes

- Updated dependencies [5ff8c4c]
- Updated dependencies [efc4ad6]
  - @juangcarmona/lighthouse-sdlc@0.22.11

## 0.12.71

### Patch Changes

- Updated dependencies [ee63e07]
  - @juangcarmona/lighthouse-sdlc@0.22.10

## 0.12.70

### Patch Changes

- Updated dependencies [c7ddbf4]
  - @juangcarmona/lighthouse-sdlc@0.22.9

## 0.12.69

### Patch Changes

- Updated dependencies [9cea6eb]
- Updated dependencies [b17396d]
  - @juangcarmona/lighthouse-sdlc@0.22.8

## 0.12.68

### Patch Changes

- Updated dependencies [08d2f99]
  - @juangcarmona/lighthouse-sdlc@0.22.7

## 0.12.67

### Patch Changes

- 3c6b34b: # Patch Aspire hosting dependencies

  Update the .NET reference and packaged creator template to Aspire 13.6.5 for GHSA-f7vh-h5g3-7jrh. Refresh the provider-generated lockfile and the minimum MessagePack version required by the patched AppHost, preserving locked restore and vulnerability checks.

- Updated dependencies [cd79890]
- Updated dependencies [a6e8217]
- Updated dependencies [a6e8217]
  - @juangcarmona/lighthouse-sdlc@0.22.6

## 0.12.66

### Patch Changes

- Updated dependencies [d601fd7]
  - @juangcarmona/lighthouse-sdlc@0.22.5

## 0.12.65

### Patch Changes

- Updated dependencies [105ce46]
  - @juangcarmona/lighthouse-sdlc@0.22.4

## 0.12.64

### Patch Changes

- Updated dependencies [60689fd]
  - @juangcarmona/lighthouse-sdlc@0.22.3

## 0.12.63

### Patch Changes

- Updated dependencies [8b55dd1]
  - @juangcarmona/lighthouse-sdlc@0.22.2

## 0.12.62

### Patch Changes

- Updated dependencies [a65e97b]
  - @juangcarmona/lighthouse-sdlc@0.22.1

## 0.12.61

### Patch Changes

- 63d8d00: # Typed issue controls

  Add an opt-in authenticated issue-control SDK and source router entry for stage-only refinement/proposal, ordinary user comments and explicit continuation. Retain durable intent/result correlation, native grant propagation and reconciliation without automatic resend after uncertainty.

- Updated dependencies [ee3f2e5]
- Updated dependencies [36ab015]
- Updated dependencies [63d8d00]
  - @juangcarmona/lighthouse-sdlc@0.22.0

## 0.12.60

### Patch Changes

- bd89570: # Preserve admitted recovery provenance

  Authenticate retained recovery origins independently of current admission permission. Recheck current authority before a new claim while preserving the identity of an already admitted or completed worker after reservations and later source changes.

- Updated dependencies [bd89570]
  - @juangcarmona/lighthouse-sdlc@0.21.11

## 0.12.59

### Patch Changes

- e94e82d: # Recover rejected continuation admission

  Refresh automatic continuations against the current default workflow revision and record rejected admission. Recover a final review once after a documentation-only branch advance when native skipped jobs and unchanged authority are confirmed.

- Updated dependencies [e94e82d]
  - @juangcarmona/lighthouse-sdlc@0.21.10

## 0.12.58

### Patch Changes

- e615651: # Cancellable host engine admission

  Make host engine admission cancellable and let operators bound its wait on shared hosts without changing the default or the unattended correction budget.

- Updated dependencies [e615651]
  - @juangcarmona/lighthouse-sdlc@0.21.9

## 0.12.57

### Patch Changes

- 7815b7c: # Supply host OpenSpec discovery to read-only planning

  Run provider discovery against the committed adopter baseline and supply its result before the read-only planning worker starts. Validate the returned plan against that same baseline while preserving review, correction limits and existing authority.

- 615d705: # Materialize direct implementation plan metadata through OpenSpec

  Scaffold provider-owned metadata before the implementation agent starts and reconstruct the final file before independent checks. Preserve existing metadata and completed implementation tasks without changing the unattended correction budget.

- Updated dependencies [7815b7c]
- Updated dependencies [615d705]
  - @juangcarmona/lighthouse-sdlc@0.21.8

## 0.12.56

### Patch Changes

- 282ba21: # Respect adopter publication branch policy

  Validate native publication branches against the adopter manifest before remote writes. Generate conventional implementation and proposal branches while preserving declared legacy policies and existing PR identities across feedback, product apply and recovery.

- 0d996fc: # Correct planning review specification mode

  Identify whether a validated engineering plan carries specification deltas or explicitly skips them before independent planning review. Keep provider-owned metadata and the existing correction budget unchanged.

- Updated dependencies [282ba21]
- Updated dependencies [0d996fc]
  - @juangcarmona/lighthouse-sdlc@0.21.7

## 0.12.55

### Patch Changes

- ce55ac9: # Readable native estimate contract

  Supply the canonical estimate schema and stage status to native triage/refinement, resolve their packaged guidance links, and serialize bounded execution context for readable contract inspection. Invalid estimates remain rejected by the existing validators.

- Updated dependencies [ce55ac9]
  - @juangcarmona/lighthouse-sdlc@0.21.6

## 0.12.54

### Patch Changes

- Updated dependencies [ac11044]
  - @juangcarmona/lighthouse-sdlc@0.21.5

## 0.12.53

### Patch Changes

- Updated dependencies [d934d6d]
  - @juangcarmona/lighthouse-sdlc@0.21.4

## 0.12.52

### Patch Changes

- Updated dependencies [58de6c7]
  - @juangcarmona/lighthouse-sdlc@0.21.3

## 0.12.51

### Patch Changes

- Updated dependencies [d54e138]
  - @juangcarmona/lighthouse-sdlc@0.21.2

## 0.12.50

### Patch Changes

- Updated dependencies [433ec3a]
- Updated dependencies [2472dc7]
  - @juangcarmona/lighthouse-sdlc@0.21.1

## 0.12.49

### Patch Changes

- Updated dependencies [f76fcbd]
- Updated dependencies [24cb9f4]
- Updated dependencies [f2b0752]
  - @juangcarmona/lighthouse-sdlc@0.21.0

## 0.12.48

### Patch Changes

- Updated dependencies [aa8380e]
  - @juangcarmona/lighthouse-sdlc@0.20.15

## 0.12.47

### Patch Changes

- fde5ecb: # Declare Apache-2.0 reuse terms

  Include the Apache-2.0 license and Lighthouse notice in each package, declare the license in package metadata and preserve scoped notices in generated .NET starters. Third-party material keeps its existing terms.

- Updated dependencies [fde5ecb]
  - @juangcarmona/lighthouse-sdlc@0.20.14
  - @juangcarmona/lighthouse-ui@0.2.1

## 0.12.46

### Patch Changes

- 9d67e2b: # Checked base synchronization

  Synchronize an explicitly enabled review correction with its admitted base before independent verification, and bind publication to that checked tree and both parents. Preserve immutable model inputs and retain sanitized hosting failure reasons.

- Updated dependencies [9d67e2b]
  - @juangcarmona/lighthouse-sdlc@0.20.13

## 0.12.45

### Patch Changes

- Updated dependencies [ff9869d]
- Updated dependencies [c676ecb]
  - @juangcarmona/lighthouse-sdlc@0.20.12

## 0.12.44

### Patch Changes

- 74aeb3f: # Authenticate current PR command evidence

  Authenticate command receipts against the complete current pull request identity, including product-backed corrections and accepted post-merge review.

- 1893a38: # Verify delivery against the current merge tree

  When a delivery branch is behind its admitted base, verify GitHub's current merge commit through a separately retained App push and resume integration only while the exact head approval and both parents remain current.

- Updated dependencies [74aeb3f]
- Updated dependencies [1893a38]
  - @juangcarmona/lighthouse-sdlc@0.20.11

## 0.12.43

### Patch Changes

- ece9c23: # Confirm live implementation base references

  Confirm implementation publication and CI authority against the live target branch ref when GitHub retains an older PR base snapshot.

- Updated dependencies [ece9c23]
  - @juangcarmona/lighthouse-sdlc@0.20.10

## 0.12.42

### Patch Changes

- Updated dependencies [d88a473]
- Updated dependencies [1d0a8e1]
  - @juangcarmona/lighthouse-sdlc@0.20.9

## 0.12.41

### Patch Changes

- c014bef: # Validate GitHub label descriptions

  Validate GitHub label descriptions before adoption writes and shorten the default integration label description to fit the provider limit. Recheck older authorized plans against current validation while preserving existing labels and partial-effect evidence.

- Updated dependencies [9851570]
- Updated dependencies [a98affa]
- Updated dependencies [c014bef]
- Updated dependencies [fe0bdce]
- Updated dependencies [4d10ee7]
- Updated dependencies [dd66b3c]
  - @juangcarmona/lighthouse-sdlc@0.20.8

## 0.12.40

### Patch Changes

- 3778ebc: # Honor JSON authority initialization previews

  Return one JSON plan containing both provider identities and actual preflight results for authority initialization previews. Preserve text output, provider commands and no-write previews; reject JSON apply and retain failures for missing or unsuccessful providers.

- 7b30832: # Activate installed hooks in fresh Git repositories

  Activate the installed baseline hooks after legacy or semantic initialization when the target is the Git worktree root and core.hooksPath is unset. Preserve explicitly empty, custom and inherited settings, non-Git initialization, parent repository configuration and write-free previews.

- 16e98d3: # Honor JSON output for legacy initialization previews

  Emit one machine-readable plan for name-based initialization with `--dry-run --format json`, preserving conflicts and local context without writes. Reject JSON apply requests; use text mode to apply initialization.

- 8333457: # Retain empty repository boundaries in Git

  Include empty-root markers in initialization previews and both apply paths so verification also succeeds after a clone. Preserve existing content and externally linked directories.

- Updated dependencies [c7fa9d9]
- Updated dependencies [68a2525]
- Updated dependencies [be3d644]
- Updated dependencies [1b22272]
- Updated dependencies [17406da]
- Updated dependencies [8d10ec9]
- Updated dependencies [b6ff983]
- Updated dependencies [de3703b]
- Updated dependencies [3e2ba16]
- Updated dependencies [09134aa]
- Updated dependencies [46d422e]
- Updated dependencies [f84c541]
- Updated dependencies [faf2ef1]
- Updated dependencies [93e4828]
- Updated dependencies [6950ab1]
- Updated dependencies [1af1ad3]
- Updated dependencies [8795485]
- Updated dependencies [4518325]
- Updated dependencies [a833930]
- Updated dependencies [7917a05]
- Updated dependencies [187bac2]
- Updated dependencies [ccfc638]
- Updated dependencies [adbacff]
- Updated dependencies [be322c1]
- Updated dependencies [93d4b4a]
- Updated dependencies [c1b58b4]
- Updated dependencies [fe56d59]
  - @juangcarmona/lighthouse-sdlc@0.20.7

## 0.12.39

### Patch Changes

- Updated dependencies [60ccff2]
- Updated dependencies [a771b75]
- Updated dependencies [5e6820b]
- Updated dependencies [bb12ae0]
- Updated dependencies [34a01f7]
- Updated dependencies [b9c7412]
  - @juangcarmona/lighthouse-sdlc@0.20.6

## 0.12.38

### Patch Changes

- Updated dependencies [674f14e]
- Updated dependencies [46380c9]
  - @juangcarmona/lighthouse-sdlc@0.20.5

## 0.12.37

### Patch Changes

- Updated dependencies [8959ae5]
  - @juangcarmona/lighthouse-sdlc@0.20.4

## 0.12.36

### Patch Changes

- Updated dependencies [236b765]
  - @juangcarmona/lighthouse-sdlc@0.20.3

## 0.12.35

### Patch Changes

- Updated dependencies [4193310]
  - @juangcarmona/lighthouse-sdlc@0.20.2

## 0.12.34

### Patch Changes

- Updated dependencies [4f31e2b]
  - @juangcarmona/lighthouse-sdlc@0.20.1

## 0.12.33

### Patch Changes

- Updated dependencies [b25bea4]
- Updated dependencies [b25bea4]
- Updated dependencies [028c36b]
  - @juangcarmona/lighthouse-sdlc@0.20.0

## 0.12.32

### Patch Changes

- Updated dependencies
  - @juangcarmona/lighthouse-sdlc@0.19.1

## 0.12.31

### Patch Changes

- Updated dependencies [0202b1e]
  - @juangcarmona/lighthouse-sdlc@0.19.0

## 0.12.30

### Patch Changes

- Updated dependencies [0ecdb11]
  - @juangcarmona/lighthouse-sdlc@0.18.23

## 0.12.29

### Patch Changes

- Updated dependencies [b02222a]
  - @juangcarmona/lighthouse-sdlc@0.18.22

## 0.12.28

### Patch Changes

- Updated dependencies [74623c0]
  - @juangcarmona/lighthouse-sdlc@0.18.21

## 0.12.27

### Patch Changes

- Updated dependencies [be63ca5]
  - @juangcarmona/lighthouse-sdlc@0.18.20

## 0.12.26

### Patch Changes

- Updated dependencies [60a165e]
  - @juangcarmona/lighthouse-sdlc@0.18.19

## 0.12.25

### Patch Changes

- Updated dependencies [017c710]
  - @juangcarmona/lighthouse-sdlc@0.18.18

## 0.12.24

### Patch Changes

- Updated dependencies [1865111]
  - @juangcarmona/lighthouse-sdlc@0.18.17

## 0.12.23

### Patch Changes

- Updated dependencies [210c17c]
  - @juangcarmona/lighthouse-sdlc@0.18.16

## 0.12.22

### Patch Changes

- Updated dependencies [63df90c]
  - @juangcarmona/lighthouse-sdlc@0.18.15

## 0.12.21

### Patch Changes

- Updated dependencies [5316471]
  - @juangcarmona/lighthouse-sdlc@0.18.14

## 0.12.20

### Patch Changes

- Updated dependencies [a102db2]
  - @juangcarmona/lighthouse-sdlc@0.18.13

## 0.12.19

### Patch Changes

- Updated dependencies [ade3c9a]
  - @juangcarmona/lighthouse-sdlc@0.18.12

## 0.12.18

### Patch Changes

- Updated dependencies [79a28e4]
  - @juangcarmona/lighthouse-sdlc@0.18.11

## 0.12.17

### Patch Changes

- Updated dependencies [c316705]
  - @juangcarmona/lighthouse-sdlc@0.18.10

## 0.12.16

### Patch Changes

- Updated dependencies [cb3abc7]
  - @juangcarmona/lighthouse-sdlc@0.18.9

## 0.12.15

### Patch Changes

- Updated dependencies [c9a8130]
  - @juangcarmona/lighthouse-sdlc@0.18.8

## 0.12.14

### Patch Changes

- Updated dependencies [56bf766]
  - @juangcarmona/lighthouse-sdlc@0.18.7

## 0.12.13

### Patch Changes

- Updated dependencies [19e0f29]
  - @juangcarmona/lighthouse-sdlc@0.18.6

## 0.12.12

### Patch Changes

- Updated dependencies [e025ec5]
  - @juangcarmona/lighthouse-sdlc@0.18.5

## 0.12.11

### Patch Changes

- Updated dependencies [fa4730a]
  - @juangcarmona/lighthouse-sdlc@0.18.4

## 0.12.10

### Patch Changes

- Updated dependencies [a20f6dd]
  - @juangcarmona/lighthouse-sdlc@0.18.3

## 0.12.9

### Patch Changes

- Updated dependencies [4c89d7e]
  - @juangcarmona/lighthouse-sdlc@0.18.2

## 0.12.8

### Patch Changes

- Updated dependencies [f4ce2e3]
- Updated dependencies [f1e2883]
  - @juangcarmona/lighthouse-sdlc@0.18.1

## 0.12.7

### Patch Changes

- Updated dependencies [328ff3a]
- Updated dependencies [249a044]
- Updated dependencies [503dd24]
  - @juangcarmona/lighthouse-sdlc@0.18.0

## 0.12.6

### Patch Changes

- Updated dependencies [f2d326a]
  - @juangcarmona/lighthouse-sdlc@0.17.1

## 0.12.5

### Patch Changes

- Updated dependencies [cd232b1]
  - @juangcarmona/lighthouse-sdlc@0.17.0

## 0.12.4

### Patch Changes

- Updated dependencies [135754e]
- Updated dependencies [05042ac]
- Updated dependencies [0877156]
- Updated dependencies [8e74f22]
- Updated dependencies [95db8fb]
- Updated dependencies [1ddc072]
  - @juangcarmona/lighthouse-sdlc@0.16.3

## 0.12.3

### Patch Changes

- Updated dependencies [6762bf8]
  - @juangcarmona/lighthouse-sdlc@0.16.2

## 0.12.2

### Patch Changes

- Updated dependencies [c0847b8]
  - @juangcarmona/lighthouse-sdlc@0.16.1

## 0.12.1

### Patch Changes

- c6b1112: # ArcShape authority update

  Update the packaged ArcShape authority to 0.4.0.

## 0.12.0

### Minor Changes

- 158fc35: <!-- markdownlint-disable MD041 --> Add opt-in bounded fast-forward and test-first hotfix workflows with independent read-only review, current evidence checks, explicit merge delegation and retained recovery context.

### Patch Changes

- Updated dependencies [158fc35]
- Updated dependencies [a2aaa8e]
- Updated dependencies [e2e4a79]
- Updated dependencies [106d118]
- Updated dependencies [014e4ef]
- Updated dependencies [0d509af]
- Updated dependencies [983c479]
  - @juangcarmona/lighthouse-sdlc@0.16.0

## 0.11.6

### Patch Changes

- Updated dependencies [e92ef65]
  - @juangcarmona/lighthouse-sdlc@0.15.2

## 0.11.5

### Patch Changes

- a15902d: # Clear workflow instructions

  Use short Actions workflow names and make the packaged delivery guide the entrypoint for label requests, unattended continuation, proposal-only work and review. Complete the label catalog and link installed agent instructions to the guide. Existing adopters update their selected workflows through the SDLC installer.

- Updated dependencies [a15902d]
  - @juangcarmona/lighthouse-sdlc@0.15.1

## 0.11.4

### Patch Changes

- Updated dependencies [55d236d]
- Updated dependencies [158ee20]
- Updated dependencies [7708132]
- Updated dependencies [bf4ee58]
- Updated dependencies [d40c0e7]
- Updated dependencies [de872e6]
- Updated dependencies [1daa757]
- Updated dependencies [cdc5390]
- Updated dependencies [ee158f0]
  - @juangcarmona/lighthouse-sdlc@0.15.0

## 0.11.3

### Patch Changes

- 1226f22: # External user identity

  Ship external OIDC identity guidance with shared-provider ownership and Keycloak as the self-hosted reference. Surface it in generated adopter instructions and authenticated application skills, with explicit runtime evidence requirements.

- Updated dependencies [a33305e]
- Updated dependencies [9e97a01]
- Updated dependencies [83960d5]
- Updated dependencies [109ea37]
- Updated dependencies [8429e7d]
- Updated dependencies [496562b]
- Updated dependencies [df0c6fe]
- Updated dependencies [8361f0b]
- Updated dependencies [160bece]
  - @juangcarmona/lighthouse-sdlc@0.14.0

## 0.11.2

### Patch Changes

- 365d6eb: <!-- markdownlint-disable MD041 --> Generate authority instructions from the adopter's recorded ProductShape and ArcShape integrations. Scope the documentation-site validation gate to Lighthouse's documentation publication route and preserve the application's own delivery policy.
- Updated dependencies [35f4d14]
- Updated dependencies [f4eadb3]
- Updated dependencies [f9dee28]
- Updated dependencies [12bd27b]
- Updated dependencies [06ea522]
- Updated dependencies [41f2828]
- Updated dependencies [db60045]
  - @juangcarmona/lighthouse-sdlc@0.13.0

## 0.11.1

### Patch Changes

- Updated dependencies [187a9dd]
  - @juangcarmona/lighthouse-sdlc@0.12.1

## 0.11.0

### Minor Changes

- 9581463: # Observable gh-aw execution

  Make workflow adoption explicit and run issue refinement through gh-aw with visible OpenCode events, packaged skills and independently validated publication. Replace the persistent executor bridge with a foreground Docker engine adapter for subscription-authenticated Bastion operators.

### Patch Changes

- Updated dependencies [9581463]
- Updated dependencies [bf1885a]
  - @juangcarmona/lighthouse-sdlc@0.12.0

## 0.10.0

### Minor Changes

- 7c90031: # Optional GitHub repository profile

  Add the optional recommended GitHub repository profile. Adopters can declare checks, contribution policy and reasoned exceptions, preview remote changes, apply a reviewed plan by hash and verify live settings while preserving stronger protections and unrelated work.

### Patch Changes

- Updated dependencies [7c90031]
  - @juangcarmona/lighthouse-sdlc@0.11.0

## 0.9.2

### Patch Changes

- Updated dependencies [a9c3069]
- Updated dependencies [f828175]
- Updated dependencies [bbd12b1]
  - @juangcarmona/lighthouse-sdlc@0.10.0

## 0.9.1

### Patch Changes

- Updated dependencies [5c2bba0]
- Updated dependencies [cd4dfdb]
- Updated dependencies [b2c331e]
- Updated dependencies [4d97cc7]
  - @juangcarmona/lighthouse-sdlc@0.9.0

## 0.9.0

### Minor Changes

- 543ae60: # Lighthouse SDLC gh-aw workflows

  Project the Lighthouse SDLC gh-aw router, workers and compiled workflows into adopters through the explicit SDLC upgrade scope.

- f963d05: <!-- markdownlint-disable MD041 --> Add a neutral evidence contract, deterministic coverage indexes and non-blocking Lighthouse verification for evidence integrity.

### Patch Changes

- d00c11c: <!-- markdownlint-disable MD041 --> Update the packaged ArcShape and ProductShape authorities to 0.1.6 and 0.23.0.
- Updated dependencies [543ae60]
- Updated dependencies [f963d05]
  - @juangcarmona/lighthouse-sdlc@0.8.0

## 0.8.0

### Minor Changes

- 13972a6: # Existing authority adoption

  Add dry-run-first adoption and verification for existing ProductShape and ArcShape authorities without writing provider-owned files.

- 058d8d9: # Semantic initialization

  Add semantic initialization plans with optional references, deterministic dry runs and explicit apply authorization.

- df290ab: # Short command aliases

  Publish versioned `/lh:*` command aliases and a host-readable command projection while retaining the canonical `/lighthouse:*` commands.

### Patch Changes

- 15927a0: # ArcShape 0.1.4

  Update the ArcShape authority integration to 0.1.4 for improved nested architecture documentation and rendering.

- Updated dependencies [df290ab]
  - @juangcarmona/lighthouse-sdlc@0.7.0

## 0.7.0

### Minor Changes

- 5c2cb4c: # Profile release

  Add adoptable React web, web BFF, PWA, Expo and .NET MAUI profiles with deterministic composition, guidance and consumer fixtures.

## 0.6.0

### Minor Changes

- dd3b7b1: # Lighthouse profile and SDLC release

  Add profile composition, packaged .NET creation and verification, and deterministic browser E2E evidence for the Lighthouse baseline.

### Patch Changes

- Updated dependencies [dd3b7b1]
  - @juangcarmona/lighthouse-sdlc@0.6.0

## 0.5.0

### Minor Changes

- 2ee0394: # Visual theme profile

  Add the framework-neutral `visual-theme` profile with the distributed UI design skill and deterministic profile verification.

### Patch Changes

- Updated dependencies [2ee0394]
  - @juangcarmona/lighthouse-ui@0.2.0

## 0.4.0

### Minor Changes

- af833cd: # Capability adoption

  Add a versioned SDLC capability catalog and an explicit, dry-run-first adoption flow for GitHub labels.

### Patch Changes

- Updated dependencies [af833cd]
  - @juangcarmona/lighthouse-sdlc@0.5.0

## 0.3.1

### Patch Changes

- Updated dependencies [1df5765]
  - @juangcarmona/lighthouse-sdlc@0.4.0

## 0.3.0

### Minor Changes

- e33b266: # Foundation upgrade route

  Add the dry-run-first `lighthouse upgrade` route with selective scopes, ownership evidence, semantic classifications and the 0.3.0 upgrade guide.

### Patch Changes

- Updated dependencies [71847eb]
  - @juangcarmona/lighthouse-sdlc@0.3.0

## 0.2.1

### Patch Changes

- b58bf83: # Guardrail catalog

  Expose the existing guardrail catalog and machine-readable verification output while preserving the current human-readable CLI route.

- 8d6a833: # SDLC package contract

  Add the first installable Lighthouse SDLC package contract and record it during CLI initialization.

- Updated dependencies [8d6a833]
  - @juangcarmona/lighthouse-sdlc@0.2.0

## 0.2.0

### Minor Changes

- 3efd7d4: # Authority initialization through provider CLIs

  Add `lighthouse authorities` with a dry-run-first preflight for ProductShape and ArcShape, explicit application, provider-owned conflict handling and exact version recording in `lighthouse.json`.

- abb6a35: # Repository foundation and atomic site builds

  Extend `lighthouse init` and `lighthouse verify` with repository boundaries, brownfield conflict planning, installed guardrails and deterministic repository convention checks. Public-site builds now validate ProductShape and ArcShape before an atomic publication.

### Patch Changes

- b14f4ba: # Safe Lighthouse reconciliation

  Add a dry-run-first `lighthouse reconcile` command that creates only missing Lighthouse-managed paths and reports drift as a conflict.

# Design

<!-- pdac-scope: cited -->
<!-- pdac:cite id="FR-EVIDENCE-COVERAGE" digest="sha256:5f9316ea22f9f45d24a9bf14d2c8bbd8ff23bb5ff0058b48f18ab89aa118e505" -->
<!-- pdac:cite id="BR-HUMAN-AUTHORITY" digest="sha256:404ea1496978d61bee268ee8dbd95709620c12725b2f65e8cd44bb450878e403" -->

## Existing behavior and authority

The existing visual producer validates assessment shape, paths, PNG dimensions/content hashes and request/candidate identity. The publisher preserves protected-branch publication, immutable history and retry behavior. These mechanisms remain the owning pipeline. ProductShape inspection and impact reports for FR-EVIDENCE-COVERAGE confirm the accepted source already specifies the requested behavior; its current artifact status is draft, and this work neither changes that status nor invents approval.

## Decisions

New implementation admissions use visual request version 2. A pinned `.lighthouse/visual-evidence.json` selects an issue-specific or default server command and one to six required capture identities. Each capture names a `themeSelector` under the existing Lighthouse UI contract; the host checks the actual `data-lh-theme` as well as browser preference. Each required state has bounded DOM steps and at least one assertion. A submitted list cannot define its own completeness. Required views cannot become not-applicable; unavailable evidence remains a blocked result with a maintainer action. Old request/receipt versions remain readable with their historical agent-declared provenance.

The host ignores agent-supplied PNGs for version-2 implementation claims. After independent checks it materializes read-only admitted-source or candidate snapshots, starts the configured server in an owned credential-free container and starts a separate browser container on an owned internal network. Only the server sees source; only the browser sees the trusted capture driver. DevTools uses private pipes, never a network listener. Neither container receives provider credentials, Docker sockets, published ports or external network access. The browser executes the required route, preferred appearance, state steps and assertions; failed resources, JavaScript exceptions, navigation errors and deadlines refuse capture.

Every source file, executable mode, style, script, asset, configuration and planning file contributes its Git blob identity to a deterministic input digest. The publisher derives that identity again from the admitted source and checked candidate trees before any publication write. Only exact host-generated `.openspec.yaml` scaffold bytes at this issue's plan root may be inert; all other planning content remains an input. An ignored dependency/build tree is never imported into the capture snapshot. This first route therefore supports products runnable from the declared tracked snapshot with the selected image, including the repository gallery. Products requiring dependency installation, generated builds, authentication, services, remote fonts/assets or other state actions need an explicit later capture route; their missing execution is unavailable, not passed.

Before/candidate pairing retains view, state, viewport and appearance identities. The publisher checks the admitted plan hash, browser provenance, input digests, PNG identity and all prior request, repository and candidate checks, then uses the existing append-only publication. Changing a real input after capture invalidates current evidence without deleting prior results. Browser execution and source freshness do not judge appearance or grant acceptance.

## Review and validation

Use Ponytail code review, the packaged Plain English and Writing for Agents fallbacks, installed Humanizer, and the packaged Taste fallback against the existing UI contract. Deterministic API/Docker fixtures are simulation; the gallery separately exercises the real trusted Chromium driver. Retain the failed publication test from #793 and its local companion-tarball correction as separate release evidence. No model/provider call or live workflow installation is authorized by this source implementation.

# Repository execution environments

An adopter can select a build environment once per repository, independently of issue policy. Commit `.lighthouse/environment.json`:

```json
{
  "schemaVersion": 1,
  "profile": "dotnet",
  "services": ["postgresql"]
}
```

The [schema](schemas/execution-environment.schema.json) supports `base` (Node 24, npm, Git and Chromium) and `dotnet` (the base plus a stable SDK compatible with 10.0.116/`latestPatch`, and Aspire CLI/bundle 13.6.5). Compatible SDKs are 10.0.116 through 10.0.199. Earlier 10.0.115 qualification predates the required security patch; rebuild and repin older .NET images before selecting this profile. A newer feature band or prerelease alone is not compatible. Implementation also probes `sh` for host command output capture before starting the agent. Services must be `[]` or `["postgresql"]`. PostgreSQL must be version 17. Custom images, commands and services cannot be selected by repository content. The host resolves this file at the requested source revision; agent edits cannot change the active environment. This selection applies to implementation and its independent checks, not read-only planning stages.

Operators map each selected profile to a locally installed image ID in `LIGHTHOUSE_ENGINE_CONFIG`:

```json
{
  "environments": {
    "base": { "image": "sha256:<64 lowercase hexadecimal characters>" },
    "dotnet": {
      "image": "sha256:<64 lowercase hexadecimal characters>",
      "postgresImage": "sha256:<64 lowercase hexadecimal characters>"
    }
  }
}
```

Merge this section into the existing operator configuration; keep `image`, `implementationImage`, `uid`, `authVolume`, `model` and `lock`. Repositories without a declaration continue using `implementationImage`. Declared profiles require explicit mappings; missing mappings, mutable tags, unsupported declarations and failed prerequisites stop before the agent starts. Both `runtime.json` and `checks.json` record the selected profile and actual image IDs. They never record database connection strings.

## Execution and isolation

Read-only planning and review workers receive host-prepared ProductShape inspect, impact and citation reports when the snapshot configures a product model. The host installs core 0.25.0 in private temporary storage with empty NPM configuration, validates the unchanged model digest and mounts reports read-only. Original reports and the registry lock remain in diagnostics. Missing configuration or an explicitly unadopted ProductShape integration skips this preparation; provider or baseline failures stop with a technical diagnostic. These reports grant no product approval or apply authority.

The trusted host probes the selected image without source or credential mounts or network access, as the configured non-root UID with a read-only root. It checks Node 24, npm, Git, Chromium, OpenCode 2.1.0 and, for .NET, installed SDK compatibility, Aspire CLI 13.6.5 and its extracted bundle. The bundle must expose executable managed CLI, DCP and dashboard binaries plus readable dashboard assets; its provider version marker must match 13.6.5. The image supplies `AspireCliBundlePath` and `ASPIRE_LAYOUT_PATH`; setup must finish during image construction, not in a workload. A missing tool, incompatible version or incomplete bundle stops startup before services or agent work, with the failed prerequisite named. PostgreSQL starts on a run-scoped bridge network with no published ports and an in-memory empty database. The host waits for readiness and checks its major version. Engine and validation containers receive `SOFA_TEST_DATABASE`, system Chromium paths and writable temporary .NET state. The database user can create and drop test schemas; it has access only to disposable test data.

The agent and independent checks use different containers, networks and database credentials. Validation starts with an empty database, not the agent's changes. The host removes containers, anonymous volumes and networks after each phase. Validation has no provider authentication volume or GitHub credentials. Neither workload receives the host Docker socket. Public package downloads remain available; these bridge networks are not an egress firewall. This does not change the existing single-trusted-host security model.

## Optional hardened executor

The operator can select `executor` in the engine configuration. Existing configurations retain the baseline above. The hardened profile requires Docker Engine 28 or newer with bridge gateway mode `isolated`, and Node 24.5 or newer in the pinned workload image. Select the same provider and model as before; this profile changes network access, not model selection.

```json
{
  "executor": {
    "profile": "hardened",
    "allowedHosts": ["api.openai.com", "registry.npmjs.org"],
    "canary": { "url": "https://api.openai.com/v1/models", "status": 401 }
  }
}
```

Use the exact provider, authentication and package hosts needed by your image; wildcard names and IP literals are unsupported. The canary must be an allowed HTTPS URL without embedded credentials or a query string. Its expected unauthenticated status checks reachability without passing provider credentials to a probe. Provider endpoints vary by authentication route; the example is not a universal provider configuration. Add redirects' destination hosts explicitly when needed.

Each agent and validation phase creates a separate internal bridge with an isolated gateway, an outbound proxy container and a private proxy egress network. No ports are published. Workloads receive proxy variables for HTTP clients and Node, and cannot use external DNS directly. The proxy accepts HTTP on port 80 and HTTPS CONNECT on port 443 for exact allowed hosts. It resolves IPv4 addresses, rejects private, link-local, metadata and reserved ranges, and connects to the checked address without a second DNS lookup. IPv6 proxy destinations are unsupported. Clients that ignore proxy settings fail instead of gaining direct egress. Localhost and the phase's disposable PostgreSQL remain directly accessible.

Provider authentication remains inside the agent container. The proxy and independent checks receive no provider authentication volume, source checkout credentials or Docker socket. This profile restricts destinations; it does not isolate provider credentials from the agent or prevent data being sent to an allowed host. The operator owns the Docker daemon and host policy. The profile does not claim gh-aw firewall inheritance or isolation from a privileged host operator.

Before each phase, a credential-free probe checks the allowed canary and explicit proxy rejections for unlisted public, private and metadata destinations. Timeouts and unavailable infrastructure remain `unverified`; a failed or unverified control stops execution. `runtime.json.executor` and `checks.json.executor` bind results to the image, policy digest, run/attempt and actual network and proxy IDs. Network and proxy availability are rechecked before agent startup and each independent command. Existing owned-resource journals handle interruption and cleanup for both networks and the proxy.

An adopter can add `"executorProfile": "hardened"` to its existing `.lighthouse/environment.json` declaration. That requirement stops admission when the operator has not configured the profile, and validation rejects absent, stale or failed hardened receipts. The repository declaration cannot choose hosts, credentials, mounts or executables. To roll back, stop new admissions, finish or reconcile owned resources, and explicitly remove the operator selection and any repository requirement. A failed hardened request never falls back automatically.

Each admitted validation command has its own ten-minute execution limit; environment preparation and earlier successful commands do not consume later command windows. The installed workflow retains its overall job timeout. Cancellation, failed or unknown command completion still stops subsequent checks and publication.

NuGet packages and .NET CLI state use writable temporary directories rather than the engine's read-only home. Each independent command has fresh temporary storage: combine restore and test in the consumer's verification command instead of assuming a prior command's NuGet cache survives.

Cancellation first removes workload containers, then services. The host records repository, native run and attempt ownership before allocating containers or networks, including temporary helpers. It retains journals in `<operator lock path>.resources`; operators must create this private directory and persistently mount it at the same absolute path when the runner is containerized. The journal is never mounted in a workload.

`runtime.json.cleanup` reports an independent inventory after removal: `clean`, `failed` with remaining owned identities, or actionable `unknown`. A successful delete response alone cannot pass. Shared named authentication/cache volumes are preserved. Lost create acknowledgements without an observed resource remain unknown and block further allocation.

Under the existing engine lock, the next invocation reconciles stopped owners from durable journals before admission. An active process, changed PID namespace, missing ownership or unavailable/incomplete runtime inventory blocks admission. A host reboot can establish that an earlier process stopped; this does not grant delivery retry or publication authority. Preserve uncertain journals for operator inspection and never prune unrelated resources.

See the source repository's `src/examples/opencode-engine/ENVIRONMENTS.md` for local build, host installation, update, rollback and clean consumer acceptance instructions. Registry publication and production deployment are not part of this profile.

Implementation and independent validation each create a local Git repository containing one candidate snapshot commit, without remotes, checkout configuration or hooks. This supports Git-based working-tree checks without exposing the original checkout. It does not certify earlier commits; full-history security checks remain a separate repository CI responsibility.

Tracked source symlinks remain opaque: the host authenticates their path, mode and blob identity from the admitted revision and excludes them from the executable filesystem. A separate temporary index combines that metadata with the checked regular-file tree; command evidence binds the metadata digest, and its reader independently reconstructs it from the original commit. Publication still requires equality with the complete checked tree. Link target contents are never read through this mechanism.

Agent evidence is bounded to 200 regular files and 64 MiB per collection, including static previews, screenshots and reports. Symbolic links at the collection root or within it are rejected. An exceeded budget reports the file count or byte count that crossed its limit; larger collections must be curated before handoff.

## Resource limits and command completion

The optional operator setting `resources` accepts `implementationPids` and `planningPids`, each an integer from 128 to 4096. Defaults are 1024 and 128. Implementation and independent validation use the same implementation limit. These are Linux task slots, including threads; they do not count workflow jobs. Measure a representative sequential browser suite before lowering the limit or increasing browser concurrency.

```json
{
  "resources": {
    "implementationPids": 1024,
    "planningPids": 128
  }
}
```

Merge this optional section into the operator configuration; preserve its image and authentication settings. The pinned adapter reads it at the start of each execution. Current runs keep their original settings. Older adapters do not consume these fields: update each adopter's immutable workflow pin through the supported installer before relying on them. The defaults require no configuration change.

The [implementation skill](skills/implement/SKILL.md#workspace-command-slot) uses one managed command slot for installation, builds and tests. Each attempt has a unique receipt and log. A background shell response means execution is still pending; the agent waits for the terminal receipt before editing or retrying. Stopping a managed command terminates its process group, including background preview servers, before releasing the slot.

The adapter supervises the image's existing entrypoint and each independent check with the same packaged Node helper. On Linux cgroup v2, it records task peak/limit, task-limit rejections, peak memory and OOM kills while the container still exists. `runtime.json.execution` and each `checks.json` entry retain the sanitized diagnostic summary, exit code and signal. Unsupported counters remain `null`. A confirmed resource rejection, abort, timeout or cancellation fails the attempt; diagnostics do not grant publication or retry authority.

### Private scratch and npm downloads

Both the agent and each independent check have a private 2 GiB `/tmp` mount. This is a byte limit, not host free space; tmpfs usage also competes with the workload's 4 GiB memory limit. The agent retains scratch across commands, while independent checks receive fresh scratch for each command. Passing independent checks cannot turn a failed local attempt into success.

The runtime enables command-owned npm caches through `LIGHTHOUSE_COMMAND_NPM_CACHE=1`. Each managed invocation gives its command group a fresh private directory under `/tmp`, through both npm cache environment spellings. The helper removes only that directory after stopping the group's descendants and before releasing its slot. Success, failure, spawn failure and handled cancellation all dispose downloads; installed workspace dependencies, NuGet packages, .NET state, evidence and inherited caches are not cleanup targets. Nested managed commands own separate directories. Abrupt process death relies on final container removal.

Run cold `npm ci` as one managed attempt, wait for its terminal receipt, then run the unchanged .NET restore/verification as the next attempt. Downloads are reusable within a command group, not across groups. Combining installation and verification in a single shell command retains that group's cache until both finish. Explicit npm `--cache` or other cache overrides remain caller-owned and are not reclaimed by this lifecycle. Do not redirect them to host or shared caches.

Managed receipts include available scratch bytes before execution and around cleanup when measurable, and the npm cleanup outcome. Allocation or cleanup failure cannot report success. Original failing command output and status remain visible, with capacity diagnostics; `NU1301` alone is not proof of ENOSPC. This lifecycle removes cross-command npm accumulation, not peak demand within a command: NuGet, .NET, browser data and other temporary files must still fit the private byte and memory limits. No arbitrary-workload capacity guarantee is implied.

Qualify a .NET consumer on a supported host using a cold install and unchanged verification under these limits. Retain the local receipts and separate independent results for the exact same candidate. Small synthetic demand regressions establish cleanup boundaries, not native capacity acceptance or installed rollout.

From the source repository root, run `LIGHTHOUSE_TEST_SCRATCH_IMAGE=sha256:<image-id> LIGHTHOUSE_SCRATCH_EVIDENCE=<absolute-json-path> node --test src/tests/command-scratch.integration.test.mjs` for the real npm-to-.NET regression. The supplied image must satisfy the example's current SDK and Aspire CLI bundle prerequisites. The test keeps failure logs and completed receipts, uses cold private scratch for installation and .NET verification in sequence, and repeats .NET verification in a separate container. This standalone test does not establish a native workflow result or installed rollout.

Adapter and mounted-skill updates require a new workflow source pin, without an engine-image rebuild. Rebuild only when changing tools, the engine binary or baked image policy. Follow the [workflow update procedure](README.md#install-or-update-workflows), validate on one consumer, then roll out to the remaining repositories between runs.

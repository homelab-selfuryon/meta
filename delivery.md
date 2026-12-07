# Delivery: flows and contracts

How code becomes running objects, and the exact interfaces between repositories. The why behind
each choice is in [decisions.md](decisions.md). When a repository and this page disagree, fix one of
them in the same change — this page is the contract the repositories are built against.

## Names

| Thing                     | Value                                                                                                                                    |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| GitHub org                | `homelab-selfuryon`                                                                                                                      |
| Registry                  | `ghcr.io/homelab-selfuryon`                                                                                                              |
| CUE registry              | `CUE_REGISTRY='inline:moduleRegistries: "github.com/homelab-selfuryon": {registry: "ghcr.io/homelab-selfuryon/cue", stripPrefix: true}'` |
| Label / annotation prefix | `homelab-selfuryon.github.io/` (`team`, `env`, `managed-by`, `component`)                                                                |
| Cluster                   | `alpha-01` (Talos, one node). Design allows more.                                                                                        |
| Domain                    | `homelab.example` — placeholder until a real domain is chosen                                                                            |
| Teams                     | `platform`, `notes` (GitHub teams of the same name)                                                                                      |
| Environments              | `preview`, `staging`, `prod`                                                                                                             |
| Tenant namespaces         | `<team>-staging`, `<team>-prod`, `<team>-pr-<n>` (preview)                                                                               |
| Hostnames                 | prod `<app>.<domain>`, staging `<app>.staging.<domain>`, preview `<app>-pr-<n>.preview.<domain>`                                         |
| Platform namespaces       | `<component>-system` (`flux-system`, `cilium` is the exception: `kube-system`)                                                           |

## Artifacts

All OCI artifacts are pushed with `oras`, one layer of media type
`application/vnd.oci.image.layer.v1.tar+gzip` (readable by Flux `OCIRepository` with a
`layerSelector` and by Argo CD OCI sources), signed with cosign keyless (issuer
`https://token.actions.githubusercontent.com`). Clusters always reference them by digest.

| Artifact                        | Tag                                  | Content                                                                                                                   | Signed by workflow                                                           | Source repo in the certificate |
| ------------------------------- | ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- | ------------------------------ |
| `<app>` (image)                 | `<version>`, preview `pr-<n>-<sha7>` | distroless image (Containerfile), SBOM + provenance attestations                                                          | `app-release.yaml` / `app-preview.yaml`                                      | the app                        |
| `<app>/manifests`               | `<version>`                          | `staging/manifests.yaml`, `prod/manifests.yaml`                                                                           | `app-release.yaml`                                                           | the app                        |
| `<app>/manifests`               | `pr-<n>`                             | `preview/manifests.yaml`                                                                                                  | `app-preview.yaml`                                                           | the app                        |
| `platform-components/<cluster>` | content hash                         | per set: `<set>/flux/kustomizations.yaml` + `<set>/components/<component>/manifests.yaml`                                 | `platform-components/.github/workflows/release.yaml` (own job, not reusable) | `platform-components`          |
| `gitops/<cluster>`              | `main` + git SHA                     | `flux/` (platform OCIRepository, set Kustomizations, `argo-apps`), `argo/` (Applications, ApplicationSets)                | `gitops/.github/workflows/publish.yaml` (own job, not reusable)              | `gitops`                       |
| `platform-kit` (CUE module)     | `v<semver>` (git tag)                | `cue mod publish` of module `github.com/homelab-selfuryon/platform-kit@v0` → `ghcr.io/homelab-selfuryon/cue/platform-kit` | `platform-kit` own `release.yaml` (`GITHUB_TOKEN`, `packages: write`)        | —                              |

CUE modules have their own prefix: `CUE_REGISTRY` (an inline config with `stripPrefix`) maps the module path
`github.com/homelab-selfuryon/<repo>` to `ghcr.io/homelab-selfuryon/cue/<repo>`, so any repository can
publish a module next to its image and manifests without a name collision. The platform-kit devenv
module sets `CUE_REGISTRY` for every shell. Modules are public packages, consumers need no `cue login`.

Certificate identities:

- **App artifacts** (checked by gitops verify and Kyverno):
  `^https://github\.com/homelab-selfuryon/github-workflows/\.github/workflows/<workflow>\.yaml@.+$`
  plus the source repository (`--certificate-github-workflow-repository`) and, for releases, the
  source ref (`--certificate-github-workflow-ref` = `refs/tags/v*`). Any workflow ref, because callers pin
  `github-workflows` by commit; gitops verify also requires the commit the workflow ran from
  (Build Signer Digest, OID 1.3.6.1.4.1.57264.1.10) to be on `github-workflows` main, since a fork's
  commit is reachable by SHA through the parent repository. Preview artifacts carry a
  different workflow identity, so nothing that checks for `app-release.yaml` admits them.
- **Artifacts Flux verifies** (`gitops/<cluster>`, `platform-components/<cluster>`) are signed in a job defined in the
  publishing repository itself, not in a reusable workflow, so the certificate subject carries that
  repository and its ref:
  `^https://github\.com/homelab-selfuryon/gitops/\.github/workflows/publish\.yaml@refs/heads/main$`
  (`platform-components/.../release.yaml@refs/heads/main` for the platform). Flux matches only issuer and
  subject; with a reusable workflow the subject would name `github-workflows`, and a workflow on any
  branch of `gitops` could produce an artifact Flux accepts. Pinning `@refs/heads/main` closes that:
  only reviewed `main` can publish.

All GHCR packages are **public** (Argo CD and Flux pull without credentials).

## Bot tokens (octo-sts)

| Thing                        | Value                                                                                                                                                                                                                                                                                                                            |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Instance                     | the public octo-sts instance (Chainguard), endpoint `octo-sts.dev` (the `octo-sts/action` default)                                                                                                                                                                                                                               |
| GitHub App                   | the public `octo-sts` App, installed on the org (selected repositories: `gitops` and the repositories whose workflows open PRs or push tags in themselves)                                                                                                                                                                       |
| Bot login in PRs and commits | `octo-sts[bot]`; commits are created through the API and signed by GitHub                                                                                                                                                                                                                                                        |
| Trust policies               | `.github/chainguard/<identity>.sts.yaml` in the target repository                                                                                                                                                                                                                                                                |
| OIDC subject format          | this org gets GitHub's immutable, ID-based subjects: `repo:homelab-selfuryon@353728095/<repo>@<repo_id>:ref:refs/heads/main` (or `:environment:<env>`). Policies use `subject_pattern` with the org ID pinned; a repository's own policies also pin its name, cross-repository ones in `gitops` accept any repository of the org |

Rendered manifests carry no `metadata.namespace` for namespaced objects; the namespace comes from the
delivery object (Argo `destination.namespace`, Flux `targetNamespace`).

## App contract (`deploy.cue`)

An app repository has `cue.mod/` at the root (module `github.com/homelab-selfuryon/<app>@v0`,
depending on `github.com/homelab-selfuryon/platform-kit@v0`) and `deploy/deploy.cue`:

```cue
package deploy

import "github.com/homelab-selfuryon/platform-kit/app"

app.#App & {
	name:   "notes-api"
	team:   "notes"
	port:   8080
	size:   "small"          // small | medium | large → resources, replicas per env
	public: true             // HTTPRoute on the environment's Gateway
	metrics: true            // /metrics on METRICS_PORT (9090), scraped by VictoriaMetrics
	database: postgres: {}   // CloudNativePG cluster, credentials as files
	secrets: ["example-key"] // OpenBao kv/<team>/<env>/<name>/, files in /var/run/secrets/app/
	env: LOG_LEVEL: "info"   // non-secret config only
	network: {
		allowFrom: [{app: "notes-stats"}]
		calls: []            // [{app: "notes-api"}] → egress + projected token with that audience
		egressFQDN: []
		kubeAPI: true        // egress to kube-apiserver (JWKS for caller tokens)
	}
}
```

Render interface (used by the reusable workflows, also runnable locally):

- CI writes `deploy/context_gen.cue` (git-ignored): `package deploy` +
  `context: {env: "staging", image: "ghcr.io/…/<app>@sha256:…", version: "v1.2.0", pr?: 12}`.
- `cue export ./deploy -e manifestsYAML --out text` prints a multi-document YAML stream for that
  environment.

What `#App` renders: ServiceAccount (no token automount), Deployment (PSA restricted, non-root
65532, read-only rootfs, drop ALL, seccomp `RuntimeDefault`, image by digest, `/healthz` and `/readyz`
probes), Service, PodDisruptionBudget (prod), HTTPRoute (if `public`), CiliumNetworkPolicy (ingress
from `allowFrom`, the Gateway and VictoriaMetrics on the metrics port, egress to DNS, `calls`,
`egressFQDN`, the database, kube-apiserver if `kubeAPI`), CloudNativePG `Cluster` (if `database`),
SecretProviderClass for OpenBao (if `secrets`). Mount points: `/var/run/secrets/app/<key>`,
`/var/run/secrets/db/` (CNPG `-app` Secret: `uri`, `username`, `password`, …),
`/var/run/secrets/tokens/<app>/token` (projected, audience `<app>`),
`/var/run/secrets/kube-api/{token,ca.crt}` (if `kubeAPI`: projected token with the API server
audience + cluster CA, to fetch the JWKS).

Environment the render injects (a team's `env` may not use these names): `PORT`, `APP_ENV`,
`APP_VERSION`; with `metrics`: `METRICS_PORT` (9090); with `allowFrom`: `AUTH_AUDIENCE` (= app
name) and `AUTH_ALLOWED_SUBJECTS` (`system:serviceaccount:<ns>:<caller>` per entry); per
`calls` entry `<CALLEE>_URL`. In preview, `calls` go to the staging namespace and are refused
there (preview identities are not allowlisted).

The CUE language version is v0.17 (the release in nixpkgs). CRD schemas (Cilium, Gateway API,
CloudNativePG, Secrets Store CSI) are closed definitions in `platform-kit/crd/`; the central
registry has none.

## gitops layout

```
cue.mod/                           module github.com/homelab-selfuryon/gitops@v0
schema/                            #Cluster, #App, #Version, render → Flux/Argo objects
catalog.json                       teams and apps from the catalog repository   ← catalog PRs (branch catalog/sync)
registry.cue                       clusters (imports); apps built from catalog.json + version files
clusters/<cluster>/cluster.cue     the cluster: name, artifact identities
clusters/<cluster>/releases.json   {"version": "…", "digest": "sha256:…"} (platform artifact)   ← platform-components PRs
apps/<team>/<app>/staging.json     {"version": "v1.2.0", "digest": "sha256:…"}          ← release PR, auto-merged
apps/<team>/<app>/prod.json        same shape                                          ← promote PR, team approves
                                   all three also name their source, for readers: "artifact" (the OCI
                                   repository), "git": {"repo", "commit", "changes"} (compare link)
.github/CODEOWNERS                 * → platform; apps/*/*/staging.json → nobody; apps/<team>/*/prod.json → <team> (generated block)
.github/chainguard/*.sts.yaml      octo-sts trust policies
```

`cue cmd render` produces per cluster: for the release in `releases.json` one `OCIRepository`
(digest, cosign verify) and per set a `Kustomization` that applies `<set>/flux/kustomizations.yaml`; for every
app and environment an Argo CD `Application` (project `<team>`, source
`oci://ghcr.io/homelab-selfuryon/<app>/manifests` at the digest, path `<env>`, destination
`<team>-<env>`, automated sync with prune and self-heal); for every app with preview an
`ApplicationSet` (pull request generator, open PRs labelled `preview` only → project
`<team>-preview`, revision `pr-<n>`, namespace `<team>-pr-<n>`, created by Argo; removing the label
or closing the PR removes the Application, `cleanup-preview-namespaces` the namespace).

PR checks (`gitops/.github/workflows/verify.yaml`, "gitops verify" below): CUE vet and render; for every changed version file the artifact's
signature, workflow identity and source repository (the registration's repo), and that the tag
`version` resolves to `digest`; the commits in the signing certificate are on main (the
github-workflows commit and the app commit the release built); `artifact` and `git.repo` of a
version file are the ones the release must have, and `git.commit` is the source commit of a
signature that passes the identity checks (`cosign verify --certificate-github-workflow-sha`); a release PR from an app touches only that app's version
files; Kyverno CLI over the referenced manifests with the policy set the cluster currently runs;
object diff old → new as a PR comment.

## Platform layout (`platform-components`)

Components are CUE packages; a chart component is rendered with `helm template` in CI (variant B),
or listed as a `HelmRelease` exception (variant A: on alpha-01 Kyverno; the `HelmRelease` and its
source are in `flux-system`, the component's Kustomization has no `targetNamespace`). Each cluster
resolves component versions from `registry/latest.json` (Renovate) and its own `pins.json`, groups
components into **sets**; the cluster becomes one artifact with a directory per set:

- `<set>/flux/kustomizations.yaml` — one Flux `Kustomization` per component (path `./<set>/components/<name>`, its own
  `serviceAccountName: component-<name>`, `targetNamespace`, `dependsOn`), all in `flux-system`.
- `<set>/components/<name>/manifests.yaml` — the component's objects.

Sets on `alpha-01`, in order: `rbac` (component ServiceAccounts, ClusterRoles from the whitelists,
the admission policies binding them — privileged), `system` (Cilium, Flux Operator, Kyverno, Gateway
API CRDs, cert-manager — privileged where marked), `policy` (Kyverno policies, host firewall: before
any platform component, so nothing there can hold them back), `platform` (Envoy Gateway,
external-dns, CloudNativePG operator, OpenBao, Secrets Store CSI driver, Argo CD, local-path,
metrics-server, ClusterIssuers, Gateways, the Kyverno policies' ClusterRoles), `tenants` (from `teams/*.cue`:
namespaces, quotas, AppProjects, deploy ServiceAccounts, RBAC for the team group).

### Flux object names (the contract between `platform-components` and `gitops`)

Artifact layout, per set: `<set>/flux/kustomizations.yaml` (+ `<set>/flux/kustomization.yaml` listing it) and
`<set>/components/<name>/` (each with a `kustomization.yaml`). All Flux objects live in `flux-system`.

| Object                                                                                          | Name                  | ServiceAccount                                                 | Created by        |
| ----------------------------------------------------------------------------------------------- | --------------------- | -------------------------------------------------------------- | ----------------- |
| OCIRepository for `gitops`                                                                      | `gitops`              | —                                                              | bootstrap         |
| Root Kustomization (path `./flux` of the gitops artifact)                                       | `gitops`              | `gitops-root`                                                  | bootstrap         |
| OCIRepository of the platform artifact                                                          | `platform-components` | —                                                              | gitops render     |
| Kustomization per set (path `./<set>/flux`, `wait: true`)                                       | `set-<set>`           | `gitops-root`                                                  | gitops render     |
| Kustomization per component (path `./<set>/components/<name>`)                                  | `<name>`              | `component-<name>`, or `flux-privileged` if `privileged: true` | platform artifact |
| Kustomization for Argo objects (path `./argo` of the gitops artifact, depends on `set-tenants`) | `argo-apps`           | `argo-apps`                                                    | gitops render     |

ServiceAccounts in `flux-system`: `flux-privileged` (cluster-admin) and `gitops-root` (may create
`OCIRepository` and `Kustomization` in `flux-system` only) come from bootstrap; `component-<name>`
(RBAC from the component's whitelist) and `argo-apps` (only `Application` / `ApplicationSet` in
`argocd-system`, Roles from the `argocd` component; `Application` in `argocd-<team>`, Roles from
`team-<name>`) come from the `rbac` set. A Kyverno policy in the `policy` set allows
`serviceAccountName: component-<name>` only for the Kustomization named `<name>`, and
`flux-privileged` only for components listed as privileged.

`bootstrap` is not a set: rendered for a one-time manual apply (Cilium, Flux Operator, FluxInstance,
the `gitops` OCIRepository and root Kustomization).

## Flow: an application change

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="diagrams/app-change-dark.png">
  <img alt="Pull request: CI and an optional preview. Release: release-please, tag, signed image and manifests, PR to gitops staging.json that auto-merges. Promote: from the tag, PR to gitops prod.json that the team approves. Cluster: gitops publishes, Flux applies, Argo CD syncs as the team." src="diagrams/app-change-light.png">
</picture>

The release-please token comes from octo-sts, so the tag it pushes triggers workflows. app-release's
token for gitops is also from octo-sts (`sub …:environment:staging`, workflow `app-release.yaml`).
Argo CD syncs impersonating the team's deploy ServiceAccount; prod reaches the cluster the same
way once the team approves (CODEOWNERS). Previews are opt-in: the PR label `preview` starts `preview.yaml` (its own workflow, so a label
event never re-runs or cancels the checks of `ci.yaml`) and the PR generator only takes labelled
PRs. Rollback:
revert the PR in `gitops`.

## Flow: a platform change

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="diagrams/platform-change-dark.png">
  <img alt="Renovate bumps latest.json, promote copies versions into a cluster's pins.json; the PR renders, checks and shows an object diff; on main a signed cluster artifact is pushed and a PR to gitops releases.json opened for the platform to approve; after merge gitops publishes, Flux verifies and applies set by set; the next cluster is promoted from the one before." src="diagrams/platform-change-light.png">
</picture>

PR checks: `helm template` + CUE render per cluster, whitelist check, Kyverno, object diff. Flux:
OCIRepository (cosign verify) → set Kustomization → component Kustomizations.

## Flow: a secret

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="diagrams/secret-dark.png">
  <img alt="platform-terraform creates an OpenBao role per app and environment and the owner writes the secret with bao kv put; at pod start the SecretProviderClass from deploy.cue makes the CSI driver log in to OpenBao with the pod's ServiceAccount token and write the secret as a file." src="diagrams/secret-light.png">
</picture>

The owner writes over private access; `platform-terraform/openbao` holds one role per app ×
environment, each limited to its own path.

## Bootstrap (once per cluster, by hand, over the break-glass path)

1. Talos: `platform-components/clusters/<cluster>/talos` → apply config, bootstrap etcd.
2. `cue cmd bootstrap -t cluster=<cluster>` → apply: Cilium, Flux Operator, FluxInstance, the
   `gitops` OCIRepository + root Kustomization.
3. Create the OpenBao seal-key Secret from the break-glass bundle; Flux brings up the rest.
4. Initialise OpenBao, store recovery keys offline, `tofu apply` in `platform-terraform/openbao`.

## CI interfaces (what the reusable workflows call)

### Every repository

Tools come from the repository's devenv (`devenv.nix`, `devenv.yaml`, `devenv.lock`); CI runs commands
as `devenv shell -- <cmd>`, so CI and laptops use the same versions. No flakes.

### In an app repository

| Command                                                                                | Result                                                                                                                                             |
| -------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `devenv test`                                                                          | `treefmt --fail-on-change`, clippy (`-D warnings`), tests, cargo-deny (Postgres started by devenv where the app has one)                           |
| `docker buildx build -f Containerfile .`                                               | the image (multi-stage: Rust build stage, `gcr.io/distroless/cc-debian13:nonroot` runtime, both pinned by digest); SBOM and provenance from buildx |
| `devenv shell -- cue vet ./deploy`                                                     | schema check without context                                                                                                                       |
| `cue export ./deploy -e name --out text`, `-e team`                                    | app name and team, without context                                                                                                                 |
| write `deploy/context_gen.cue`, then `cue export ./deploy -e manifestsYAML --out text` | manifests for one environment                                                                                                                      |

### In `platform-components`

| Command                                                               | Result                                                                   |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| `cue cmd clusters`                                                    | JSON list of clusters with `publish` flag                                |
| `cue cmd render -t cluster=<c>`                                       | `out/<c>/<set>/{flux,components}/…` for every set (runs `helm template`) |
| `cue cmd check -t cluster=<c>`                                        | whitelist check of the render; non-zero exit on violation                |
| `cue cmd bootstrap -t cluster=<c>`                                    | `out/<c>/bootstrap.yaml`                                                 |
| `cue cmd promote -t to=<c> [-t from=<latest\|c>] [-t components=a,b]` | updates `clusters/<c>/pins.json` under the promotion policy              |
| `policies/` render in `out/<c>/policy/components/*`                   | the Kyverno policies the CI runs with `kyverno apply`                    |

Artifact tag = content hash of the set directories of `out/<c>/`: sha256 of the uncompressed
`tar --sort=name --mtime=@0 --owner=0 --group=0 --numeric-owner -C out/<c> -cf - <sets…>`, first
16 hex characters. An
unchanged platform is never re-pushed.

### Cluster-side names the app render depends on

| Thing                                        | Value                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Gateway per environment                      | `Gateway` named `<env>` in `envoy-gateway-system`, listener `https`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| App name and host names                      | app name `<team>` or `<team>-<name>`; hosts `<app>.<domain>` (prod), `<app>.staging.<domain>`, `<app>-pr-<n>.preview.<domain>`: admission (`tenant-http-routes`) refuses others, and routes on another Gateway                                                                                                                                                                                                                                                                                                                                                           |
| App network policies                         | what the render emits: ingress `fromEndpoints`; egress `toEndpoints` in team namespaces or kube-dns, `toFQDNs` `matchName`, `toEntities: [kube-apiserver]`; selectors `matchLabels` with `k8s:` or `<prefix>/<name>` keys (`tenant-network-policies`)                                                                                                                                                                                                                                                                                                                    |
| Envoy proxy pods (for ingress policy)        | label `homelab-selfuryon.github.io/component: gateway-proxy` in `envoy-gateway-system` (one merged proxy for all Gateways)                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| OpenBao                                      | `https://openbao.openbao-system.svc:8200`, Kubernetes auth mount `kubernetes`, KV v2 mount `kv`                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| OpenBao role / path for an app               | role `<team>-<env>-<app>`, secret `kv/data/<team>/<env>/<app>/<key>` (field `value`); preview roles bind by namespace label selector `team=<team>,env=preview` (no name globs in OpenBao)                                                                                                                                                                                                                                                                                                                                                                                |
| OpenBao CSI                                  | `provider: openbao`, parameters `baoAddress`, `baoKubernetesMountPath`, `roleName`, `objects`; the OpenBao reviewer SA needs `system:auth-delegator` + `get`/`list` namespaces                                                                                                                                                                                                                                                                                                                                                                                           |
| OpenBao role / path for a platform component | role `platform-<cluster>-<component>`, path `kv/data/platform/<cluster>/<component>`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Argo CD                                      | namespace `argocd-system` (preview ApplicationSets and their Applications); staging and prod Applications in `argocd-<team>` (the team reads them there; `application.namespaces`); AppProjects `<team>` (`sourceNamespaces: [argocd-<team>]`), `<team>-preview` in `argocd-system`; deploy SA `deployer` in every tenant namespace; preview syncs as `argocd-system:<team>-preview-deployer` (Kyverno confines it to `^<team>-pr-[0-9]+$`); preview namespaces get labels `team`, `env=preview` and Pod Security `restricted` via `managedNamespaceMetadata` (enforced) |
| CloudNativePG                                | operator in `cnpg-system`; `Cluster` `<app>-db`, Secret `<app>-db-app`; image from `spec.imageCatalogRef` → `ClusterImageCatalog` `postgresql`, major from platform-kit `#Cluster.postgresMajor` (19); the catalog holds one image per major and keeps the previous major (pin `postgresql-<major>`) while apps move; no `imageName`, no superuser (enforced)                                                                                                                                                                                                            |
| OpenBao platform roles                       | `platform-<cluster>-cert-manager` → SA `cert-manager-system/secret-sync`; `platform-<cluster>-external-dns` → SA `external-dns-system/external-dns`                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Platform namespaces                          | created by the `rbac` set (components never create their own); `openbao-system`, `openbao-csi-provider-system`; `internal-ca` ClusterIssuer is in `system` (OpenBao needs TLS before `policy`)                                                                                                                                                                                                                                                                                                                                                                           |

## Catalog (`catalog.json`)

The `catalog` repository generates `catalog.json` with every team and app, defaults resolved
(below), and from it one **view** per repository that reads it (`views.cue`): only the fields that
repository reads, at the same paths. Each repository receives its view under the name
`catalog.json` (`teams/catalog.json` in `platform-components`), never the whole catalog, so a change
outside a repository's view opens no PR there. A field a repository starts to read is added to its
view first.

```json
{
  "teams": {
    "notes": {
      "description": "...",
      "tenant": true
    }
  },
  "apps": {
    "notes-api": {
      "team": "notes",
      "description": "...",
      "tier": "tier-3",
      "lifecycle": "active",
      "envs": ["preview", "staging", "prod"],
      "cluster": "alpha-01"
    }
  }
}
```

| Repository            | Its view (`views.cue`)                                                                   | What it adds of its own                                  | Where                                                                                          |
| --------------------- | ---------------------------------------------------------------------------------------- | -------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `platform-terraform`  | every team: `description`; every app: `team`, `description`, `tier`, `lifecycle`, `envs` | team permissions (`github/locals.tf`), roles             | `catalog.json` (root), read by `github/` and `openbao/`                                        |
| `platform-components` | tenant teams (names)                                                                     | size and quotas (`teams/schema.cue`, `teams/<team>.cue`) | `teams/catalog.json`, embedded by `teams/catalog.cue`                                          |
| `gitops`              | every app: `team`, `envs`, `cluster`                                                     | repo (= app name), preview (from `envs`), the clusters   | `catalog.json` (root), embedded by `registry.cue`; `gitops_checks.py sync` derives the rest    |
| `.github`             | every app: `tier`                                                                        | the delay of each wave                                   | `catalog.json` (root); `scripts/tiers.sh` derives `tiers.json`, the platform-kit release waves |

Only facts are in the catalog (decisions.md, 2026-11-26): a setting of one system is that system's
default plus the values one team needs, in its own repository.

Each repository keeps the file byte for byte as generated (prettier skips it). In `gitops` a catalog
PR also carries what `scripts/gitops_checks.py sync` derives: `{}` version files of new apps, the
removal of apps that left, and the generated `prod.json` block in `CODEOWNERS`. In `.github` it
carries `tiers.json` as well.

Order: merge and apply `platform-terraform` first (the GitHub team and repository must exist), then
the others. Catalog CI (job `sync` in `ci.yaml`, octo-sts identity `catalog-sync`) opens the four
PRs from the branch `catalog/sync` and does not wait for any of them.

## Flow: a new app (onboarding)

Members can't create repositories, so a new app starts as a PR to the platform:

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="diagrams/onboarding-dark.png">
  <img alt="A PR to catalog adds the app; catalog sync opens a PR in each consumer; they merge in order: platform-terraform (tofu apply: repository, environments, OpenBao roles), platform-components (namespaces, quotas), gitops (version files, CODEOWNERS); then the team's first PR renames the template and the first tag starts the normal release flow." src="diagrams/onboarding-light.png">
</picture>

`catalog.json` at the root of `platform-terraform` is read by both `github/` and `openbao/`. The custom properties `owner-team` and `kind` are added to the Actions OIDC token
(`repo_property_owner_team`, `repo_property_kind`), so octo-sts trust policies can require them.

# Decisions

Settled decisions first, then open questions. Each entry has the date it was settled. Rejected options
stay, struck through, with the reason. How the decisions fit together end to end is in
[delivery.md](delivery.md).

## Decided

### Organization

- **2026-11-30 — Pictures are PNG rendered from HTML, in `meta/diagrams/`.** One HTML page per
  picture on shared styles, rendered by headless Chrome to a light and a dark PNG that READMEs show
  with `<picture>`; other repositories link the same files. ~~Mermaid~~ — no control over layout or
  look, and long labels wrap unpredictably. ~~SVG~~ — the fonts would not load where GitHub shows
  it, so the text would fall back and overflow its boxes.
- **2026-11-07 — Separate GitHub org `homelab-selfuryon`.** Org-level policy (rulesets, custom
  properties, teams, OIDC subject prefix, one GHCR namespace) is the point of the example; a
  personal account has none of it. See [org.md](org.md).
- **2026-11-07 — Public repositories, GitHub Free.** Rulesets, environment protection and secret
  scanning are free for public repositories only. Consequence: nothing sensitive is committed,
  encrypted or not.
- **2026-11-07 — Org settings applied by hand once:** base permission `none`, members can't create
  repositories. Everything after that goes through `platform-terraform/github`.
- **2026-11-07 — Org as code: OpenTofu in `platform-terraform`.** One root module per provider in a
  subfolder (`github/`, `openbao/`, later `cloudflare/`), each with its own **local** state in
  `.gitignore`. Every resource has an `import {}` block, so a lost state is rebuilt from code. The
  owner applies locally; CI runs `fmt`/`validate`/tflint/zizmor without credentials.
- **2026-11-07 — Rulesets per repository, one required check `final-check`.** GitHub Free has no
  org-level rulesets or required workflows (API 404), so `platform-terraform/github` creates the
  same two rulesets in every repository (default branch; immutable `v*` tags). Every repository's
  CI has a job `final-check` that fails unless all its other jobs succeeded or were skipped.
- **2026-11-13 — One maintainer: no required review, no admin bypass (exception of this homelab).**
  GitHub never lets the author approve their own pull request, so a required code-owner review could
  only be met by bypassing the ruleset, and a bypass skips the required checks too. platform-terraform
  sets `solo_maintainer = true` and `ruleset_admin_bypass = false` in `github/homelab.auto.tfvars`:
  the default-branch ruleset keeps pull requests, signed commits, linear history, `final-check` and
  resolved threads, without a review. Bot tokens (octo-sts) could now merge a pull request whose
  checks pass; the workflows do not, and gitops verify gates every artifact. **A real organization
  does not do this**: every change is approved by a code owner other than its author, no admin bypass.
  Undo as soon as there is a second maintainer. ~~Admin bypass through a PR only (2026-11-07)~~:
  every merge was a bypass, checks included.
  ~~`org`, `github-configuration`, `github-config`~~ — one repository for all provider config
  instead of one per provider.
- **2026-11-30 — Every platform image is pinned by digest, and admission allows only the render's.**
  Container images are registry entries `<component>:<image>` (`latest.json`, `pins.json`), moved by
  Renovate and promote together with their chart; the render pins every container to `tag@digest`
  and fails on one without a digest or older than the chart asks for. Four charts move from HTTP
  repositories to their upstream OCI artifacts by digest; metrics-server and the Secrets Store CSI
  driver have none and come from git by the commit of their chart tag (local-path too), checked by
  the render. Flux comes from the distribution embedded in the flux-operator image (by digest), not
  from the public manifests artifact, whose `latest` moves. Talos' own images (control plane, kubelet, CoreDNS,
  installer) are pinned in `talos/images.json`, which the platform reads too; a Kubernetes upgrade
  is a change there plus `apply-config`. In the cluster, `platform-images` admits outside tenant
  namespaces only the images of the render, exactly; the `system` set and images an operator picks
  (Flux controllers, Envoy proxies) by repository with a digest. ~~Exact for `system` too~~ — it
  rolls out before the `policy` set, so a new Cilium image would wait for a list that comes after
  it. ~~Signature checks of upstream images instead~~ — not every upstream signs; possible later on
  top, per component. ~~A digest anywhere, no list~~ — leaves any image of six registries open.
- **2026-11-30 — A cluster picks the components it runs.** `clusters/defaults.cue` says how each is
  built and whether it runs by default (`#run`: `*true` everywhere, `*false` where a cluster turns
  it on); a cluster sets only what differs. Cilium, Flux and Kyverno run everywhere, a `dependsOn`
  must run in the same cluster. ~~A full list per cluster~~ — repeats the defaults in every
  cluster. ~~`enabled` inside each component~~ — a turned-off component would still be built
  (versions needed in every cluster's pins) and every consumer (rbac, policies, render) would have
  to filter it out; and where a component runs is the fleet's choice, not the chart's.
- **2026-11-26 — Teams and apps are declared once, in the `catalog` repository.** A directory per
  team (`teams/<team>/team.cue`, one `<app>.cue` per app) on a CUE schema with defaults; `cue cmd
generate` resolves it into one `catalog.json`. On merge, catalog CI opens a PR carrying that file
  in `platform-terraform` (GitHub team, repositories, environments, OpenBao roles),
  `platform-components` (namespaces, quotas, RBAC, AppProjects) and `gitops` (app registration,
  `CODEOWNERS`), without waiting for any of them; the owner merges and applies `platform-terraform`
  first, then the rest. Each repository validates the file with its own checks. Before, a team
  with one app took four or five PRs in three repositories (`teams.json`, `apps.json`,
  `teams/<team>.cue`, the registration PR, `CODEOWNERS`), in the right order, and nothing checked
  that they agreed. Teams change their own directory; `team.cue` and the schema need the platform
  (quotas were here at first; the same day they moved to `platform-components`, next entry).
  _2026-11-27: one file per team, `teams/<team>.cue`, with the team and its apps; the team owns the
  whole file._ ~~One hand-edited `catalog.json`~~ — one file for every team, no defaults, no
  types. ~~A CUE module the repositories import, bumped by Renovate~~ — Renovate took hours to see a
  new tag (2026-11-25), and `platform-terraform` cannot read CUE. ~~Keep it in
  `platform-terraform`~~ (HCL, applied by hand) ~~or `platform-kit`~~ (its releases are the app
  schema, not org data).
  In gitops, `registry.cue` builds the apps from the file and embeds the version files by glob;
  `{}` version files and the `CODEOWNERS` team lines are derived by a script there
  (`gitops_checks.py sync`) and checked, so the `app.cue` registration and `register.yaml` went.
  ~~Generate the gitops files in the catalog~~ — the catalog would have to know gitops' layout.
- **2026-11-26 — The catalog holds facts; each system holds its own settings.** A field belongs in
  the catalog when it is a fact about the org or more than one repository must read it the same
  way: teams (`description`, `tenant`), apps (`team`, `description`, `tier`, `lifecycle`, `envs`,
  `cluster`). A setting only one system reads lives in that system's repository: quotas and team
  sizes in `platform-components` (`teams/schema.cue`), the GitHub permission in
  `platform-terraform` (`github/locals.tf`). There, each team or app from the catalog view gets the
  system's defaults, and a team that needs something else gets more specific values next to them
  (in CUE unified with the defaults, not an override layer); such values may only name teams and
  apps the catalog has, so they fail once the catalog drops them. Classes are facts (`tier`): the
  catalog says what an app is, each system decides what that means for it. Every repository honours
  the same `envs` (GitHub environments, OpenBao roles, Applications) and gitops refuses a `cluster`
  it does not have. People, when an identity provider arrives: members live in the IdP (managed by
  Terraform), not in the catalog; teams map to IdP groups, and every system grants access to
  groups from the OIDC `groups` claim, never to people; what one app needs (its OIDC client and
  roles) is declared in the app's repository. ~~Quotas and sizes in the catalog, with
  per-team overrides there~~ — one system's setting, and every quota change touched the catalog.
  ~~Local edits of catalog values in a consumer~~ — two sources of truth that disagree. ~~Members
  in the catalog~~ — people belong to the IdP, and the repository is public.
- **2026-11-07 — `.github` repository kept** for what only that name does: org profile
  (`profile/README.md`), default community health files, workflow templates. It also holds the
  shared Renovate preset (`default.json`). Docs live in `meta`.
- **2026-11-07 — Docs repository `meta`.** The workspace map, decisions, delivery flow and security
  baseline, changed by PR so the decision history is the git history.
- **2026-12-21 — Articles on the org's GitHub Pages site, `homelab-selfuryon.github.io`.** `meta` is a
  reference for people working in the org; an article tells the story for readers outside it and
  links back here. Jekyll without a theme, built and deployed by an Actions workflow in the
  repository, created and configured by `platform-terraform` like every other repository.
  ~~Medium~~: a paywall and sign-in prompts in front of the readers. ~~dev.to only~~: the text
  would live outside the org, without PRs or signed commits; a copy there with a canonical link
  stays possible. ~~Pages from `meta`~~: the site would be `/meta/`, and the docs repository would
  get a build.

### Paved road

- **2026-12-01 — `#App` is an API: compatibility by version, release waves by tier, a render diff
  per app.** The checks scale with the number of apps:
  - Versions: inside `@v0` an update never breaks a `deploy.cue` that the previous release
    accepted; a breaking change is a new major (`@v1`), the old one keeps getting fixes until the
    apps have moved, a deprecated field first stays valid and is announced in the release notes, and
    a move is a PR per app that rewrites its `deploy.cue`.
  - Waves: Renovate brings platform-kit to tier-3 apps (and every non-app repository) right away,
    to tier-2 after 2 days and to tier-1 after 5 (`.github` `tiers.json`, generated from the
    catalog).
  - Each app's own CI is the gate: `render-diff` (github-workflows) renders staging and prod at the
    PR's base and head and fails a Renovate PR whose render changes; Renovate merges platform-kit
    updates itself (`platformAutomerge: false`), so such a PR waits for a person.
  - By hand: platform-kit's workflow Apps renders every catalog app at a ref and at a base.
    ~~Render every app on every platform-kit PR~~ — fine for two apps, not for hundreds. ~~A schema
    subsumption check~~ — the CUE CLI has none and OpenAPI export fails on the schema's disjunctions;
    the Go API would add Go code to the repository.
- **2026-11-07 — CUE, no per-app Helm charts, no IDP.** One platform CUE module validates and
  renders `deploy.cue`. Rejected at this scale: Backstage/OpenChoreo-style IDPs, KubeVela (CUE +
  GitOps gives the same without CRDs), Kratix, KusionStack, Humanitec, Kubero, Devtron. Timoni is a
  valid alternative but still 0.x.
- **2026-11-07 — Rust only** for application code.
- **2026-11-08 — A product team deploys an "app", not a "service".** `#App`, `app-*` workflows,
  `apps.json`, `kind=app`, `rust-app-template`. "Service" collided with the Kubernetes `Service` the
  schema renders and would be wrong for workers and CronJobs; `apps/` in `gitops` already used the
  word. Renamed before the first release, while workflow names (signing identities) were still free.
- **2026-11-07 — Thin template, logic in versioned dependencies.** `rust-app-template` is copied
  once; everything that must evolve comes as a pinned, Renovate-bumped dependency: the CUE module
  and devenv module from `platform-kit`, reusable workflows from `github-workflows`, the Renovate preset
  from `.github`. After creation the Cargo files belong to the team. No template sync tool.
- **2026-11-08 — CUE 0.18 pre-release everywhere:** language version `v0.18.0`, the latest
  upstream release candidate binary from devenv (`v0.18.0-rc.4` today), the same in CI through
  `devenv shell`. Back to the nixpkgs release once 0.18.0 is out. (Superseded on 2026-11-24, below.)
- **2026-11-24 — CUE v0.18.0 release binary:** v0.18.0 (the first LTS release) replaces rc.4 as
  the default of `platformKit.cue.version` (platform-kit v0.1.5); every repository has it through
  Renovate. Still the upstream binary with fixed hashes: nixpkgs does not ship v0.18 yet. Back to
  nixpkgs when it does. The `cue cmd` performance fixes the Check workflow waits for
  (platform-components#36) are on CUE master for v0.19.
- **2026-11-08 — devenv everywhere, no Nix flakes; images from a Containerfile.** Every repository
  gets its tools from devenv (`devenv.nix`, `devenv.yaml`, `devenv.lock`); CI runs the same commands
  through `devenv shell`, so laptops and CI use the same versions. Apps import a devenv module
  from `platform-kit` (toolchain, treefmt, git hooks, local Postgres). We ship OCI images to
  Kubernetes and need no Nix packages, so images are built from a multi-stage `Containerfile`
  (distroless runtime, base images pinned by digest, Renovate bumps them) with buildx, which also
  produces SBOM and provenance. Cost: `devenv.lock` has no Renovate manager — a scheduled
  `devenv update` workflow opens the PRs. ~~Flake devshells; Nix-built images (crane +
  `dockerTools`)~~ — more machinery than a shell and an image need.
- **2026-12-03 — App images on Debian 13: `rust:<version>-slim-trixie` build, `distroless/cc-debian13`
  runtime.** Distroless stopped building debian12 on 2026-09-10, so `cc-debian12` kept `libssl3`
  3.0.20 after Debian fixed it (bookworm went to LTS): the first release scan (critical, fixed
  only) stopped every app release. The binaries link only glibc and libgcc (TLS is rustls), but
  the gate is about the image, not reachability, and an exception per package would outlive its
  reason. The build stage follows to trixie so build and runtime glibc match; the Renovate rule
  that ties `rust-toolchain.toml` to the image tags reads `-slim-trixie`.
  ~~`cgr.dev/chainguard/glibc-dynamic`~~: no openssl and rebuilt daily, but only `latest` is free
  and it adds a registry and a vendor. ~~A `.grype.yaml` exception for `libssl3`~~: see above.
  ~~A static musl binary on `distroless/static-debian13`~~ (no libc, no libssl in the image),
  2026-12-03: not planned. `cc-debian13` passes the gate, and musl would change the libc, the
  allocator and the `aws-lc-rs` build of every app for a smaller package list.
- **2026-11-08 — Shared devenv layers from `platform-kit`:** `base.nix` (secret and private-key
  hooks, formatters, workflow linters) for every repository, `cue.nix` for CUE repositories,
  `rust-app.nix` for apps. One copy of the CUE build and the hooks instead of one per repository.
- **2026-11-08 — Renovate config in `.github/renovate.json`** in every repository (the preset itself
  stays `default.json` at the root of `.github`).
- **2026-11-07 — Reusable workflows in their own repository `github-workflows`**, tagged `v1.x`,
  called pinned by SHA (Renovate bumps). Their workflow identity is the signing identity checked at
  delivery, so release logic lives outside the product repository.

### Delivery

- **2026-11-14 — A team's staging and prod Applications live in its own namespace `argocd-<team>`;
  previews stay in `argocd-system`.** Argo CD is headless, so Kubernetes RBAC is how a team sees
  its Applications: a Role there lets it read them (and their events) and nothing else of Argo CD.
  Flux `argo-apps` writes them, the AppProjects stay in `argocd-system` (platform-owned, with
  `sourceNamespaces: [argocd-<team>]`). The preview ApplicationSet cannot follow: the Applications
  it makes always live in its own namespace, and ApplicationSets in more than one namespace make
  their controller watch Secrets cluster-wide. Instead the team gets `view` in each
  `<team>-pr-<n>` (generated by Kyverno). ~~ApplicationSets in `argocd-<team>`~~: cluster-wide
  Secrets for the ApplicationSet controller. ~~Previews as gitops files instead of an
  ApplicationSet~~: possible later if a team needs to see preview Applications.
  - Notifications stay off; decided separately (self-service notifications per team namespace
    need a Kubernetes Secret per team, acceptable where a secret cannot be avoided).
- **2026-11-12 — Reusable workflows stay pinned by SHA; the signing identity takes any ref, the commit
  must be on `github-workflows` main.** The org preset pins by digest, and callers follow it. A
  fork's commit is reachable by SHA through the parent repository and would sign as ours, so gitops
  verify checks the Build Signer Digest of every signature on an app artifact against
  `github-workflows` main. octo-sts and Kyverno only see the identity: the gate is verify, which
  every staging and prod change passes. ~~Accept tags only (`@refs/tags/v.+`) behind a tag
  ruleset~~: rejected, it gives up SHA pinning.
- **2026-11-07 — Source repositories release, `gitops` only pins.** Each source repository renders
  and publishes its own signed, content-addressed OCI manifest artifact and keeps its own input lock
  (`Cargo.lock` + `cue.mod` in an app, `pins.json` per cluster in `platform-components`). Its CI
  opens a PR to `gitops` that moves one digest. `gitops` holds the output locks — what runs where.
  Rollback = revert in `gitops`.
  - An app artifact contains the render for every environment; the environment is chosen by
    path. Promotion moves the same digest.
  - Cost accepted: a `platform-kit` change reaches an environment only when each app
    re-releases (Renovate bumps it everywhere).
  - ~~Input and output locks both in `gitops`, render in `gitops` CI~~ — two steps per change and
    render logic split from its source. ~~Rendered YAML committed to git~~. ~~`gitops` polls GHCR
    instead of cross-repo PRs~~.
- **2026-11-07 — `gitops` holds data, renders thin objects, is itself a signed OCI artifact.**
  Version files are pure data (`{version, digest}`, since 2026-12-07 also `artifact` and `git`
  naming the source for readers, checked against the signature); the Flux and Argo CD objects are rendered from
  them by CUE in `gitops`, so a release PR can change a digest and nothing else. On merge to `main`
  the render is pushed as a signed OCI artifact per cluster; Flux pulls it with cosign
  verification. Argo CD has no git access at all.
- **2026-11-07 — Two lanes: Flux for the platform, Argo CD for tenants.** Flux applies platform
  artifacts and the `Application` objects. Argo CD syncs tenant artifacts (OCI by digest) with
  per-team AppProject and sync impersonation. Argo is not used for platform components: it would
  need cluster-admin and can't verify signatures. Argo can't widen its own rights because Flux
  installs it.
- **2026-11-07 — One cluster, one Argo CD, three environments:** `preview` (ephemeral, per PR),
  `staging`, `prod`, as namespaces `<team>-<env>` (`<team>-pr-<n>` for preview). An environment is
  data in `platform-kit`; the design stays cluster- and environment-agnostic. No argocd-agent.
- **2026-11-07 — Promotion by tags.**
  - `preview`: every PR builds a preview artifact (tag `pr-<n>`), signed by a separate workflow
    identity that staging and prod don't accept; an ApplicationSet creates it per open PR.
  - `staging`: a `v*` tag → release → PR in `gitops` → auto-merged after checks. A merge to `main`
    alone deploys nothing.
  - `prod`: a person runs the `promote` workflow **on the tag** → PR moving prod to that version's
    digest → team CODEOWNERS approval.
  - Tags come from release-please (changelog and semver from Conventional Commits).
- **2026-11-07 — GitHub Environments `staging` and `prod` in each app repository, for
  identity, not as a gate.** Deployment rule "tags `v*` only"; the OIDC `sub` carries
  `environment:<env>`, so octo-sts issues the `gitops` token only to that workflow and environment.
  No required reviewers: the gate is the `gitops` PR.
- **2026-11-08 — Onboarding an app: a PR to `platform-terraform`, then self-registration.**
  _Superseded 2026-11-26 by the `catalog` (above): no `apps.json`, no registration PR._
  `apps.json` creates the repository from the template with its properties, environments,
  rulesets and OpenBao roles; the template's `register.yaml` then opens the `gitops` registration PR,
  which the platform approves. Rejected: an always-on onboarding service with a GitHub App
  (that is an IDP), creating repositories by hand (drift, forgotten environments).
- **2026-11-08 — Custom properties in the OIDC token:** `owner-team` and `kind`
  (`app`/`platform`/`docs`), so trust policies check what a repository is, not only its name.
- **2026-11-07 — Cross-repository PRs through octo-sts** (GitHub OIDC → short-lived token for
  `gitops`), trust policies in `gitops/.github/chainguard/`. No stored keys or PATs.
- **2026-11-08 — Public octo-sts, accepted risk.** Its App has broad permissions (including
  organization administration write) and a bot identity shared with every other user; a compromise
  of the service could act on our installed repositories. Acceptable for a homelab showcase: rulesets
  still block pushes to `main` (the App is no bypass actor and can't edit repository rulesets),
  releases need our own workflow identity and a tag on `main`, and the gitops verify checks every
  artifact. Considered: ~~self-hosted octo-sts (Cloud Run + KMS)~~ — the right next step for a real
  org, not worth running here; ~~own App + key in an environment secret~~ — long-lived bearer key;
  ~~Renovate as the promoter~~ — promotion on Renovate's schedule; ~~Kargo~~ — git credential in the
  cluster, no generic OCI subscriptions.
- **2026-11-08 — Artifacts Flux verifies are signed in the publishing repository's own job.**
  `gitops` and `platform-components` sign in a workflow defined in themselves, so the certificate
  subject ends in `@refs/heads/main` and Flux rejects anything published from a branch. A reusable
  workflow puts `github-workflows` in the subject and lets any branch of the caller publish.
- **2026-11-07 — Kargo: not now.** The layout stays compatible with it.

### Platform components

- **2026-11-07 — Platform has clusters, not environments.** Each cluster has its own component set
  and its own pins (`clusters/<c>/pins.json`); versions move between clusters by promotion.
- **2026-11-07 — Upstream charts rendered in CI (variant B), `HelmRelease` only as a listed
  exception (A).** B: `helm template` in CI from typed CUE values; the artifact holds plain objects;
  no Helm in the cluster. A: for charts B can't handle (hooks, `lookup`), the artifact holds a
  `HelmRelease` with the chart pinned by digest; CI still renders the chart for the PR diff, the
  whitelist and Kyverno, without publishing that render, and marks the diff as approximate.
  2026-11-09: Kyverno moved to A (its post-upgrade and pre-delete hooks are needed). The
  `HelmRelease` lives in `flux-system` next to the ServiceAccounts and installs into the
  component's namespace; A is limited to privileged components until component ServiceAccounts get
  rights in `flux-system`.
- **2026-11-09 — Policies before the platform components.** Set order `rbac`, `system`, `policy`,
  `platform`, `tenants`; `policy` holds only the Kyverno policies and the host firewall. With
  `wait: true` a set is ready only when all its components are, so with `policy` after `platform`
  a component waiting for a secret (external-dns at bootstrap) kept the policies out of the
  cluster. ClusterIssuers and Gateways moved to `platform`, next to the operators they need.
- **2026-11-23 — One platform artifact per cluster, a directory per set.**
  `platform-components/<cluster>` holds `<set>/flux` and `<set>/components/<name>` for every set;
  gitops pins one digest (`releases.json`), Flux has one `OCIRepository` `platform-components`, and
  the set Kustomizations (`path: ./<set>/flux`) keep the order. One render means one snapshot: a
  component and its ServiceAccount in `rbac` always arrive together, and a rollback is one revert.
  The cost: every release changes the source of every component Kustomization, so all of them
  reconcile (server-side apply leaves unchanged objects alone); Flux's `ArtifactGenerator` can split
  the source per path if that gets noisy. ~~One artifact per set and cluster~~ (2026-11-07 to
  2026-11-23): it allows holding one set back, which nothing here needs, at the cost of five digests
  that can drift apart.
- **2026-11-24 — Promotion of component versions follows a policy.** `cue cmd promote` (scripts/promote.py)
  moves a pin unless a hold stops it: per component, with reason, since and an optional until, in
  `registry/holds.cue` (every cluster) or `clusters/<c>/holds.cue` (that cluster only), and never
  downgrades (a rollback edits `pins.json`). A new major version, a changed suffix or an
  unparsable version moves only for components named in the run, a major also needs
  `allow_major`: a plain promotion from `latest` had moved PostgreSQL from 18 to 19, which needs a
  data migration. The PR lists what it skipped and why. No soak time. ~~A `freeze` of a whole
  cluster~~ (2026-11-24, replaced the same day): holding single components on one cluster is what
  is needed.
- **2026-11-24 — Promotion to alpha-01 runs and merges by itself.** A change of
  `registry/latest.json` on `main` (a merged Renovate PR) runs Promote to alpha-01, and promote PRs
  auto-merge on green checks unless the run used `allow_major` or `ignore_holds`. alpha-01 is a test
  bench: the policy (holds, no downgrades, majors by name) is the gate and the render checks are the
  review. The gitops release PR that follows is still merged by hand.
- **2026-11-24 — The org's own packages skip Renovate's release-age soak.** `homelab-selfuryon/**`
  (platform-kit, github-workflows, CUE modules) gets `minimumReleaseAge: null` in the shared preset;
  everything else still waits three days. Every repository extends the preset, meta included.
  2026-12-01: platform-kit follows the release waves by tier instead (Paved road, 2026-12-01).
- **2026-11-09 — alpha-01 runs without disk encryption for now.** The node was installed
  before the platform design with Secure Boot off; Talos encrypts a volume only when it creates it,
  so TPM-sealed LUKS2 needs a reinstall with Secure Boot on. Bootstrapped on the existing install
  instead; `talos/patches/encryption.yaml` stays ready (`ENCRYPT=1`). Do the reinstall before
  anything that matters lives on the node (OpenBao data, databases), or back those up first.
- **2026-11-09 — alpha-01's networks are committed.** Private ranges only (an IPv6 ULA prefix and
  the RFC 1918 LAN): they reveal next to nothing and the host firewall needs them in the published
  render. The node's public IPv6 prefix and the install disk's serial stay out of git
  (`.secrets/talos/<cluster>/local.yaml`).
- **2026-11-09 — alpha-01's domain is `homelab.ys7.me`, with private addresses in public DNS.**
  external-dns writes the Gateway's addresses to the Cloudflare zone: an A record with the LAN
  address and an AAAA record with a fixed ULA address of the node (Cilium node IPAM, no NodePorts).
  Anyone can resolve the names, nobody outside can reach them: at home the LAN works directly,
  elsewhere the ULA prefix is routed by NetBird (only the ULA prefix: the LAN range collides with
  other networks). Certificates by DNS-01. ~~Split-horizon DNS through NetBird~~: hides the names,
  but adds an in-cluster DNS server and breaks when the client's NetBird DNS does. The node's SLAAC
  address is derived from its MAC, so the node gets a fixed ULA address for this. No ACME e-mail.
- **2026-11-09 — NetBird routing peer runs in the cluster.** A pod in the platform advertises the
  ULA prefix; NetBird is also the everyday path to the Talos and Kubernetes APIs. Break-glass stays
  the LAN plus the offline bundle (Access).
- **2026-11-07 — Cluster-scoped whitelist per component.** A component declares which
  cluster-scoped kinds and names it may create; tenants may create none. Enforced three times: CI
  check of the render, a per-component ServiceAccount for Flux (RBAC by kind) and an admission
  policy bound to that SA (names and API groups, which RBAC `create` can't restrict).
- **2026-11-07 — Flux without blanket cluster-admin.** One `Kustomization` per component with its own
  `serviceAccountName`; the default SA has no rights. Contains a compromised or broken upstream
  chart and attributes changes in the audit log. Not a defence against a compromised Flux
  controller. Exception: the core components (Flux, Cilium, Kyverno, the bootstrap RBAC set) run
  with cluster-admin, marked `privileged: true` with a reason; their render still goes through the
  whitelist check.
- **2026-11-07 — `*-system` namespaces** for every platform component: only Flux writes there,
  label `homelab-selfuryon.github.io/managed-by: platform`, default-deny plus a per-component
  CiliumNetworkPolicy, PSA `restricted` unless the component is a listed exception. The platform
  team gets view rights plus break-glass, like any other team.
  2026-11-09: Argo CD moved from `argocd` to `argocd-system`, so there is no exception left.
- **2026-11-07 — Kyverno policies live in `platform-components`**, CEL policies
  (`policies.kyverno.io/v1`), Enforce from day one. `gitops` PR checks run the policy version the
  target cluster currently runs.
- **2026-11-07 — Ingress: Envoy Gateway** (Gateway API) rather than Cilium's Gateway: JWT/OIDC, rate
  limits, `BackendTrafficPolicy`. One Gateway per environment in `envoy-gateway-system`, merged
  (`mergeGateways`). Teams only write `HTTPRoute` through `#App`.
- **2026-11-07 — Databases: CloudNativePG**, one cluster per app per environment.
- **2026-11-20 — Metrics: VictoriaMetrics single-node, scraping by itself.** One StatefulSet
  (`victoria-metrics-system`, 90 days, capped at 512 MiB on the one small node) that scrapes the
  kubelets (node and cAdvisor metrics) with its own `promscrape`: no vmagent, no operator, no
  node-exporter (it would need host PID and network). First consumer: OpenCost (showback per team
  and environment, on-prem prices). No UI exposed until human access to web UIs is decided.
  ~~Prometheus SaaS~~: the free tiers keep 14 days (Grafana Cloud) or cover a few hundred series
  (Amazon), too little for monthly cost reports, and it adds a token and egress.
- **2026-12-02 — App metrics: `metrics: true` in `#App`, a port of their own, scraped by
  VictoriaMetrics.**
  - platform-kit renders a container port `metrics` (9090, `METRICS_PORT`) and a network policy
    rule that lets only `victoria-metrics-system` reach it. The Service and the HTTPRoute never
    carry it, so `/metrics` is not public even for a `public` app.
  - VictoriaMetrics discovers pods (`kubernetes_sd`, role `pod`) and keeps those with
    `app.kubernetes.io/managed-by: platform-kit` and a port named `metrics`. Target labels
    `namespace`, `pod`, `app`, `team`, `env`; `honor_labels` off, so an app cannot pass for
    another.
  - The Rust template serves `/metrics` on a second listener: request count and latency per route
    template (unmatched paths are not counted), `app_info` with the version.
  - ~~VictoriaMetrics operator and `VMPodScrape` per app~~: a CRD and an operator for one scrape
    job. ~~`/metrics` on the app port~~: public apps would publish it through the Gateway.
- **2026-12-07 — Kubelet serving certificates from the cluster CA: Talos `serverTLSBootstrap` +
  kubelet-csr-approver.**
  - The kubelet asks for its serving certificate with a CSR (`kubernetes.io/kubelet-serving`)
    instead of signing one itself. kubelet-csr-approver (postfinance) approves it only when the
    node name matches `#Cluster.nodeNamePattern` and every IP is inside `network.nodeCIDRs`; DNS
    names are not resolved (node names are not in DNS), one DNS name at most.
  - metrics-server and VictoriaMetrics verify the kubelet against the cluster CA: no
    `--kubelet-insecure-tls`, no `insecure_skip_verify`.
  - Order on a running cluster: the approver first, then the Talos patch (`apply-config`, no
    reboot); without an approver the kubelet has no serving certificate (logs, exec and metrics
    fail).
  - ~~alex1989hu/kubelet-serving-cert-approver~~: no checks of IPs against the node networks.
    ~~Approving by hand~~: certificates renew every year.

### Secrets

- **2026-11-07 — OpenBao in the cluster from the start; no External Secrets Operator.**
  - Applications get secrets as **files** through the Secrets Store CSI driver with the OpenBao
    provider, authenticated by their own ServiceAccount (Kubernetes auth, in-cluster TokenReview).
    No Kubernetes Secret is created for tenant secrets.
  - OpenBao layout: KV v2 at `kv/`, paths `kv/<team>/<env>/<app>/<key>`; one Kubernetes auth
    role per app and environment, bound to that app's SA in `<team>-<env>`, with a policy
    for its own path only. Platform secrets under `kv/platform/<cluster>/<component>/`.
  - Platform components that insist on a Kubernetes Secret (DNS provider token for external-dns and
    cert-manager) get one through the CSI driver's `secretObjects` sync — allowed only in
    `*-system` namespaces, a listed exception.
  - OpenBao config (auth, mounts, policies, roles) is code in `platform-terraform/openbao`, applied
    by the owner over the private access path.
  - Unseal: static seal (OpenBao ≥ 2.4); the seal key is a Secret created at bootstrap from the
    break-glass bundle, never in git; Talos disk encryption sealed to TPM; an offline copy of the
    key and the recovery keys. Raft snapshots off the cluster.
  - Database credentials: CloudNativePG's generated `<cluster>-app` Secret mounted as a file for
    now (a known exception); OpenBao dynamic Postgres credentials later.
  - ~~Infisical Cloud + ESO~~ — needs a static credential in the cluster (Kubernetes auth would make
    Infisical call our private API server) and an extra moving part. ~~Bitwarden Secrets
    Manager~~, ~~HCP Vault Secrets~~ (end of life), ~~SOPS/Sealed Secrets for app secrets~~ —
    encrypted secrets in public git are still out.

- **2026-11-11 — PostgreSQL: one CloudNativePG `Cluster` per app and environment, in the team's
  namespace, shaped by the platform.** The team only says `database: postgres: {}`; platform-kit
  renders the Cluster (size, storage, no superuser) and Kyverno keeps it that way. Images come from
  the platform's `ClusterImageCatalog` `postgresql`, pinned by digest in platform-components
  (`registry/latest.json`, Renovate), so major upgrades and image choice stay with the platform. The
  operator's own images are the only foreign images allowed in tenant namespaces (`tenantImages` of
  the `cnpg` component). Reasons: preview namespaces need a database per pull request that lives
  and dies with it; one app's load, upgrade or restore does not touch another team; credentials stay
  in the app's namespace (CloudNativePG's Secret). ~~Shared clusters run by the platform, databases
  per app~~ — cross-namespace credentials and network paths, a shared blast radius, and dynamic
  per-PR databases in a cluster the team does not own (`Database` objects must live next to the
  Cluster).
- **2026-11-25 — A PostgreSQL major upgrade runs in three steps, with both majors in the catalog.**
  A catalog holds one image per major, and a tenant `Cluster` asks for the major in platform-kit's
  `#Cluster.postgresMajor`; a catalog without that major stops CloudNativePG from reconciling the
  database (the first try at 18 → 19 was rolled back for this). So: (1) platform-components adds
  the new major to the catalog and keeps the old one as a `postgresql-<major>` pin; (2) a
  platform-kit release raises `postgresMajor`, and as each app takes it CloudNativePG upgrades the
  database in place (`pg_upgrade`); (3) once every app runs the new major, the old pin goes.
  ~~Moving the catalog and the apps in one release~~ — clusters and apps are released separately,
  so one of them always runs ahead.

### Access

- **2026-11-07 — Break-glass independent of the private access network:** offline age-encrypted
  talosconfig and admin kubeconfig (key on a hardware token) + home LAN path; every use logged and
  reviewed.

## Deviations from the security defaults, on purpose

- Argo CD can't verify OCI signatures. The digest pinned in reviewed `gitops` is the integrity
  check; the signature is verified by the `gitops` PR check. Flux keeps cosign verification.
- Flux matches only issuer and subject of the signature; that is enough because the subject names the
  publishing repository and `@refs/heads/main` (see the 2026-11-08 signing decision).
- GHCR packages are public, so Flux and Argo CD pull without credentials.
- CloudNativePG application credentials are a Kubernetes Secret (see Secrets).
- Prod sync is automated with self-heal; the gate is the PR, not a manual sync button (that would
  need human write access to Argo CD for prod).
- The contents of a component's ClusterRoles are not inspected, only their names (whitelist). A
  compromised chart could ship a stronger ClusterRole under a whitelisted name; charts are pinned
  by digest and every render change is a reviewed PR with its diff, which is enough here
  (2026-12-03). ~~A CI diff gate on RBAC rules or a per-component max-rules declaration~~.

## Open

### Delivery

- Preview ApplicationSet uses the `pullRequest` generator without a token (public repositories, 60
  requests/hour, long requeue). Revisit with a GitHub App token from OpenBao if rate-limited.

### Paved road

- What `#App` covers beyond v0 (`port`, `size`, `public`, `database`, `secrets`, `network`,
  `env`): workers, CronJobs, queues.

### Platform

- **Private access: NetBird** (cloud Free: 5 users, 100 machines): routing peer in the cluster
  (decided above). Open: NetBird's operator with its API server proxy (identity-based `kubectl`) on
  top of it. Break-glass never depends on it.
- **Human identity** for web UIs (Argo CD, Grafana, Hubble, OpenBao): GitHub via Dex, Pocket ID,
  Kanidm, or the private network identity only.
- **Observability:** metrics are in place (VictoriaMetrics, 2026-11-20; app metrics 2026-12-02).
  Deferred (2026-12-03), not now: VictoriaLogs + Vector, Grafana (possibly Grafana Cloud as the UI
  only, over the private network), alerting, node-exporter; API audit log shipped where admins
  can't delete it.
- **FinOps:** OpenCost on VictoriaMetrics with on-prem prices (hardware amortization plus power)
  is in place (2026-11-20, placeholder prices; `platform-components/docs/finops.md`). Open: the real
  prices, Kepler for watts per pod (privileged), rightsizing reports (KRR) and scale-to-zero for
  previews.
- **Backups / DR** for etcd, PVs, CloudNativePG (Barman Cloud plugin), OpenBao snapshots; object
  storage (Garage in-cluster vs R2).
- **Public exposure** of the example apps: Cloudflare Tunnel or private-network only.
- **Renovate runner:** Mend-hosted app now; self-hosted CronJob with the App key in OpenBao later.
- **Runners:** GitHub-hosted (fine for public repositories); self-hosted in Kata later.

### Org

- **Terrakube for `platform-terraform`:** plan on the PR, apply on merge, instead of the owner's
  local `tofu apply` with local state. The catalog's PRs stay the same; only who applies changes.
- **2FA requirement:** enable in the UI (not settable via the API).

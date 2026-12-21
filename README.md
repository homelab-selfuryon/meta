# homelab-selfuryon

A worked example of how a small company's **platform team** runs Kubernetes with **CUE** and secure
defaults, and how product teams (Rust only) ship onto it without an internal developer portal and
without Helm charts of their own.

## Guides

- **[GitOps architecture and its security decisions](gitops-architecture.md):** pull-only delivery
  of signed OCI artifacts, who signs what and who checks it, Flux with a ServiceAccount per
  component, headless Argo CD with per-team impersonation, Kyverno as the last fence, tenant
  isolation, bot tokens.
- **[Platform release lifecycle](platform-lifecycle.md):** Renovate → promote → PR checks → signed
  platform artifact → `gitops` → Flux, rollback, the ordering traps of a set-by-set rollout, how the
  tooling stays current.
- **[App release lifecycle](app-lifecycle.md):** onboarding, PR checks and opt-in previews,
  release-please → staging, promote → prod, rollback, what a team sees and controls.

## Reference

- **Delivery flow and the contracts between repositories:** [delivery.md](delivery.md)
- **Decisions and open questions:** [decisions.md](decisions.md)
- **Security baseline:** [security-baseline.md](security-baseline.md)
- **The GitHub org itself:** [org.md](org.md)

## How a change reaches the cluster

Source repositories publish signed OCI artifacts and open a PR in `gitops` that moves a digest.
`gitops` publishes what runs where; the cluster only pulls.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="diagrams/delivery-dark.png">
  <img alt="App repositories and platform-components publish signed OCI artifacts and open PRs to gitops with new digests; the cluster pulls: Flux applies the platform sets and the Argo CD Applications, Argo CD syncs team apps as the team, Kyverno guards admission." src="diagrams/delivery-light.png">
</picture>

Staging PRs merge automatically after checks; prod PRs are opened by hand and approved by the team.
The details are in [delivery.md](delivery.md).

## What the platform gives a product team

A team writes code and one `deploy.cue`. Everything else comes as versioned dependencies, bumped by
Renovate:

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="diagrams/paved-road-dark.png">
  <img alt="An app repository is created from rust-app-template and gets platform-kit, github-workflows and the .github Renovate preset as versioned dependencies; platform-terraform configures the repository, its environments and OpenBao roles." src="diagrams/paved-road-light.png">
</picture>

## Repositories

| Repo                                                            | Owner                                   | What it is                                                                                                                                       |
| --------------------------------------------------------------- | --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| [`meta`](README.md)                                             | platform                                | This documentation.                                                                                                                              |
| [`.github`](dot-github.md)                                      | platform                                | Org profile, default community health files, shared Renovate preset.                                                                             |
| [`platform-terraform`](platform-terraform.md)                   | platform                                | OpenTofu per provider: `github/` (org, repositories, rulesets, teams), `openbao/` (auth, policies, roles). Local state, applied by the owner.    |
| [`github-workflows`](github-workflows.md)                       | platform                                | Reusable workflows: build, sign, render, publish, PR to `gitops`, promote, `gitops` checks. Their identity is the release trust anchor.          |
| [`platform-kit`](platform-kit.md)                               | platform                                | The paved road: CUE module with `#App` and environment definitions, devenv module for Rust apps.                                                 |
| [`platform-components`](platform-components.md)                 | platform                                | Cluster definitions (Talos), platform components, Kyverno policies, team onboarding. Releases one signed artifact per component set and cluster. |
| [`gitops`](gitops.md)                                           | platform; teams own their version files | What runs where: digests per cluster set and per app environment. Rendered to Flux and Argo CD objects, published as a signed OCI artifact.      |
| [`catalog`](catalog.md)                                         | platform; teams own their file          | Teams and apps declared once in CUE; each repository that needs them gets its view of `catalog.json` as a PR.                                    |
| [`rust-app-template`](rust-app-template.md)                     | platform                                | GitHub template for a new app.                                                                                                                   |
| [`notes-api`](notes-api.md)                                     | notes                                   | Example app: REST API with Postgres.                                                                                                             |
| [`notes-stats`](notes-stats.md)                                 | notes                                   | Example app: calls `notes-api` with a projected ServiceAccount token.                                                                            |
| [`homelab-selfuryon.github.io`](homelab-selfuryon.github.io.md) | platform                                | The org's GitHub Pages site: articles about the platform.                                                                                        |

## Stack

| Layer                    | Tools                                                                     |
| ------------------------ | ------------------------------------------------------------------------- |
| Nodes and network        | Talos, Cilium (network policy, host firewall, Hubble)                     |
| Delivery                 | Flux Operator, Argo CD, cosign                                            |
| Admission                | Kyverno (CEL policies)                                                    |
| Ingress and certificates | Envoy Gateway (Gateway API), cert-manager, external-dns                   |
| Data and secrets         | CloudNativePG, local-path provisioner, OpenBao + Secrets Store CSI driver |
| Metrics and cost         | VictoriaMetrics, OpenCost                                                 |
| Code and tooling         | CUE, devenv, Renovate, OpenTofu, octo-sts                                 |

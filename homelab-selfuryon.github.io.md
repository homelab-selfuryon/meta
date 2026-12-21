# homelab-selfuryon.github.io

**Owner:** platform · GitHub: `homelab-selfuryon/homelab-selfuryon.github.io` · Status: **in use**
(2026-12-21)

The org's GitHub Pages site, <https://homelab-selfuryon.github.io>: articles about the platform for
readers outside the org, the narrative that `meta` as a reference does not try to be.

- Jekyll without a theme, only the plugins GitHub Pages allows (feed, SEO tags, sitemap). The
  `Pages` workflow builds it with `actions/jekyll-build-pages` on every PR, checks the internal
  links of the output, and deploys from `main` (Pages build type `workflow`, set in
  `platform-terraform`). The GitHub provider sets Pages only when it creates a repository; this one
  was created before the org allowed public Pages, so they were turned on once through the API
  with the same settings.
- First article (2026-12-21): "A small company's Kubernetes platform, built in public",
  <https://homelab-selfuryon.github.io/posts/kubernetes-platform-in-public/>.
- Posts in `_posts/`; the diagrams are copies of [`diagrams/`](diagrams/), which stays the source.
- An article states facts as of its date and links to the decisions here instead of retelling them.

Related: [meta](README.md), [platform-terraform](platform-terraform.md).

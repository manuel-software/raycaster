// Per-repo settings. Everything else in website/ is the shared template from
// 42-pipeline (templates/docs-fumadocs); keep repo-specific values here.
export const site = {
  name: "cub3D",
  repo: "mlrcbsousa/cub3d",
  branch: "main",
  // label shown as ~/<path> in the header, lowercase like the design system
  path: "cub3d",
  description: "A first-person raycasting engine written from scratch in C with MiniLibX.",
  // GitHub Pages project path; overridden by DOCS_BASE_PATH (empty for a custom domain)
  basePath: process.env.DOCS_BASE_PATH ?? "/cub3d",
  // the browser demo lives at <basePath>/demo/ (web/dist copied in by scripts/sync.mjs)
  demo: true,
  portfolio: "https://manuel.software/projects/cub3d",
  // public URL of the site (for absolute link-preview URLs); no trailing slash
  url: process.env.SITE_URL ?? "https://mlrcbsousa.github.io/cub3d",
  // 1200×630 link-preview card, rendered by web/scripts/og.mjs into docs/assets/
  ogImage: "assets/og.jpg",
  ogAlt: "cub3D: a 3D maze from 1,200 rays",
};

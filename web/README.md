# Raycaster in the browser

TypeScript port of the raycaster, deployed to <https://mlrcbsousa.github.io/raycaster/demo/>.
See [docs/web.md](../docs/web.md) for what matches the C version and what it adds.

```bash
npm ci
npm run build                    # dist/index.html (one file) + dist/version.json
npx playwright test              # needs ../site (run `make docs` in the repo root)
SITE_URL=https://mlrcbsousa.github.io/raycaster/ npx playwright test   # live site
```

`src/assets.gen.ts` is generated from `../assets/maps` and `../assets/walls` on each build.

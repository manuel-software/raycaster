# Development

## Make targets

Run `make help` for this list.

| Command | What it does |
|---------|--------------|
| `make` | Build `./cub3D`. On Linux, clones and builds MiniLibX into `mlx/` first |
| `make run [MAP=…]` | Build, then play `MAP` (default `assets/maps/example.cub`) |
| `make test` | Run the validation tests (no display needed) |
| `make screenshots [MAP=…]` | Render `docs/assets/screenshot.png` and `demo.gif` headless with `mlx-shot` |
| `make docker` / `make docker-shots` | Build and test, or render the images, inside `ghcr.io/mlrcbsousa/minilibx` |
| `make docs` / `make docs-serve` | Build / live-preview this site |
| `make style` | Run `norminette` on `src/`, `include/`, `libft/` |
| `make debug` | Rebuild with `-g -fsanitize=address -DDEBUG_MODE` |
| `make clean` / `fclean` / `re` | Remove objects / everything incl. `mlx/` / rebuild |

## Tests

`test/main.sh` feeds bad arguments and every `assets/maps/invalid_*.cub` to the binary and
checks that each one is rejected with `Error`:

```console
$ make test
Argument errors
  PASS no arguments                     wrong number of arguments
  ...
Invalid maps
  PASS invalid_map_not_closed.cub       Map not closed
  ...
10 passed, 0 failed
```

To add a case, drop a new `invalid_<rule>.cub` in `assets/maps/`. It's picked up
automatically.

## Screenshots and the demo GIF

`scripts/screenshots.sh` runs the real binary on a virtual X server with
[`mlx-shot`](https://github.com/mlrcbsousa/42-pipeline/tree/main/docker/minilibx),
saves `screenshot.png`, then sends a scripted walk (keys) and records `demo.gif`.
The tools ship in the MiniLibX image, so with only Docker installed:

```bash
make docker-shots
```

CI renders both on every push, as a smoke test that the game starts and responds to input, and uploads them as an artifact.

## Docs site

The site is [MkDocs Material](https://squidfunk.github.io/mkdocs-material/), configured in
`mkdocs.yml`, with pages in `docs/`.

```bash
pip install -r docs/requirements.txt
make docs-serve   # http://127.0.0.1:8000, reloads on save
```

## Browser demo and end-to-end tests

The demo lives in `web/` (TypeScript, Node 22). See [Browser demo](web.md).

```bash
make docs   # builds web/ and copies it to site/demo/
make e2e    # Playwright: docs pages and demo, against site/ on :8000
```

To test the live site instead: `cd web && SITE_URL=https://mlrcbsousa.github.io/cub3d/ npx playwright test`.

## CI

| Workflow | Runs on | Steps |
|----------|---------|-------|
| `ci.yml` | every push and PR | build, no-relink check, `make test`, headless render smoke test, norminette |
| `pages.yml` | every push to `main` and every PR | `make docs` (MkDocs + browser demo), Playwright on the built site; on `main`: deploy to Pages, then Playwright on the live site with a version check |

## Git workflow

1. Branch off `main`: `git checkout -b ms/<feature>/<sub-feature>`.
2. Write full, capitalized, present-tense commit messages that say *why*.
3. Open a PR into `main`. CI must be green.

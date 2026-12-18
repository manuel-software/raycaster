# Development

## Make targets

Run `make help` for this list.

| Command | What it does |
|---------|--------------|
| `make` | Build `./cub3D`. On Linux, clones and builds MiniLibX into `mlx/` first |
| `make run [MAP=…]` | Build, then play `MAP` (default `assets/maps/example.cub`) |
| `make test` | Run the validation tests (no display needed) |
| `make screenshot [MAP=…]` | Render `MAP` headless to `docs/assets/screenshot.png` |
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

`scripts/screenshot.sh` starts a virtual X server (Xvfb), opens a map and captures it:

```bash
sudo apt-get install -y xvfb imagemagick xdotool ffmpeg
make screenshot                                                  # PNG
./scripts/screenshot.sh ./cub3D assets/maps/example.cub docs/assets/demo.gif  # walk-through GIF
```

CI runs the PNG version on every push as a smoke test that the game starts and renders.

## Docs site

The site is [MkDocs Material](https://squidfunk.github.io/mkdocs-material/), configured in
`mkdocs.yml`, with pages in `docs/`.

```bash
pip install -r docs/requirements.txt
make docs-serve   # http://127.0.0.1:8000, reloads on save
```

## CI

| Workflow | Runs on | Steps |
|----------|---------|-------|
| `ci.yml` | every push and PR | build, no-relink check, `make test`, headless render smoke test, norminette |
| `docs.yml` | every push and PR touching docs | `mkdocs build --strict`; deploys to GitHub Pages from `main` |

## Git workflow

1. Branch off `main`: `git checkout -b ms/<feature>/<sub-feature>`.
2. Write full, capitalized, present-tense commit messages that say *why*.
3. Open a PR into `main`. CI must be green.

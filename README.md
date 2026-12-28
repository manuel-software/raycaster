<h1 align="center">Raycaster</h1>

<p align="center">
  A first-person raycasting engine written from scratch in C with MiniLibX.<br>
  <a href="https://mlrcbsousa.github.io/raycaster/demo/"><b>Play in the browser</b></a> ·
  <a href="https://mlrcbsousa.github.io/raycaster/demo/#quest=1"><b>Play the quest</b></a> ·
  <a href="https://mlrcbsousa.github.io/raycaster/"><b>Docs site</b></a> ·
  <a href="https://mlrcbsousa.github.io/raycaster/usage/">Usage</a> ·
  <a href="https://mlrcbsousa.github.io/raycaster/architecture/">Architecture</a>
</p>

<p align="center">
  <a href="https://github.com/mlrcbsousa/raycaster/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/mlrcbsousa/raycaster/actions/workflows/ci.yml/badge.svg"></a>
  <a href="https://github.com/mlrcbsousa/raycaster/actions/workflows/pages.yml"><img alt="Docs" src="https://github.com/mlrcbsousa/raycaster/actions/workflows/pages.yml/badge.svg"></a>
  <img alt="C" src="https://img.shields.io/badge/language-C-555">
</p>

<p align="center">
  <img src="docs/assets/demo.gif" alt="Walking through the example map" width="600">
</p>

## Quick start

```bash
# Linux (Debian/Ubuntu)
sudo apt-get install -y gcc make git libx11-dev libxext-dev libbsd-dev
git clone https://github.com/mlrcbsousa/raycaster.git && cd raycaster
make run
```

That's it. `make run` fetches MiniLibX on first use, builds `./raycaster` and opens the example
map. On macOS, install MiniLibX first, then `make run`.

| Key | Action |
|-----|--------|
| `W` `A` `S` `D` | Move and strafe |
| `←` `→` | Turn |
| `ESC` | Quit |

Pick another map with `make run MAP=assets/maps/obvious_walls.cub`.

## Features

- Raycasting renderer: 1,200 rays per frame, 60° FOV, fish-eye correction
- A different texture per wall face (N/S/E/W) and RGB floor and ceiling colors
- Wall collision for movement
- Bonus build (`make run-bonus`): minimap, doors, animated sprites, mouse look, wall sliding
- A strict `.cub` parser with a clear `Error` message for each bad input
- Linux and macOS, no dependencies beyond MiniLibX and X11

## Make targets

| Command | What it does |
|---------|--------------|
| `make` | Build `./raycaster` |
| `make run [MAP=…]` | Build and play a map |
| `make test` | Run the map validation tests (no display needed) |
| `make bonus` / `make run-bonus` | Build or play `./raycaster_bonus` |
| `make test-bonus` | Bonus map checks and headless pixel tests |
| `make screenshots` | Render `docs/assets/screenshot.png` and `demo.gif` headless (needs `mlx-shot`) |
| `make docker` / `make docker-shots` | Build and test, or render the images, inside `ghcr.io/manuel-software/minilibx` (needs only Docker) |
| `make docs-serve` | Preview the docs site locally |
| `make help` | List everything |

## Map format

```text
NO ./assets/walls/wall_north.xpm     textures, one per wall face
SO ./assets/walls/wall_south.xpm
WE ./assets/walls/wall_west.xpm
EA ./assets/walls/wall_east.xpm
F 202,164,114                        floor color
C 135,206,235                        ceiling color

111111
100101                               1 wall, 0 floor
1000N1                               N/S/E/W player start and facing
111111                               must be closed by walls
```

Full rules and every error message are in the [usage guide](docs/usage.md).

## How it works

For each of the 1,200 screen columns, the engine casts a ray from the player, finds the nearest
wall by stepping across horizontal and vertical grid lines, corrects the distance for
fish-eye, and draws a textured wall slice whose height shrinks with distance. The
[architecture page](docs/architecture.md) walks through the flow and every source file.

## Project layout

```text
src/        engine: parsing, raycasting, drawing, input
include/    headers (raycaster.h, ft_mlx.h key codes, point/vector)
libft/      shared C library ([c-stdlib](https://github.com/mlrcbsousa/c-stdlib)), pinned in libft.lock
assets/     maps (.cub, incl. invalid_* test fixtures) and XPM textures
test/       validation test runner
scripts/    headless screenshots + demo GIF (mlx-shot)
docs/       docs pages (.mdx) and images
website/    docs site (Fumadocs, manuel.software design system)
```

## Resources

- [Ray-Casting Tutorial (F. Permadi)](https://permadi.com/1996/05/ray-casting-tutorial-2/)
- [Make Your Own Raycaster (3DSage)](https://www.youtube.com/watch?v=gYRrGTC7GtA)
- [MiniLibX docs](https://harm-smits.github.io/42docs/libs/minilibx.html)

A personal learning project by [msousa](https://github.com/mlrcbsousa) and [josantos](https://github.com/J0Santos).

## AI usage

An AI assistant helped with the docs, the tests, the browser demo and the explanations in this repo.

# Usage

## Install and run

=== "Linux (Debian / Ubuntu)"

    ```bash
    sudo apt-get install -y gcc make git libx11-dev libxext-dev libbsd-dev
    make run
    ```

    MiniLibX is cloned into `mlx/` (pinned commit) and built the first time you run `make`.

=== "macOS"

    ```bash
    make run
    ```

    Expects MiniLibX to be installed where the linker finds `-lmlx`
    (the 42 school machines already have it).

`make run` builds `./cub3D` and opens the example map. To pick a map:

```bash
make run MAP=assets/maps/obvious_walls.cub
# or, once built
./cub3D assets/maps/cube.cub
```

The window is **1200 × 800** with a **60°** field of view.

## Controls

| Key | Action |
|-----|--------|
| ++w++ / ++s++ | Move forward / backward |
| ++a++ / ++d++ | Strafe left / right |
| ++arrow-left++ / ++arrow-right++ | Turn left / right |
| ++esc++ or the window close button | Quit |

Movement checks the destination cell first, so you can't walk through walls.

## The `.cub` map format

A `.cub` file has two parts, in this order: **six elements**, then **the map**.

```text title="assets/maps/cube.cub"
NO ./assets/walls/wall_north.xpm
WE ./assets/walls/wall_west.xpm
SO ./assets/walls/wall_south.xpm
EA ./assets/walls/wall_east.xpm

F 202,164,114
C 135,206,235

1111111111111111111111111
1000000000110000000000001
1011000001110000000N00001
1001000000000000000000001
1111111111111111111111111
```

### Elements

| Id | Value | Meaning |
|----|-------|---------|
| `NO` | path to `.xpm` | Texture of walls facing north |
| `SO` | path to `.xpm` | Texture of walls facing south |
| `WE` | path to `.xpm` | Texture of walls facing west |
| `EA` | path to `.xpm` | Texture of walls facing east |
| `F`  | `R,G,B` (0–255) | Floor color |
| `C`  | `R,G,B` (0–255) | Ceiling color |

All six are required, each exactly once, in any order. Blank lines between them are fine.
Texture paths are relative to the directory you run `cub3D` from (the repo root).

### Map

| Char | Meaning |
|------|---------|
| `1` | Wall |
| `0` | Empty floor |
| `N` `S` `E` `W` | Player start, facing that direction |
| space / tab | Void (outside the map) |

Rules:

- Exactly **one** player start.
- The map must be **closed**: no floor cell may touch the void or the edge of the file.
- Rows can have different lengths, so irregular shapes work.

!!! tip "Try the bundled maps"
    `assets/maps/` has three playable maps (`example`, `cube`, `obvious_walls`) and one
    broken map per validation rule (`invalid_*.cub`), which double as test fixtures.

## Errors

On bad input cub3D prints `Error`, then a reason on the next line, to stderr and exits
before opening a window.

| Input | Message | Exit code |
|-------|---------|-----------|
| No map, or more than one argument | `wrong number of arguments` + usage | 1 |
| File doesn't exist | `<path>: No such file or directory` + usage | 1 |
| Not a `.cub` file | `<path>: file argument must be in *.cub format` + usage | 1 |
| Empty file, or elements missing | `Invalid cubfile` | 1 |
| Unknown element id | `invalid game element` | 1 |
| Texture line without exactly one path | `Wall element must have 2 parts` | 1 |
| Same texture id twice | `Multiple same wall elements` | 1 |
| Texture not `.xpm` / not readable | `Wall file must be .xpm` / `invalid .xpm file` | 1 |
| Color line without exactly one value | `Color element must have 2 parts` | 1 |
| Same color id twice | `Multiple same color elements` | 1 |
| Color not three values in 0–255 | `Invalid RGB code` | 1 |
| No player | `map missing one player` | 1 |
| Two or more players | `Multiple players are not allowed` | 1 |
| Map open to the void | `Map not closed` | 1 |
| No X display (`DISPLAY` unset) | `cannot open display (is DISPLAY set?)` | 1 |

`make test` checks both the message and the non-zero exit code for every row.

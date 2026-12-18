---
hide:
  - navigation
---

# cub3D

**A first-person raycasting engine written from scratch in C**, in the style of early-90s
shooters. No OpenGL, no game engine: every pixel of every frame is computed by casting
1,200 rays through a 2D grid map.

![Walking through the example map](assets/demo.gif){ width="600" }

[Play it in the browser](demo/){ .md-button .md-button--primary }

## Quick start

=== "Linux"

    ```bash
    sudo apt-get install -y gcc make git libx11-dev libxext-dev libbsd-dev
    git clone https://github.com/mlrcbsousa/cub3d.git && cd cub3d
    make run
    ```

=== "macOS"

    ```bash
    # MiniLibX must be installed (e.g. the 42 school version in /usr/local/lib)
    git clone https://github.com/mlrcbsousa/cub3d.git && cd cub3d
    make run
    ```

`make run` downloads MiniLibX on first use (Linux), builds `./cub3D` and opens
`assets/maps/example.cub`. Play another map with `make run MAP=assets/maps/cube.cub`.

Move with ++w++ ++a++ ++s++ ++d++, turn with ++arrow-left++ ++arrow-right++, quit with ++esc++.

## What's inside

<div class="grid cards" markdown>

-   **Raycasting renderer**

    One ray per screen column, grid-line intersection hits, fish-eye correction and
    per-face wall textures. See [Architecture](architecture.md).

-   **Strict `.cub` parser**

    Six scene elements plus a map that must be closed by walls. Every bad input
    exits with a clear `Error` message. See [Usage](usage.md).

-   **One-command workflow**

    `make run`, `make test`, `make screenshot`, `make docs`. CI builds and tests
    every push. See [Development](development.md).

</div>

![Per-direction wall textures](assets/textures.png){ width="600" }
*Each wall face (north, south, east, west) gets its own texture: `assets/maps/obvious_walls.cub`.*

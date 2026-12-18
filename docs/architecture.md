# Architecture

cub3D is one C binary with no runtime dependencies beyond X11 (or Cocoa on macOS) and
MiniLibX. Think of it like a flip-book: the parser draws the map once, and after that every
keypress just asks the renderer to redraw the page from the player's new spot.

## Program flow

```mermaid
flowchart TD
    A[main] --> B["parse()<br/>read .cub: elements + map lines"]
    B --> C["settings_init()<br/>build char** map, check it is closed"]
    C --> D["player_init()<br/>start position and angle"]
    D --> E["mlx_init + mlx_new_window<br/>1200 × 800"]
    E --> F["set_image() + walls_create()<br/>frame buffer + 4 XPM textures"]
    F --> G["draw()"]
    G --> H((mlx_loop))
    H -- key press --> I["key_hook()<br/>move() or rotate()"]
    I --> G
    H -- ESC / close --> J["close_app()<br/>free and exit"]
```

Any parse or validation failure exits through `parse_exit()` before a window exists, which
is why the tests can run without a display.

## Rendering a frame

`draw()` calls `raycast()`, which fills an off-screen image, then pushes it to the window in
one `mlx_put_image_to_window` call.

```mermaid
flowchart LR
    R["for each column i in 0..1199"] --> H["distance to next<br/>horizontal grid line hit"]
    R --> V["distance to next<br/>vertical grid line hit"]
    H --> M["shorter one wins"]
    V --> M
    M --> W["which face? N/S if horizontal,<br/>E/W if vertical"]
    W --> FB["fish-eye correction:<br/>length × cos(player − ray)"]
    FB --> L["draw_line(): ceiling,<br/>textured wall, floor"]
```

Key numbers (from `include/cub3d.h`):

| Constant | Value | Meaning |
|----------|-------|---------|
| `WIDTH` × `HEIGHT` | 1200 × 800 | Window and frame buffer size |
| `SIZE` | 64 | World units per map cell (and texture size) |
| `DR` | 0.000873 rad | Angle between two rays, so FOV = 1200 × DR ≈ 60° |
| `MOVE` | 5 | World units per step |

Wall height on screen is `SIZE × HEIGHT / distance`. The texture column comes from where the
ray hit inside the cell (`hit % 64`), and the texture row from the pixel's position along the
wall slice.

## Source map

| Area | Files | What it does |
|------|-------|--------------|
| Entry | `main.c` | Wires up the phases above |
| Parsing | `parse.c`, `parse_1.c`, `parse_2.c` | Reads the file line by line, dispatches element vs. map lines |
| Elements | `elements.c`, `elements_1.c` | Parses `NO/SO/WE/EA` paths and `F/C` colors |
| Map | `maplines.c`, `maplines_1.c`, `map.c`, `map_1.c` | Collects map rows into a linked list, then a `char **` grid |
| Validation | `validation.c` | CLI args, closed-map check, bounds and wall checks for movement |
| Settings | `settings.c` | Turns the parser result into runtime `t_settings` |
| Player | `player.c`, `move.c` | Start position and angle; W/A/S/D with wall collision |
| Raycasting | `raycast.c`, `raycast_1.c` | Ray lengths, wall face, fish-eye correction |
| Drawing | `draw.c`, `draw_1.c`, `image.c` | Pixel writes, texture sampling, image and XPM loading |
| Input | `hooks.c` | Key and close-window hooks |
| Math | `point.c`, `vector.c` | Small 2D point/vector helpers |
| Debug | `test.c`, `helpers.c` | `print_*` dumps for development; error and usage output |

Headers live in `include/` (`cub3d.h` for the app, `ft_mlx.h` for key codes per platform,
`ft_point.h`, `ft_vector.h`). `libft/` is the author's own C standard library, built as a
static archive.

## Main types

| Type | Holds |
|------|-------|
| `t_app` | Everything: MiniLibX handles, image, parser, settings, player |
| `t_parser` | Temporary parse state: texture paths, colors, map lines, `has_player` |
| `t_settings` | Runtime scene: `map`, its `width`/`height`, loaded wall images, colors |
| `t_player` | Position `p` (world units) and view `angle` (radians) |
| `t_ray` | One column's ray: `angle`, `length`, wall face, projected `height` |
| `t_wall` | Enum `WALL_NORTH`, `WALL_SOUTH`, `WALL_EAST`, `WALL_WEST` |

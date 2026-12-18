# Browser demo

[Open the demo](../demo/){ .md-button .md-button--primary }

![The browser demo on the example map, with the minimap](assets/web-demo.png)

The browser version in [`web/`](https://github.com/mlrcbsousa/cub3d/tree/main/web) is a TypeScript port of the raycaster. It reads the repo's real `.cub` maps and `.xpm` wall textures at build time, and draws every frame into a 1200×800 canvas buffer, just like the C version draws into a MiniLibX image.

## Matches the C version

- The same constants: 64-unit tiles, 1,200 rays, `DR` between rays (a 60° field of view).
- The same grid walk from `raycast.c`: horizontal and vertical grid lines are checked separately and the closer hit wins.
- The same face rules (`get_ray_wall`), texture column (`hit % 64`), fish-bowl correction and wall height (`SIZE * HEIGHT / length`).
- The same `.cub` rules: four textures, floor and ceiling colours, one player, a closed map, a tab counts as four spaces.
- The same start: the player stands in the middle of the start tile, facing the direction its letter names.

A frame of the example map matches the C screenshot pixel for pixel, apart from the overlays.

## Adds

| Key | Action |
| --- | --- |
| `W` `A` `S` `D` | Walk and strafe, smoothly, sliding along walls |
| `Shift` | Run |
| `←` `→` or the mouse | Turn (click the view to capture the mouse, `Esc` to release) |
| Drag | On touch screens: sideways to turn, up or down to walk |
| `1` `2` `3` | Switch map (the address bar keeps it) |
| `m` | Minimap with the rays drawn |
| `f` | Distance shading |
| `p` | Save a PNG |
| `v` | Start or stop a video recording (MP4 or WebM) |
| `r` | Back to the start |

Drop your own `.cub` file (and its `.xpm` textures) on the page to play it. An invalid map shows an `Error` message, as the C binary does.

## Build and test

```bash
make web    # or: cd web && npm ci && npm run build
make docs   # docs + demo into site/, demo at site/demo/
make e2e    # Playwright tests against site/
```

The build type-checks with `tsc --strict`, bundles with esbuild and inlines everything into one HTML file. It stamps the build with `git describe`, shown in the Controls panel and in `demo/version.json`.

Playwright tests cover the docs pages and the demo: it draws walls, walking and turning work, walls stop you, maps switch, invalid maps show an error, and a snapshot downloads. CI runs them on every pull request against the built site. After each deploy it runs them again against the live site and checks that the live build is the commit that was deployed.

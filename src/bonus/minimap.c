/* ************************************************************************** */
/*                                                                            */
/*                                                        :::      ::::::::   */
/*   minimap.c                                          :+:      :+:    :+:   */
/*                                                    +:+ +:+         +:+     */
/*   By: msousa <mlrcbsousa@gmail.com>              +#+  +:+       +#+        */
/*                                                +#+#+#+#+#+   +#+           */
/*   Created: 2026/12/18 22:40:00 by msousa            #+#    #+#             */
/*   Updated: 2026/12/18 22:40:00 by msousa           ###   ########.fr       */
/*                                                                            */
/* ************************************************************************** */

#include "cub3d.h"

static int	cell_color(char c)
{
	if (c == MAP_WALL)
		return (0xDDDDDD);
	if (c == MAP_DOOR)
		return (0xC06A20);
	if (c == MAP_DOOR_OPEN)
		return (0x5A3A1A);
	if (c == MAP_SPRITE)
		return (0xFFC83D);
	if (c == MAP_SPACE)
		return (0x000000);
	return (0x2A2A2A);
}

static void	fill(t_app *self, int x, int y, int color)
{
	int	i;
	int	j;

	j = 0;
	while (j < MINI_TILE - 1)
	{
		i = 0;
		while (i < MINI_TILE - 1)
		{
			my_mlx_pixel_put(self->img, x + i, y + j, color);
			i++;
		}
		j++;
	}
}

static void	draw_player(t_app *self, int cx, int cy)
{
	int	i;

	i = -2;
	while (i <= 2)
	{
		my_mlx_pixel_put(self->img, cx + i, cy, 0xFF3B3B);
		my_mlx_pixel_put(self->img, cx, cy + i, 0xFF3B3B);
		i++;
	}
	i = 3;
	while (i < 14)
	{
		my_mlx_pixel_put(self->img, cx + (int)(cos(self->player->angle) * i),
			cy + (int)(sin(self->player->angle) * i), 0xFF3B3B);
		i++;
	}
}

static void	draw_row(t_app *self, int px, int py, int j)
{
	int			i;
	t_settings	*s;

	s = self->settings;
	i = -MINI_RADIUS;
	while (i <= MINI_RADIUS)
	{
		if (px + i >= 0 && py + j >= 0 && px + i < s->width
			&& py + j < s->height)
			fill(self, MINI_TILE * (i + MINI_RADIUS + 1),
				MINI_TILE * (j + MINI_RADIUS + 1),
				cell_color(s->map[px + i][py + j]));
		i++;
	}
}

// A square window of the map around the player, MINI_RADIUS cells each way,
// drawn in the top-left corner.
void	minimap_draw(t_app *self)
{
	int	j;
	int	px;
	int	py;

	px = (int)self->player->p.x >> BITS;
	py = (int)self->player->p.y >> BITS;
	j = -MINI_RADIUS;
	while (j <= MINI_RADIUS)
		draw_row(self, px, py, j++);
	draw_player(self, MINI_TILE * (MINI_RADIUS + 1) + (((int)self->player->p.x
				% SIZE) * MINI_TILE) / SIZE, MINI_TILE * (MINI_RADIUS + 1)
		+ (((int)self->player->p.y % SIZE) * MINI_TILE) / SIZE);
}

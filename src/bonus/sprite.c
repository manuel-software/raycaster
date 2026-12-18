/* ************************************************************************** */
/*                                                                            */
/*                                                        :::      ::::::::   */
/*   sprite.c                                           :+:      :+:    :+:   */
/*                                                    +:+ +:+         +:+     */
/*   By: msousa <mlrcbsousa@gmail.com>              +#+  +:+       +#+        */
/*                                                +#+#+#+#+#+   +#+           */
/*   Created: 2026/12/18 22:40:00 by msousa            #+#    #+#             */
/*   Updated: 2026/12/18 22:40:00 by msousa           ###   ########.fr       */
/*                                                                            */
/* ************************************************************************** */

#include "cub3d.h"

static t_bool	add_sprite(t_app *self, int i, int j)
{
	if (self->settings->map[i][j] == MAP_SPRITE
		&& self->n_sprites < MAX_SPRITES)
	{
		self->sprites[self->n_sprites] = point((i << BITS) + SIZE / 2,
				(j << BITS) + SIZE / 2);
		self->n_sprites++;
	}
	return (FALSE);
}

void	sprites_collect(t_app *self)
{
	self->n_sprites = 0;
	map_loop(self, add_sprite);
}

static double	dist2(t_app *self, t_point s)
{
	double	dx;
	double	dy;

	dx = s.x - self->player->p.x;
	dy = s.y - self->player->p.y;
	return (dx * dx + dy * dy);
}

// Painter's order: farthest sprite first, so nearer ones draw over it.
static void	sort_far_to_near(t_app *self)
{
	int		i;
	int		j;
	t_point	tmp;

	i = 1;
	while (i < self->n_sprites)
	{
		j = i;
		while (j > 0 && dist2(self, self->sprites[j - 1])
			< dist2(self, self->sprites[j]))
		{
			tmp = self->sprites[j];
			self->sprites[j] = self->sprites[j - 1];
			self->sprites[j - 1] = tmp;
			j--;
		}
		i++;
	}
}

// Project each sprite: its angle from the view direction gives the screen
// column, its perpendicular distance gives the size, and the wall depth
// buffer hides the columns behind walls.
void	sprites_draw(t_app *self)
{
	int		k;
	double	a;
	double	d;
	t_point	rel;

	sort_far_to_near(self);
	k = 0;
	while (k < self->n_sprites)
	{
		rel = point_subtract(self->sprites[k], self->player->p);
		a = atan2(rel.y, rel.x) - self->player->angle;
		while (a > PI)
			a -= 2 * PI;
		while (a < -PI)
			a += 2 * PI;
		d = sqrt(dist2(self, self->sprites[k])) * cos(a);
		if (fabs(a) < 0.75 && d > 4)
			sprite_columns(self, point(WIDTH2 + a / DR, HEIGHT2), d,
				(int)((SIZE * HEIGHT) / d));
		k++;
	}
}

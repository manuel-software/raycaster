/* ************************************************************************** */
/*                                                                            */
/*                                                        :::      ::::::::   */
/*   door.c                                             :+:      :+:    :+:   */
/*                                                    +:+ +:+         +:+     */
/*   By: msousa <mlrcbsousa@gmail.com>              +#+  +:+       +#+        */
/*                                                +#+#+#+#+#+   +#+           */
/*   Created: 2026/12/18 22:40:00 by msousa            #+#    #+#             */
/*   Updated: 2026/12/18 22:40:00 by msousa           ###   ########.fr       */
/*                                                                            */
/* ************************************************************************** */

#include "cub3d.h"

t_bool	is_blocking(char c)
{
	return (c == MAP_WALL || c == MAP_DOOR);
}

// The wall face a ray hit, or a door face when the cell just past the hit
// point is a closed door (WALL_DOOR_SIDE on east/west faces).
t_wall	ray_hit_wall(t_app *self, t_ray ray, t_wall wall)
{
	t_point	hit;
	int		x;
	int		y;

	if (!BONUS)
		return (wall);
	hit = point(self->player->p.x + cos(ray.angle) * (ray.length + 0.5),
			self->player->p.y + sin(ray.angle) * (ray.length + 0.5));
	x = (int)hit.x >> BITS;
	y = (int)hit.y >> BITS;
	if (x < 0 || y < 0 || x >= self->settings->width
		|| y >= self->settings->height
		|| self->settings->map[x][y] != MAP_DOOR)
		return (wall);
	if (wall == WALL_EAST || wall == WALL_WEST)
		return (WALL_DOOR_SIDE);
	return (WALL_DOOR);
}

// Space or E opens the closed door in front of the player, or closes the
// open one, unless the player stands in its doorway.
void	door_toggle(t_app *self)
{
	t_point	front;
	int		x;
	int		y;
	char	*cell;

	front = point(self->player->p.x + cos(self->player->angle) * SIZE,
			self->player->p.y + sin(self->player->angle) * SIZE);
	x = (int)front.x >> BITS;
	y = (int)front.y >> BITS;
	if (x < 0 || y < 0 || x >= self->settings->width
		|| y >= self->settings->height)
		return ;
	cell = &self->settings->map[x][y];
	if (*cell == MAP_DOOR)
		*cell = MAP_DOOR_OPEN;
	else if (*cell == MAP_DOOR_OPEN
		&& ((int)self->player->p.x >> BITS != x
			|| (int)self->player->p.y >> BITS != y))
		*cell = MAP_DOOR;
	draw(self);
}

static t_bool	is_free(t_app *self, double x, double y)
{
	return (is_element_bounded_and_not_wall(self->settings, point(x, y)));
}

// Mandatory: move only if the destination is free. Bonus: keep MARGIN
// pixels from walls and slide along them by trying each axis on its own.
void	player_try_move(t_app *self, t_point to)
{
	t_point	*p;
	double	mx;
	double	my;

	p = &self->player->p;
	if (!BONUS)
	{
		if (is_free(self, to.x, to.y))
			*p = to;
		return ;
	}
	mx = MARGIN;
	if (to.x < p->x)
		mx = -MARGIN;
	my = MARGIN;
	if (to.y < p->y)
		my = -MARGIN;
	if (is_free(self, to.x + mx, p->y) && is_free(self, to.x, p->y))
		p->x = to.x;
	if (is_free(self, p->x, to.y + my) && is_free(self, p->x, to.y))
		p->y = to.y;
}

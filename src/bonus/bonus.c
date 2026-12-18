/* ************************************************************************** */
/*                                                                            */
/*                                                        :::      ::::::::   */
/*   bonus.c                                            :+:      :+:    :+:   */
/*                                                    +:+ +:+         +:+     */
/*   By: msousa <mlrcbsousa@gmail.com>              +#+  +:+       +#+        */
/*                                                +#+#+#+#+#+   +#+           */
/*   Created: 2026/12/18 22:40:00 by msousa            #+#    #+#             */
/*   Updated: 2026/12/18 22:40:00 by msousa           ###   ########.fr       */
/*                                                                            */
/* ************************************************************************** */

#include "cub3d.h"

// Bonus part: textures for the door and the animated sprite, mouse look and
// a loop hook that animates sprites. Mandatory builds (BONUS 0) skip it.
void	bonus_init(t_app *self)
{
	char	path[64];
	int		i;

	self->mouse_x = -1;
	if (!BONUS)
		return ;
	self->door = texture_create(self, "assets/bonus/door.xpm");
	i = 0;
	while (i < SPRITE_FRAMES)
	{
		ft_strlcpy(path, "assets/bonus/sprite_0.xpm", sizeof(path));
		path[20] = '0' + i;
		self->sprite[i] = texture_create(self, path);
		i++;
	}
	sprites_collect(self);
	mlx_hook(self->mlx_window, ON_MOUSEMOVE, 1L << 6, mouse_hook, self);
	mlx_loop_hook(self->mlx, bonus_loop, self);
}

void	bonus_destroy(t_app *self)
{
	int	i;

	if (self->door)
	{
		mlx_destroy_image(self->mlx, self->door->img);
		free(self->door);
		self->door = NULL;
	}
	i = 0;
	while (i < SPRITE_FRAMES)
	{
		if (self->sprite[i])
		{
			mlx_destroy_image(self->mlx, self->sprite[i]->img);
			free(self->sprite[i]);
			self->sprite[i] = NULL;
		}
		i++;
	}
}

void	bonus_frame(t_app *self)
{
	sprites_draw(self);
	minimap_draw(self);
}

// Rotate with the mouse: the horizontal distance since the last event turns
// the view. The first event only records the position.
int	mouse_hook(int x, int y, t_app *self)
{
	(void)y;
	if (self->mouse_x >= 0 && x != self->mouse_x)
	{
		self->player->angle = trim(self->player->angle
				+ (x - self->mouse_x) * MOUSE_SPEED);
		draw(self);
	}
	self->mouse_x = x;
	return (0);
}

// Called by MiniLibX whenever it is idle: redraw, and advance the sprite
// animation one frame every few redraws.
int	bonus_loop(t_app *self)
{
	if (self->n_sprites == 0)
		return (0);
	self->tick++;
	if (self->tick % 12 == 0)
		self->frame = (self->frame + 1) % SPRITE_FRAMES;
	draw(self);
	return (0);
}

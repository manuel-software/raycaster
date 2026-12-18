/* ************************************************************************** */
/*                                                                            */
/*                                                        :::      ::::::::   */
/*   sprite_1.c                                         :+:      :+:    :+:   */
/*                                                    +:+ +:+         +:+     */
/*   By: msousa <mlrcbsousa@gmail.com>              +#+  +:+       +#+        */
/*                                                +#+#+#+#+#+   +#+           */
/*   Created: 2026/12/18 22:40:00 by msousa            #+#    #+#             */
/*   Updated: 2026/12/18 22:40:00 by msousa           ###   ########.fr       */
/*                                                                            */
/* ************************************************************************** */

#include "cub3d.h"

static void	sprite_column(t_app *self, int col, int tx, t_point box)
{
	int				row;
	int				y;
	unsigned int	color;
	t_image			*tex;

	tex = self->sprite[self->frame];
	row = 0;
	while (row < (int)box.y)
	{
		y = (int)box.x + row;
		if (y >= 0 && y < HEIGHT)
		{
			color = *(unsigned int *)(tex->addr + (row * SIZE / (int)box.y)
					* tex->line_length + tx * (tex->bits_per_pixel / 8));
			if ((color & 0xFFFFFF) != KEY_COLOR)
				my_mlx_pixel_put(self->img, col, y, color);
		}
		row++;
	}
}

// Draw a sprite of `size` pixels centred on screen.x, column by column,
// skipping columns where a wall is nearer than the sprite.
void	sprite_columns(t_app *self, t_point screen, double perp, int size)
{
	int	start;
	int	col;

	if (size <= 0)
		return ;
	start = (int)screen.x - size / 2;
	col = start;
	if (col < 0)
		col = 0;
	while (col < start + size && col < WIDTH)
	{
		if (perp < self->zbuf[col])
			sprite_column(self, col, ((col - start) * SIZE) / size,
				point((int)screen.y - size / 2, size));
		col++;
	}
}

t_image	*texture_create(t_app *self, char *path)
{
	t_image	*img;

	img = wall_create(self, path);
	if (img->width != SIZE || img->height != SIZE)
	{
		ft_putendl_fd("Error\nBonus textures must be 64x64", STDERR_FILENO);
		close_app(self);
	}
	return (img);
}

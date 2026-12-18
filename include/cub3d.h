/* ************************************************************************** */
/*                                                                            */
/*                                                        :::      ::::::::   */
/*   cub3d.h                                            :+:      :+:    :+:   */
/*                                                    +:+ +:+         +:+     */
/*   By: msousa <mlrcbsousa@gmail.com>              +#+  +:+       +#+        */
/*                                                +#+#+#+#+#+   +#+           */
/*   Created: 2021/10/29 15:16:34 by msousa            #+#    #+#             */
/*   Updated: 2022/05/12 02:21:24 by msousa           ###   ########.fr       */
/*                                                                            */
/* ************************************************************************** */

#ifndef CUB3D_H
# define CUB3D_H

# include <errno.h>
# include <stdio.h>
# include <fcntl.h>
# include <math.h>

# include "libft.h"
# include "ft_mlx.h"
# include "ft_point.h"
# include "ft_vector.h"

/* Constants */
# define SPACE ' '
# define COMMA ','
# ifndef BONUS
#  define BONUS 0
# endif
# if BONUS
#  define ELEMENTS_MAP " \t01NSWED2"
# else
#  define ELEMENTS_MAP " \t01NSWE"
# endif
# define ELEMENTS_PLAYER "NSEW"
# define ELEMENT_NORTH "NO"
# define ELEMENT_SOUTH "SO"
# define ELEMENT_EAST "EA"
# define ELEMENT_WEST "WE"
# define ELEMENT_FLOOR "F"
# define ELEMENT_CEILING "C"

# define WIDTH	1200
# define WIDTH2	600
# define HEIGHT 800
# define HEIGHT2 400
# define SIZE 64
# define BITS 6 // x 64 same as << BITS, / 64 same as >> BITS
# define MOVE 5
# define WALLS 4
# define PI 3.14159265359
# define DR 0.00087266666
# define BIG_LENGTH 1000000
# define SPRITE_FRAMES 4
# define MAX_SPRITES 64
# define MINI_TILE 10
# define MINI_RADIUS 9
# define MOUSE_SPEED 0.004
# define MARGIN 12
# define KEY_COLOR 0xFF00FF

/* Types */
typedef struct s_app		t_app;
typedef struct s_parser		t_parser;
typedef struct s_line		t_line;
typedef struct s_element	t_element;
typedef struct s_settings	t_settings;
typedef struct s_player		t_player;
typedef struct s_ray		t_ray;
typedef enum e_wall			t_wall;

/* Enums */
enum e_map
{
	MAP_NORTH = 'N',
	MAP_SOUTH = 'S',
	MAP_EAST = 'E',
	MAP_WEST = 'W',
	MAP_WALL = '1',
	MAP_SPACE = ' ',
	MAP_TAB = '\t',
	MAP_FLOOR = '0',
	MAP_DOOR = 'D',
	MAP_DOOR_OPEN = 'O',
	MAP_SPRITE = '2',
};

enum e_wall
{
	WALL_NULL = -1,
	WALL_NORTH,
	WALL_SOUTH,
	WALL_EAST,
	WALL_WEST,
	WALL_DOOR,
	WALL_DOOR_SIDE,
};

/* Structs */
struct	s_app
{
	t_image		*img;
	void		*mlx_window;
	void		*mlx;
	t_parser	*parser;
	t_settings	*settings;
	t_player	*player;
	double		zbuf[WIDTH];
	t_image		*door;
	t_image		*sprite[SPRITE_FRAMES];
	t_point		sprites[MAX_SPRITES];
	int			n_sprites;
	int			frame;
	int			tick;
	int			mouse_x;
};

// Following the single responsibility principle SRP
// struct for parse part of program, once passed turned into t_settings in t_app
struct s_parser
{
	char	*wall_north;
	char	*wall_south;
	char	*wall_east;
	char	*wall_west;
	int		color_floor;
	int		color_ceiling;
	t_line	*maplines;
	char	**parts;
	char	*line;
	t_bool	has_player;
};

struct s_element
{
	char		type;
	t_element	*next;
};

struct s_line
{
	t_element	*head;
	int			n_elements;
	t_line		*next;
};

struct s_settings
{
	char	*paths[WALLS];
	t_image	*walls[WALLS];
	int		color_floor;
	int		color_ceiling;
	int		width;
	int		height;
	char	**map;
};

struct s_player
{
	double		angle;
	t_point		p;
};

struct s_ray
{
	double		angle;
	double		length;
	int			height;
	t_point		p;
	t_wall		wall;
};

/* Functions */

/* validation */
t_bool		is_empty_line(char *line);
t_bool		is_valid_rgb(char **colors);
void		usage(void);

/* parse */
void		parse(t_app *self, char *cubfile);
t_parser	*parser_create(void);
void		set_elements(char *line, t_parser *parser);
void		parse_exit(t_parser *parser, char *error);
void		parser_destroy(t_parser *parser);
t_bool		could_be_game_color(char *line);
t_bool		could_be_game_wall(char *line);
t_bool		could_be_game_mapline(char *line);
void		set_game_mapline(char *line, t_parser *parser);
void		set_game_wall(char *line, t_parser *parser);
void		set_game_color(char *line, t_parser *parser);

/* elements */
t_element	*elements_new(char type);
void		elements_addback(t_element **elements, t_element *new);
void		elements_convert_tab(t_element **elements);
t_element	*elements_create(char *line);
int			elements_size(t_element *elements);
t_bool		is_element_bounded_and_wall(t_settings *s, t_point p);
t_bool		is_element_bounded_and_not_wall(t_settings *s, t_point p);

/* validation */
t_bool		is_empty_line(char *line);
t_bool		is_valid_rgb(char **colors);
t_bool		invalid(int argc, char *argv[]);

/* maplines */
t_line		*mapline_create(char *line);
void		maplines_destroy(t_line **maplines);
t_line		*mapline_last(t_line *mapline);
void		mapline_addback(t_parser *parser, t_line *mapline);
int			maplines_size(t_line *mapline);

/* settings */
void		settings_init(t_app *self);
t_settings	*settings_create(void);
void		settings_destroy(t_app *self);

/* map */
void		map_create(t_line *maplines, t_settings *settings);
void		map_destroy(t_settings *s);
t_bool		is_map_closed(t_settings *settings);
void		map_loop(t_app *self, t_bool (*f)(t_app *, int, int));

/* player */
void		player_init(t_app *self);
void		settings_exit(t_app *self, char *error);
t_player	*player_create(void);
t_bool		set_player(t_app *self, int i, int j);

/* mlx */
void		draw(t_app *self);
void		draw_line(t_app *self, int i, t_ray ray);
int			key_hook(int key, t_app *self);
void		move(int key, t_app *self);
int			close_app(t_app *self);
void		set_image(t_app *self);
void		walls_create(t_app *self);
void		my_mlx_pixel_put(t_image *data, int x, int y, int color);

/* bonus */
void		bonus_init(t_app *self);
void		bonus_destroy(t_app *self);
void		bonus_frame(t_app *self);
int			mouse_hook(int x, int y, t_app *self);
int			bonus_loop(t_app *self);
void		door_toggle(t_app *self);
t_bool		is_blocking(char c);
t_wall		ray_hit_wall(t_app *self, t_ray ray, t_wall wall);
void		player_try_move(t_app *self, t_point delta);
void		minimap_draw(t_app *self);
void		sprites_collect(t_app *self);
void		sprites_draw(t_app *self);
void		sprite_columns(t_app *self, t_point screen, double perp, int size);
t_image		*texture_create(t_app *self, char *path);
t_image		*wall_create(t_app *self, char *path);

/* raycast */
void		raycast(t_app *self);
int			nearest_tile(double pixel);
double		fish_bowl(double length, double angle);
double		get_ray_length_to_wall(t_app *self, int max, t_ray ray,
				t_point offset);
int			get_wall_color(t_app *self, t_ray ray, int j);

/* angle */
double		trim(double a);

/* vector */
t_vector	vector(double angle, double size);

/* point */
t_point		point(double x, double y);
t_point		point_add(t_point a, t_point b);
t_point		point_subtract(t_point a, t_point b);
t_point		point_multiply(int multiplier, t_point p);
t_point		point_move(t_point p, t_vector v);
double		point_distance(t_point p, t_point q, double a);

/* color */
int			create_trgb(int t, int r, int g, int b);

/* helpers */
void		print_errno(char *input);
void		print_error(char *input, char *msg);
int			file_open(char *filename, t_app *self,
				int (*file_read)(int, t_app*));
void		usage(void);

/* test */
void		print_parser(t_parser *parser);
void		print_maplines(t_line *maplines);
void		print_map(t_settings *settings);
void		print_player(t_player *player);

#endif

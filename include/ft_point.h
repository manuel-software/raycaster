#ifndef FT_POINT_H
# define FT_POINT_H

struct	s_point
{
	double	x;
	double	y;
};

typedef struct s_point	t_point;

t_point	point(double x, double y);
t_point	point_add(t_point a, t_point b);
t_point	point_subtract(t_point a, t_point b);
t_point	point_multiply(int multiplier, t_point p);

#endif

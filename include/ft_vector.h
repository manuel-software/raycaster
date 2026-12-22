#ifndef FT_VECTOR_H
# define FT_VECTOR_H

# include "ft_point.h"

struct	s_vector
{
	double	angle;
	double	size;
};

typedef struct s_vector	t_vector;

double		trim(double a);
t_vector	vector(double angle, double size);
t_point		point_move(t_point p, t_vector v);

#endif

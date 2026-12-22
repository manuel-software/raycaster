#include "raycaster.h"

t_vector	vector(double angle, double size)
{
	return ((t_vector){trim(angle), size});
}

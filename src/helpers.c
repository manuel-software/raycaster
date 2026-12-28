#include "raycaster.h"

int	file_open(char *filename, t_app *self, int (*file_read)(int, t_app*))
{
	int	fd;
	int	status;

	fd = open(filename, O_RDONLY);
	if (fd < 0)
	{
		print_errno(filename);
		return (EXIT_FAILURE);
	}
	status = file_read(fd, self);
	if (close(fd))
	{
		print_errno(filename);
		return (EXIT_FAILURE);
	}
	if (status < 0)
		return (EXIT_FAILURE);
	return (status);
}

void	print_errno(char *input)
{
	ft_putendl_fd("Error", STDERR_FILENO);
	if (input)
	{
		ft_putstr_fd(input, STDERR_FILENO);
		ft_putstr_fd(": ", STDERR_FILENO);
	}
	perror("");
}

void	print_error(char *input, char *msg)
{
	ft_putendl_fd("Error", STDERR_FILENO);
	if (input)
	{
		ft_putstr_fd(input, STDERR_FILENO);
		ft_putstr_fd(": ", STDERR_FILENO);
	}
	ft_putendl_fd(msg, STDERR_FILENO);
}

void	usage(void)
{
	ft_putendl_fd(NULL, STDERR_FILENO);
	ft_putendl_fd("Usage: ./raycaster <map>", STDERR_FILENO);
	ft_putendl_fd(NULL, STDERR_FILENO);
	ft_putendl_fd("   - map		Path to *.cub file", STDERR_FILENO);
	ft_putendl_fd(NULL, STDERR_FILENO);
	exit(EXIT_FAILURE);
}

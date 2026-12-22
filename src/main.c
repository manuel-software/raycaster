#include "raycaster.h"

int	main(int argc, char *argv[])
{
	t_app		self;

	ft_bzero(&self, sizeof(t_app));
	if (invalid(argc, argv))
		usage();
	parse(&self, argv[1]);
	settings_init(&self);
	player_init(&self);
	self.mlx = mlx_init();
	if (!self.mlx)
		settings_exit(&self, "cannot open display (is DISPLAY set?)");
	self.mlx_window = mlx_new_window(self.mlx, WIDTH, HEIGHT, "raycaster");
	if (!self.mlx_window)
		settings_exit(&self, "cannot create window");
	set_image(&self);
	walls_create(&self);
	bonus_init(&self);
	mlx_hook(self.mlx_window, ON_KEYDOWN, 1, key_hook, &self);
	mlx_hook(self.mlx_window, ON_DESTROY, 0, close_app, &self);
	draw(&self);
	mlx_loop(self.mlx);
	return (0);
}

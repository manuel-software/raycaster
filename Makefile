# **************************************************************************** #
#                                                                              #
#                                                         :::      ::::::::    #
#    Makefile                                           :+:      :+:    :+:    #
#                                                     +:+ +:+         +:+      #
#    By: msousa <mlrcbsousa@gmail.com>              +#+  +:+       +#+         #
#                                                 +#+#+#+#+#+   +#+            #
#    Created: 2021/10/29 15:00:20 by msousa            #+#    #+#              #
#    Updated: 2022/05/12 02:19:45 by msousa           ###   ########.fr        #
#                                                                              #
# **************************************************************************** #

# gnu17: GCC 15+ defaults to C23, where MiniLibX's `int (*)()` hook type
# means "no arguments" and rejects our callbacks.
CFLAGS	= -Wall -Wextra -Werror -O3 -std=gnu17
LINKS		= -lm -Llibft -lft
CC			= gcc
RM			= rm -f
INC			= -Iinclude -Ilibft/include
UNAME 	:= ${shell uname}
OBJ			= ${SRC:%.c=obj/%.o}
SRC			= src/main.c src/draw.c src/hooks.c src/helpers.c src/test.c \
					src/parse.c src/parse_1.c src/parse_2.c src/maplines.c src/map.c \
					src/map_1.c src/settings.c src/elements.c src/elements_1.c \
					src/maplines_1.c src/player.c src/raycast.c src/raycast_1.c \
					src/move.c src/point.c src/validation.c src/vector.c src/image.c \
					src/draw_1.c src/bonus/bonus.c src/bonus/door.c \
					src/bonus/minimap.c src/bonus/sprite.c src/bonus/sprite_1.c
OBJ_BONUS	= ${SRC:%.c=obj_bonus/%.o}
NAME_BONUS	= cub3D_bonus
BONUS_MAP	?= assets/maps/bonus.cub

NAME		= cub3D
MAP			?= assets/maps/example.cub

# MiniLibX for Linux is fetched on the first build, at a pinned commit, so a
# fresh clone builds with a single `make`. Point MLX_DIR at a prebuilt copy to
# skip the fetch, e.g. `make MLX_DIR=/opt/minilibx-linux` in the
# ghcr.io/mlrcbsousa/minilibx image.
MLX_DIR	?= mlx
MLX_REPO	= https://github.com/42Paris/minilibx-linux.git
MLX_REF	= f07d00f07c5c652223f505b526f84dab73cf2598
IMAGE		= ghcr.io/mlrcbsousa/minilibx:latest

ifeq (${UNAME}, Linux)
MLX_LIB	= ${MLX_DIR}/libmlx.a
INC			+= -I${MLX_DIR}
LINKS 	+= -L${MLX_DIR} -lmlx -lbsd -lXext -lX11
endif

ifeq (${UNAME}, Darwin)
LINKS 	+= -lmlx -framework OpenGL -framework AppKit
CFLAGS 	+= -DOS_MAC
endif

${NAME}:	${OBJ} ${MLX_LIB}
					${MAKE} -C libft
					${CC} ${CFLAGS} ${OBJ} ${LINKS} -o $@

obj/%.o:%.c | ${MLX_LIB}
					@mkdir -p $(dir $@)
					${CC} ${CFLAGS} ${INC} -c $< -o $@

# Bonus: the same sources built with BONUS=1 (doors, minimap, animated
# sprites, mouse look, wall sliding), as a separate binary.
${NAME_BONUS}:	${OBJ_BONUS} ${MLX_LIB}
					${MAKE} -C libft
					${CC} ${CFLAGS} ${OBJ_BONUS} ${LINKS} -o $@

obj_bonus/%.o:%.c | ${MLX_LIB}
					@mkdir -p $(dir $@)
					${CC} ${CFLAGS} -DBONUS=1 ${INC} -c $< -o $@

${MLX_DIR}:
					git clone --quiet ${MLX_REPO} ${MLX_DIR}
					git -C ${MLX_DIR} checkout --quiet ${MLX_REF}

${MLX_DIR}/libmlx.a: | ${MLX_DIR}
					${MAKE} -C ${MLX_DIR} > /dev/null 2>&1 || ${MAKE} -C ${MLX_DIR}

all:			${NAME}

bonus:		${NAME_BONUS}

run-bonus:	${NAME_BONUS}
					./${NAME_BONUS} ${BONUS_MAP}

help:
					@echo "make             build ./${NAME} (fetches MiniLibX on Linux)"
					@echo "make run         build and play MAP (default: ${MAP})"
					@echo "make test        map validation + headless render tests"
					@echo "make bonus       build ./${NAME_BONUS} (minimap, doors, sprites, mouse look)"
					@echo "make run-bonus   build and play the bonus map"
					@echo "make test-bonus  bonus map checks + headless pixel tests"
					@echo "make screenshots render docs/assets/screenshot.png + demo.gif (needs mlx-shot)"
					@echo "make docker      build and test inside ${IMAGE} (needs only Docker)"
					@echo "make docker-shots render the screenshot and demo GIF inside ${IMAGE}"
					@echo "make web         build the browser demo into web/dist/ (needs Node)"
					@echo "make docs        build the docs site (Fumadocs) + demo into site/"
					@echo "make e2e         Playwright tests against the built site/"
					@echo "make docs-serve  preview the docs site at http://localhost:3000/cub3d/"
					@echo "make libft-sync V=x  vendor libft release x (never edit libft/ by hand)"
					@echo "make clean | fclean | re"

libft-sync:
					sh libft/sync.sh ${V}

run:			${NAME}
					./${NAME} ${MAP}

style:
					-norminette $$( find src include libft/src libft/include -type f \( -name "*.c" -or -name "*.h" \) )

test:			${NAME}
					./test/main.sh ./${NAME}

test-bonus:		${NAME} ${NAME_BONUS}
					./test/bonus.sh ./${NAME} ./${NAME_BONUS}

screenshots:	${NAME}
					./scripts/screenshots.sh ./${NAME} ${MAP} docs/assets

# Kept for old muscle memory: one PNG, works with plain Xvfb (no mlx-shot).
screenshot:	${NAME}
					./scripts/screenshot.sh ./${NAME} ${MAP} docs/assets/screenshot.png

web:
					cd web && npm ci && npm run build

docs:			web
					cd website && npm ci && npm run build
					rm -rf site && cp -r website/out site

e2e:			docs
					cd web && npx playwright test

docker:
					docker run --rm -v "$$PWD:/src" ${IMAGE} sh -c \
						'make MLX_DIR=/opt/minilibx-linux && make test MLX_DIR=/opt/minilibx-linux'

docker-shots:
					docker run --rm -v "$$PWD:/src" ${IMAGE} \
						make screenshots MLX_DIR=/opt/minilibx-linux

docs-serve:		web
					cd website && npm ci && npm run dev

check:
					-cat ./src/* | grep TODO

clean:
					${MAKE} clean -C libft
					${RM} -r obj obj_bonus

fclean:		clean
					${RM} ${NAME} ${NAME_BONUS}
					${RM} -r mlx site web/dist website/out website/.next

re: 			fclean all

debug:		INC += -DDEBUG_MODE
debug:		CFLAGS += -g -fsanitize=address
debug:		clean
debug:		all

.PHONY : 	all clean fclean re bonus run-bonus test-bonus help run style test screenshot docs \
					docs-serve check debug docker docker-shots screenshots web e2e libft-sync

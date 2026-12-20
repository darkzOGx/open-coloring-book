FROM node:24-alpine AS build
WORKDIR /book
COPY package.json LICENSE ARTWORK.md ./
COPY tools/build.mjs tools/
COPY docs/scene-book.md docs/
COPY art/files.json art/favorites.json art/guide-v1.json art/paintbook.json art/expert.json art/titles.json art/worlds.json art/
COPY src/ src/
COPY public/ public/
RUN node tools/build.mjs

FROM nginxinc/nginx-unprivileged:stable-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /book/dist/ /srv/book/
EXPOSE 8080

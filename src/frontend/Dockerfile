FROM node:24-alpine AS build
WORKDIR /app

ARG VITE_API_URL=http://localhost:5050
ENV VITE_API_URL=$VITE_API_URL

COPY src/frontend/package.json ./
RUN npm install

COPY src/frontend/ .
RUN npm run build

FROM nginx:1.28-alpine AS runtime
COPY src/frontend/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]

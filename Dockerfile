FROM node:24-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends aapt apksigner default-jre-headless ca-certificates && rm -rf /var/lib/apt/lists/* && mkdir -p /data && chown node:node /data
WORKDIR /srv
RUN npm install --omit=dev --ignore-scripts pg@8.16.3 @simplewebauthn/server@13.2.2 @simplewebauthn/browser@13.2.2
COPY --chown=node:node server.cjs auth.cjs ./
COPY --chown=node:node public ./public
RUN cp node_modules/@simplewebauthn/browser/dist/bundle/index.umd.min.js public/passkey.js
COPY --chown=node:node smoke.mjs ./
RUN node smoke.mjs
ENV DATA=/data PORT=8080
USER node
EXPOSE 8080
CMD ["node","server.cjs"]

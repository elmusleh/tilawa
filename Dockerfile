# tilawa.dev: the demo (/), /help, the server, and the immutable /v3/ asset tree (the v6 models,
# reference and onnxruntime-web runtime, mirrored from the live tilawa.dev /v6/ tree).
#
#   docker build -t tilawa-web .
#   docker run -p 5000:5000 -v tilawa-storage:/app/storage tilawa-web
#
# TILAWA_ASSETS_V3_URL is the tree to mirror into /v3/. Default: the live https://tilawa.dev/v6/.
# It must serve manifest.json (schema 1) listing every file with its bytes and sha256. The models are
# the v6 stream model and its acoustic verifier, per @tilawa/core 3.x's registry; the repo's old
# prepare-assets.mjs (models-v1/v2/v3 registries, GitHub release downloads) is retired with @tilawa/core 2.x.

# Stage 1: build
FROM node:22-slim AS builder

# 1. @tilawa/core first: the frontend depends on its built dist (file:../../packages/tilawa-core), so the repo layout
#    is mirrored under /app.
WORKDIR /app/packages/tilawa-core
COPY packages/tilawa-core/package.json packages/tilawa-core/package-lock.json ./
RUN npm install
COPY packages/tilawa-core/ ./
RUN npm run build

# 2. The frontend (demo + /help) against it, then the server bundle.
WORKDIR /app/web/frontend
COPY web/frontend/package.json web/frontend/package-lock.json ./
RUN npm install
COPY web/frontend/ ./
# The server bundles the root README into /llms-full.txt.
COPY README.md /app/README.md
RUN npm run build && npm run build:server

# 3. The immutable /v3/ asset tree: the v6 models, reference and onnxruntime-web runtime, mirrored from
#    the live tilawa.dev /v6/ tree and checked against its manifest's bytes and sha256. The repo's old
#    prepare-assets.mjs built this from the SDK's models-v1/v2/v3.json registries, which @tilawa/core 3.x
#    no longer ships, so the tree is mirrored instead. Override with --build-arg to mirror from your own host.
ARG TILAWA_ASSETS_V3_URL=https://tilawa.dev/v6/
RUN node scripts/fetch-assets.mjs --mirror "$TILAWA_ASSETS_V3_URL" --out dist/v3

# 4. Production dependencies only, for the runtime stage.
RUN npm prune --omit=dev && rm -rf node_modules/.cache

# The 0.x demo's model files (zipformer_*.onnx, zipformer_quran.json) used to be curled into dist/ here. The V1
# demo doesn't use them, so they're gone. Old @tilawa/core 0.x installs download them from GitHub releases
# directly, and those releases stay up.

# Stage 2: runtime
FROM node:22-slim
WORKDIR /app

# The server bundle's only runtime dependencies (hono, @hono/node-server); everything else is bundled. They are
# pruned in the builder: `npm ci` here would fail on the lockfile's file:../../packages/tilawa-core link (a dev dependency).
COPY web/frontend/package.json ./
COPY --from=builder /app/web/frontend/node_modules ./node_modules

COPY --from=builder /app/web/frontend/dist ./dist
COPY --from=builder /app/web/frontend/dist-server ./dist-server

# Static, immutable assets live under /app/dist (dist/v1, dist/v2 and dist/v3 are served only by /v1, /v2 and /v3). User
# data (reports, /help submissions) lives under /app/storage, which is never served statically: mount a volume there.
ENV ASSETS_V1_DIR=/app/dist/v1
ENV ASSETS_V2_DIR=/app/dist/v2
ENV ASSETS_V3_DIR=/app/dist/v3
RUN mkdir -p /app/storage/reports /app/storage/help

EXPOSE 5000
CMD ["node", "dist-server/index.mjs"]

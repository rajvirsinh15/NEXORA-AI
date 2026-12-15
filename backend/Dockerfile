FROM node:22-bookworm-slim AS deps
WORKDIR /srv
RUN apt-get update && apt-get install -y --no-install-recommends build-essential python3 && rm -rf /var/lib/apt/lists/*
COPY package*.json ./
RUN npm ci --omit=dev --no-audit --no-fund
FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends python3-venv ca-certificates libgomp1 && rm -rf /var/lib/apt/lists/*
WORKDIR /srv
COPY --from=deps /srv/node_modules ./node_modules
COPY requirements.txt .
RUN python3 -m venv /opt/ml && /opt/ml/bin/pip install --no-cache-dir -r requirements.txt
COPY . .
RUN mkdir -p uploads/datasets ml/models && chown -R node:node uploads ml/models
ENV NODE_ENV=production PYTHON_BIN=/opt/ml/bin/python OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 MKL_NUM_THREADS=1
USER node
CMD ["node","server.js"]

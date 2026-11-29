FROM node:20-slim

RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*

WORKDIR /app

ENV HF_HOME=/app/.cache/huggingface

COPY package*.json ./
RUN npm install

# Pre-cache quantized multilingual ONNX transformer inside image for offline zero-key runtime
RUN node -e "import('@huggingface/transformers').then(async ({ pipeline }) => { await pipeline('feature-extraction', 'Xenova/paraphrase-multilingual-MiniLM-L12-v2', { dtype: 'q8' }); console.log('Multilingual ONNX model cached.'); })"

COPY prisma ./prisma
RUN npx prisma generate

COPY tsconfig.json ./
COPY src ./src
RUN npm run build

EXPOSE 4000

CMD ["sh", "-c", "until npx prisma db push --skip-generate; do echo 'Waiting for PostgreSQL...'; sleep 2; done && npx tsx prisma/seed.ts && npm start"]

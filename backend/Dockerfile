FROM node:20-bullseye

WORKDIR /app

ENV HF_HOME=/app/.cache/huggingface
ENV NODE_OPTIONS=--dns-result-order=ipv4first
ENV npm_config_onnxruntime_node_install_cuda=skip

COPY package.json ./
RUN npm install --no-audit --no-fund --onnxruntime-node-install-cuda=skip

# Pre-cache quantized multilingual ONNX NLU + Whisper Base ASR inside image for 100% offline zero-key runtime
RUN node -e "import('@huggingface/transformers').then(async ({ pipeline }) => { await pipeline('feature-extraction', 'Xenova/paraphrase-multilingual-MiniLM-L12-v2', { dtype: 'q8' }); await pipeline('automatic-speech-recognition', 'Xenova/whisper-base', { dtype: 'q8' }); console.log('Multilingual ONNX + Whisper-Base models cached.'); })"

COPY prisma ./prisma
RUN npx prisma generate

COPY tsconfig.json ./
COPY src ./src
RUN npm run build

EXPOSE 4000

CMD ["sh", "-c", "until npx prisma db push --skip-generate; do echo 'Waiting for PostgreSQL...'; sleep 2; done && npx tsx prisma/seed.ts && npm start"]

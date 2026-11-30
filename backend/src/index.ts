import cors from 'cors';
import express from 'express';
import { prisma } from './db.js';
import { getOnnxStatus, initOnnxModel } from './agent/nluParser.js';
import { getOptionalKeyStatus } from './agent/planner.js';
import { getWhisperStatus, initWhisperModel } from './agent/speechToText.js';
import { agentRouter } from './routes/agent.js';
import { dataRouter } from './routes/data.js';

const app = express();
const PORT = Number(process.env.PORT) || 4000;

app.use(cors());
app.use(express.json({ limit: '12mb' }));

app.get('/api/health', async (_req, res) => {
  let dbStatus = 'connected';
  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch {
    dbStatus = 'disconnected';
  }

  res.json({
    ok: dbStatus === 'connected',
    service: 'rasagulla-backend',
    database: dbStatus,
    onnx: getOnnxStatus(),
    whisper: getWhisperStatus(),
    optionalKeys: getOptionalKeyStatus(),
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/agent', agentRouter);
app.use('/api', dataRouter);

app.listen(PORT, '0.0.0.0', () => {
  console.log(`RASAGULLA backend running on http://0.0.0.0:${PORT}`);
  // Warm up ONNX NLU + Offline Whisper ASR in background so first voice command is fast
  initOnnxModel().catch((err) => {
    console.warn('Background ONNX warmup error:', err);
  });
  initWhisperModel().catch((err) => {
    console.warn('Background Whisper warmup error:', err);
  });
});

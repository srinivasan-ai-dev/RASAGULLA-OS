import { Router } from 'express';
import { prisma } from '../db.js';
import { cancelExecutionLog, executePlanAndVerify } from '../agent/executor.js';
import { verifyRuntimeApiKey } from '../agent/llmClient.js';
import { isCancelPhrase, isConfirmationPhrase } from '../agent/nluParser.js';
import { planAgentTurn } from '../agent/planner.js';
import { transcribePcmOffline } from '../agent/speechToText.js';
import { getRetryConfirmText } from '../i18n/responses.js';
import type { AgentSessionState, OperatingMode, RuntimeKeyConfig, SupportedLang } from '../types/agent.js';

export const agentRouter = Router();

agentRouter.post('/verify-key', async (req, res) => {
  try {
    const { provider, apiKey, sttUrl } = req.body as RuntimeKeyConfig;
    const check = await verifyRuntimeApiKey({ provider, apiKey, sttUrl });
    res.json(check);
  } catch {
    res.status(500).json({ valid: false, provider: 'unknown', message: 'Key verification failed.' });
  }
});

agentRouter.post('/transcribe', async (req, res) => {
  try {
    const { pcmBase64, lang, mode, runtimeKeys } = req.body as {
      pcmBase64?: string;
      lang?: SupportedLang;
      mode?: OperatingMode;
      runtimeKeys?: RuntimeKeyConfig;
    };

    if (!pcmBase64 || typeof pcmBase64 !== 'string') {
      res.status(400).json({ error: 'Audio PCM payload is required.' });
      return;
    }

    const result = await transcribePcmOffline(pcmBase64, lang || 'en-IN', mode || 'offline', runtimeKeys);
    res.json(result);
  } catch (err) {
    console.error('Error in /api/agent/transcribe:', err);
    res.status(500).json({ error: 'Offline transcription failed.' });
  }
});

agentRouter.post('/plan', async (req, res) => {
  try {
    const { transcript, preferredLang, session, mode, runtimeKeys } = req.body as {
      transcript?: string;
      preferredLang?: SupportedLang;
      session?: AgentSessionState | null;
      mode?: OperatingMode;
      runtimeKeys?: RuntimeKeyConfig;
    };

    if (!transcript || typeof transcript !== 'string' || !transcript.trim()) {
      res.status(400).json({ error: 'Spoken transcript is required.' });
      return;
    }

    const plan = await planAgentTurn({
      transcript: transcript.trim(),
      preferredLang,
      session: session ?? null,
      mode: mode || 'offline',
      runtimeKeys,
    });

    res.json(plan);
  } catch (err) {
    console.error('Error in /api/agent/plan:', err);
    res.status(500).json({ error: 'Unable to plan command safely.' });
  }
});

agentRouter.post('/confirm', async (req, res) => {
  try {
    const { logId, session, spokenReply, aiEngine, confidence, steps, mode, runtimeKeys } = req.body as {
      logId?: number | null;
      session?: AgentSessionState;
      spokenReply?: string;
      aiEngine?: string;
      confidence?: number;
      steps?: string[];
      mode?: OperatingMode;
      runtimeKeys?: RuntimeKeyConfig;
    };

    if (!session || !session.intent) {
      res.status(400).json({ error: 'Active agent session is required to confirm.' });
      return;
    }

    if (typeof spokenReply === 'string' && spokenReply.trim()) {
      if (isCancelPhrase(spokenReply)) {
        const cancelled = await cancelExecutionLog(logId ?? null, session);
        res.json(cancelled);
        return;
      }
      if (!isConfirmationPhrase(spokenReply)) {
        res.json({
          stage: 'AWAITING_CONFIRMATION',
          logId: logId ?? null,
          spokenPrompt: getRetryConfirmText(session.detectedLang, spokenReply),
          needsRetryVoice: true,
        });
        return;
      }
    }

    let resolvedTranscript = session.rawHistory.join(' -> ');
    if (logId) {
      const existing = await prisma.executionLog.findUnique({ where: { id: logId } });
      if (existing) resolvedTranscript = existing.rawTranscript;
    }

    const executed = await executePlanAndVerify({
      logId: logId ?? null,
      session,
      rawTranscript: resolvedTranscript,
      detectedLang: session.detectedLang,
      confidence: confidence ?? 0.9,
      aiEngine: aiEngine || 'ONNX + Confirmed Execution',
      steps: steps && steps.length > 0 ? steps : ['Human confirmed -> Executed & verified'],
      mode: mode || 'offline',
      runtimeKeys,
    });

    res.json(executed);
  } catch (err) {
    console.error('Error in /api/agent/confirm:', err);
    res.status(500).json({ error: 'Execution failed safely before completion.' });
  }
});

agentRouter.post('/cancel', async (req, res) => {
  try {
    const { logId, session } = req.body as {
      logId?: number | null;
      session?: AgentSessionState;
    };

    const result = await cancelExecutionLog(logId ?? null, session);
    res.json(result);
  } catch (err) {
    console.error('Error in /api/agent/cancel:', err);
    res.status(500).json({ error: 'Failed to cancel execution log.' });
  }
});

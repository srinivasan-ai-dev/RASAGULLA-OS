export interface ActiveAudioCapture {
  stop: () => void;
}

/**
 * Records microphone audio in any browser (Brave, Chrome, Edge, Firefox),
 * auto-stops after ~1.6s of silence once speech is detected (or max 10s),
 * and resamples to 16kHz mono Float32 PCM for Offline Whisper ONNX.
 */
export async function startPcmCapture(callbacks: {
  onComplete: (pcm16k: Float32Array) => void;
  onError: (msg: string) => void;
  onSpeechDetected?: () => void;
}): Promise<ActiveAudioCapture> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error('Microphone recording is not supported in this browser.');
  }

  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
    },
  });
  const chunks: BlobPart[] = [];
  const recorder = new MediaRecorder(stream);

  const audioCtx = new AudioContext();
  const source = audioCtx.createMediaStreamSource(stream);
  const analyser = audioCtx.createAnalyser();
  analyser.fftSize = 1024;
  source.connect(analyser);

  const dataArray = new Uint8Array(analyser.fftSize);
  let heardSpeech = false;
  let lastSpeechAt = Date.now();
  const startedAt = Date.now();
  let stopped = false;

  const stopAll = () => {
    if (stopped) return;
    stopped = true;
    clearInterval(vadTimer);
    clearTimeout(maxTimer);
    if (recorder.state !== 'inactive') {
      recorder.stop();
    }
    stream.getTracks().forEach((t) => t.stop());
  };

  const vadTimer = window.setInterval(() => {
    analyser.getByteTimeDomainData(dataArray);
    let sumSq = 0;
    for (let i = 0; i < dataArray.length; i++) {
      const norm = (dataArray[i] - 128) / 128;
      sumSq += norm * norm;
    }
    const rms = Math.sqrt(sumSq / dataArray.length);
    const now = Date.now();

    if (rms > 0.011) {
      if (!heardSpeech) {
        heardSpeech = true;
        callbacks.onSpeechDetected?.();
      }
      lastSpeechAt = now;
    } else if (heardSpeech && now - lastSpeechAt > 1800) {
      stopAll();
    } else if (!heardSpeech && now - startedAt > 7500) {
      stopAll();
    }
  }, 120);

  const maxTimer = window.setTimeout(() => stopAll(), 11000);

  recorder.ondataavailable = (ev) => {
    if (ev.data.size > 0) chunks.push(ev.data);
  };

  recorder.onstop = async () => {
    try {
      const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
      const arrayBuf = await blob.arrayBuffer();
      const decoded = await audioCtx.decodeAudioData(arrayBuf);
      const targetLength = Math.max(1, Math.ceil(decoded.duration * 16000));
      const offline = new OfflineAudioContext(1, targetLength, 16000);
      const bufferSrc = offline.createBufferSource();
      bufferSrc.buffer = decoded;
      bufferSrc.connect(offline.destination);
      bufferSrc.start(0);
      const rendered = await offline.startRendering();
      const pcm = rendered.getChannelData(0);
      await audioCtx.close().catch(() => {});
      callbacks.onComplete(pcm);
    } catch (err) {
      await audioCtx.close().catch(() => {});
      callbacks.onError(err instanceof Error ? err.message : 'Failed to process mic audio.');
    }
  };

  recorder.start(250);
  return { stop: stopAll };
}

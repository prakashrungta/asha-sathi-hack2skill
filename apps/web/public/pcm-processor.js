/**
 * AudioWorkletProcessor downsampling microphone Float32 frames to Int16 16kHz PCM chunks
 */
class PCMProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.buffer = [];
    this.targetSampleRate = 16000;
  }

  process(inputs, outputs, parameters) {
    const input = inputs[0];
    if (!input || input.length === 0) return true;

    const channelData = input[0]; // Mono input
    if (!channelData) return true;

    // Resample if input sample rate is different (e.g. 44.1k or 48k to 16k)
    // sampleRate is a global in AudioWorkletGlobalScope
    const ratio = sampleRate / this.targetSampleRate;
    for (let i = 0; i < channelData.length; i += ratio) {
      const index = Math.floor(i);
      const sample = Math.max(-1, Math.min(1, channelData[index]));
      // Convert Float32 (-1.0 to 1.0) to Int16 (-32768 to 32767)
      const int16 = sample < 0 ? sample * 32768 : sample * 32767;
      this.buffer.push(int16);
    }

    // 100ms chunks at 16kHz = 1600 samples
    const CHUNK_SIZE = 1600;
    while (this.buffer.length >= CHUNK_SIZE) {
      const chunk = this.buffer.splice(0, CHUNK_SIZE);
      const int16Array = new Int16Array(chunk);
      this.port.postMessage(int16Array.buffer, [int16Array.buffer]);
    }

    return true;
  }
}

registerProcessor('pcm-processor', PCMProcessor);

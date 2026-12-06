/**
 * AudioClient: Handles 16kHz PCM AudioWorklet microphone capture
 * and 24kHz sequential PCM playback with instantaneous <100ms flush on barge-in.
 */

export class AudioClient {
  private audioCtx: AudioContext | null = null;
  private micStream: MediaStream | null = null;
  private workletNode: AudioWorkletNode | null = null;
  private scheduledSources: AudioBufferSourceNode[] = [];
  private nextPlayTime = 0;
  private isCapturing = false;
  private onAudioChunk?: (chunk: ArrayBuffer) => void;

  constructor(onAudioChunk?: (chunk: ArrayBuffer) => void) {
    this.onAudioChunk = onAudioChunk;
  }

  public async startCapture(): Promise<void> {
    if (this.isCapturing) return;

    // Initialize AudioContext if needed
    if (!this.audioCtx) {
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      this.audioCtx = new AudioContextClass();
    }

    if (this.audioCtx.state === 'suspended') {
      await this.audioCtx.resume();
    }

    // Load AudioWorklet module
    try {
      await this.audioCtx.audioWorklet.addModule('/pcm-processor.js');
    } catch (e) {
      console.warn('AudioWorklet module already added or fallback:', e);
    }

    // Request microphone with rural courtyard resilience constraints
    this.micStream = await navigator.mediaDevices.getUserMedia({
      audio: {
        channelCount: 1,
        sampleRate: 16000,
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    });

    const source = this.audioCtx.createMediaStreamSource(this.micStream);
    this.workletNode = new AudioWorkletNode(this.audioCtx, 'pcm-processor');

    this.workletNode.port.onmessage = (event) => {
      if (this.onAudioChunk && event.data) {
        this.onAudioChunk(event.data);
      }
    };

    source.connect(this.workletNode);
    this.isCapturing = true;
  }

  public stopCapture(): void {
    if (!this.isCapturing) return;

    if (this.micStream) {
      this.micStream.getTracks().forEach((t) => t.stop());
      this.micStream = null;
    }

    if (this.workletNode) {
      this.workletNode.disconnect();
      this.workletNode = null;
    }

    this.isCapturing = false;
  }

  /**
   * Schedules a 24kHz Int16 PCM chunk for smooth playback.
   */
  public queue24kAudio(pcmData: ArrayBuffer | Uint8Array): void {
    if (!this.audioCtx) {
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      this.audioCtx = new AudioContextClass();
    }

    const int16Array = pcmData instanceof Int16Array 
      ? pcmData 
      : new Int16Array(pcmData instanceof ArrayBuffer ? pcmData : pcmData.buffer);

    if (int16Array.length === 0) return;

    // Create AudioBuffer at 24000 Hz
    const sampleRate = 24000;
    const audioBuffer = this.audioCtx.createBuffer(1, int16Array.length, sampleRate);
    const channelData = audioBuffer.getChannelData(0);

    for (let i = 0; i < int16Array.length; i++) {
      channelData[i] = int16Array[i] / 32768.0;
    }

    const source = this.audioCtx.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(this.audioCtx.destination);

    const currentTime = this.audioCtx.currentTime;
    const startTime = Math.max(currentTime, this.nextPlayTime);
    source.start(startTime);

    this.nextPlayTime = startTime + audioBuffer.duration;
    this.scheduledSources.push(source);

    source.onended = () => {
      const idx = this.scheduledSources.indexOf(source);
      if (idx !== -1) {
        this.scheduledSources.splice(idx, 1);
      }
    };
  }

  /**
   * HARD BARGE-IN FLUSH:
   * Stops all currently playing & scheduled audio in < 100ms.
   */
  public flushPlayback(): void {
    console.log('[AudioClient] Flushing audio playback buffer (<100ms barge-in).');
    for (const source of this.scheduledSources) {
      try {
        source.stop(0);
        source.disconnect();
      } catch (e) {
        // Source might have already finished
      }
    }
    this.scheduledSources = [];
    if (this.audioCtx) {
      this.nextPlayTime = this.audioCtx.currentTime;
    }
  }

  public getCapturing(): boolean {
    return this.isCapturing;
  }
}

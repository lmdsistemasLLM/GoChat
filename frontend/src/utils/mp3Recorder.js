import { Mp3Encoder } from "@breezystack/lamejs";

// Gravador de áudio do navegador que gera MP3 (formato aceito pelo WhatsApp).
// Captura PCM com Web Audio e codifica com lamejs em blocos de 1152 amostras.
export default class Mp3Recorder {
  constructor(bitRate = 128) {
    this.bitRate = bitRate;
    this.chunks = [];
  }

  async start() {
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    this.context = new (window.AudioContext || window.webkitAudioContext)();
    this.encoder = new Mp3Encoder(1, this.context.sampleRate, this.bitRate);
    this.chunks = [];
    this.source = this.context.createMediaStreamSource(this.stream);
    this.processor = this.context.createScriptProcessor(4096, 1, 1);
    this.processor.onaudioprocess = event => {
      const input = event.inputBuffer.getChannelData(0);
      const samples = new Int16Array(input.length);
      for (let i = 0; i < input.length; i += 1) {
        const s = Math.max(-1, Math.min(1, input[i]));
        samples[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
      }
      for (let i = 0; i < samples.length; i += 1152) {
        const buf = this.encoder.encodeBuffer(samples.subarray(i, i + 1152));
        if (buf.length) this.chunks.push(new Uint8Array(buf));
      }
    };
    this.source.connect(this.processor);
    this.processor.connect(this.context.destination);
  }

  async stop() {
    this.processor?.disconnect();
    this.source?.disconnect();
    this.stream?.getTracks().forEach(track => track.stop());
    await this.context?.close().catch(() => undefined);
    const end = this.encoder?.flush();
    if (end?.length) this.chunks.push(new Uint8Array(end));
    const blob = new Blob(this.chunks, { type: "audio/mpeg" });
    this.chunks = [];
    return blob;
  }
}

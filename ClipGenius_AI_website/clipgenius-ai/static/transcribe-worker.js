// Speech to text, on this device. Receives 16 kHz mono audio, returns timed words.
import { pipeline, env } from "https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.1";
env.allowLocalModels = false;

const RATE = 16000;
const MAX_PIECE = 28;   // Whisper listens to at most 30 seconds at a time.
let transcriber = null;
let device = null;

function onProgress(p){
  if(p.status === "progress" && /\.onnx/.test(p.file || "") && p.total > 1e6)
    self.postMessage({ type: "download", file: p.file, percent: Math.round(p.loaded / p.total * 100) });
}

async function load(){
  let gpu = false;
  try{ gpu = !!(self.navigator.gpu && await self.navigator.gpu.requestAdapter()); }catch(_){}
  if(gpu){
    try{
      transcriber = await pipeline("automatic-speech-recognition", "onnx-community/whisper-base_timestamped", {
        device: "webgpu", dtype: { encoder_model: "fp32", decoder_model_merged: "q4" }, progress_callback: onProgress });
      await transcriber(new Float32Array(RATE), { language: "en" });
      device = "webgpu";
      return;
    }catch(e){ console.warn("Graphics card mode failed, using the processor instead.", e); }
  }
  transcriber = await pipeline("automatic-speech-recognition", "onnx-community/whisper-tiny_timestamped", {
    device: "wasm", dtype: "q8", progress_callback: onProgress });
  device = "wasm";
}

function rms(audio, from, to){
  let sum = 0;
  for(let i = from; i < to; i++) sum += audio[i] * audio[i];
  return Math.sqrt(sum / Math.max(1, to - from));
}

// Cut at the quietest point in the last few seconds, so words are not split in half.
function pieceEnd(audio, from){
  const limit = from + MAX_PIECE * RATE;
  if(limit >= audio.length) return audio.length;
  const step = RATE / 10, size = RATE / 5;
  let best = limit, quietest = Infinity;
  for(let p = limit - 8 * RATE; p + size <= limit; p += step){
    const level = rms(audio, p, p + size);
    if(level < quietest){ quietest = level; best = p + size / 2; }
  }
  return Math.round(best);
}

function tidy(chunks, offset, length){
  const words = [];
  for(const c of chunks || []){
    const text = (c.text || "").trim();
    let [start, end] = c.timestamp || [];
    if(!text || !Number.isFinite(start)) continue;
    if(/^[\[(♪*]/.test(text) || !/[\p{L}\p{N}]/u.test(text)) continue;
    start = Math.min(start, length);
    end = Number.isFinite(end) ? Math.min(Math.max(end, start), length) : Math.min(start + 0.4, length);
    const n = words.length;
    // Whisper sometimes gets stuck repeating a word; keep at most three in a row.
    if(n >= 3 && [1, 2, 3].every(k => words[n-k].text.toLowerCase() === text.toLowerCase())) continue;
    words.push({ text, start: start + offset, end: end + offset });
  }
  return words;
}

async function run({ audio, offset, language }){
  const words = [];
  let from = 0;
  while(from < audio.length){
    const to = pieceEnd(audio, from);
    if(to - from > RATE / 4 && rms(audio, from, to) > 0.0015){
      const result = await transcriber(audio.slice(from, to), { language, task: "transcribe", return_timestamps: "word" });
      words.push(...tidy(result.chunks, offset + from / RATE, (to - from) / RATE));
    }
    from = to;
    self.postMessage({ type: "position", seconds: offset + from / RATE });
  }
  return words;
}

self.onmessage = async ({ data }) => {
  try{
    if(data.type === "load"){ await load(); self.postMessage({ type: "done", device }); }
    if(data.type === "run") self.postMessage({ type: "done", words: await run(data) });
  }catch(e){
    self.postMessage({ type: "error", message: e && e.message ? e.message : String(e) });
  }
};
self.postMessage({ type: "ready" });

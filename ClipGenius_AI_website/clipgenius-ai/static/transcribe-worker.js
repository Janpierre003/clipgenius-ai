// Speech to text, on this device. Receives up to 30 seconds of 16 kHz mono audio, returns timed words.
import { pipeline, env } from "https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.1";
env.allowLocalModels = false;

const RATE = 16000;
let transcriber = null;
let device = null;

function onProgress(p){
  if(p.status === "progress" && /\.onnx/.test(p.file || "") && p.total > 1e6)
    self.postMessage({ type: "download", file: p.file, percent: Math.round(p.loaded / p.total * 100) });
}

async function load(wanted){
  let gpu = false;
  if(wanted !== "wasm") try{ gpu = !!(self.navigator.gpu && await self.navigator.gpu.requestAdapter()); }catch(_){}
  if(gpu){
    try{
      transcriber = await pipeline("automatic-speech-recognition", "onnx-community/whisper-base_timestamped", {
        device: "webgpu", dtype: { encoder_model: "fp32", decoder_model_merged: "q4" }, progress_callback: onProgress });
      await transcriber(new Float32Array(RATE), { language: "en" });
      device = "webgpu";
      return;
    }catch(e){
      if(wanted) throw e;
      console.warn("Graphics card mode failed, using the processor instead.", e); }
  }
  transcriber = await pipeline("automatic-speech-recognition", "onnx-community/whisper-tiny_timestamped", {
    device: "wasm", dtype: "q8", progress_callback: onProgress });
  device = "wasm";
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
  const result = await transcriber(audio, { language, task: "transcribe", return_timestamps: "word" });
  return tidy(result.chunks, offset, audio.length / RATE);
}

self.onmessage = async ({ data }) => {
  try{
    if(data.type === "load"){ await load(data.device); self.postMessage({ type: "done", device }); }
    if(data.type === "run") self.postMessage({ type: "done", words: await run(data) });
  }catch(e){
    self.postMessage({ type: "error", message: e && e.message ? e.message : String(e) });
  }
};
self.postMessage({ type: "ready" });

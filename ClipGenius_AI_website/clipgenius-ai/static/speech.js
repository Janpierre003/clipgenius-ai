// Runs several speech workers side by side and decides which parts of the sound to listen to.
export const RATE = 16000;
const MAX_PIECE = 28;   // Whisper hears at most 30 seconds at a time.

export function rms(audio, from, to){
  let sum = 0;
  for(let i = from; i < to; i++) sum += audio[i] * audio[i];
  return Math.sqrt(sum / Math.max(1, to - from));
}

// Cut into pieces at quiet points, so words are not split in half.
export function splitPieces(audio){
  const pieces = [];
  for(let from = 0; from < audio.length;){
    let to = audio.length;
    const limit = from + MAX_PIECE * RATE;
    if(limit < audio.length){
      const step = RATE / 10, size = RATE / 5;
      let quietest = Infinity;
      to = limit;
      for(let p = limit - 8 * RATE; p + size <= limit; p += step){
        const level = rms(audio, p, p + size);
        if(level < quietest){ quietest = level; to = Math.round(p + size / 2); }
      }
    }
    pieces.push({ from, to, level: rms(audio, from, to) });
    from = to;
  }
  return pieces;
}

// Fast mode: keep the liveliest part of a block, in runs long enough to hold a whole clip.
export function liveliest(pieces, target, share = 0.45){
  const run = Math.min(pieces.length, Math.ceil(target * 1.2 / 24) + 1);
  const budget = Math.max(run, Math.round(pieces.length * share));
  const windows = [];
  for(let i = 0; i + run <= pieces.length; i++)
    windows.push({ i, level: pieces.slice(i, i + run).reduce((t, p) => t + p.level, 0) });
  windows.sort((a, b) => b.level - a.level);
  const keep = new Set();
  for(const w of windows){
    if(keep.size >= budget) break;
    for(let k = w.i; k < w.i + run; k++) keep.add(k);
  }
  return pieces.filter((_, k) => keep.has(k));
}

function openWorker(onDownload){
  const worker = new Worker("/static/transcribe-worker.js?v=2", { type: "module" });
  let waiting = null, ready, failed;
  const opened = new Promise((a, b) => { ready = a; failed = b; });
  opened.catch(() => {});
  worker.onerror = e => { const error = new Error(e.message || "The speech engine could not be downloaded."); failed(error); waiting?.reject(error); };
  worker.onmessage = ({ data }) => {
    if(data.type === "ready") ready();
    else if(data.type === "download") onDownload?.(data.percent);
    else if(data.type === "done") waiting.resolve(data);
    else if(data.type === "error") waiting.reject(new Error(data.message));
  };
  return {
    async ask(message, transfer = []){
      await opened;
      return new Promise((resolve, reject) => { waiting = { resolve, reject }; worker.postMessage(message, transfer); });
    },
    stop(){ worker.terminate(); }
  };
}

// The most workers worth trying. Browsers only report rough figures (memory stops at 8 GB),
// so the real number is found by measuring, below.
export function mostWorkers(device, cores = navigator.hardwareConcurrency || 4, memory = navigator.deviceMemory || 4){
  if(memory < 4) return 1;
  if(device === "webgpu") return memory >= 8 ? 3 : 1;
  return Math.max(1, Math.min(memory >= 8 ? 6 : 2, Math.floor(cores * 0.75)));
}

// Starts with one worker, then adds more one at a time. Each new worker is kept only if the
// computer really gets through the sound faster with it.
export async function startPool(onDownload, onDone){
  const active = new Set(), all = new Set(), queue = [], results = [];
  let busy = 0, error = null, stopped = false, wake = [];
  let limit = 1, growing = true, starting = false, best = 0, samples = [], newest = null, skip = 0;
  const notify = () => { const w = wake; wake = []; w.forEach(f => f()); };
  const retire = w => { active.delete(w); all.delete(w); w.stop(); };

  const serve = async worker => {
    active.add(worker);
    while(!stopped && !error && active.has(worker)){
      const job = queue.shift();
      if(!job){ await new Promise(f => wake.push(f)); continue; }
      const full = ++busy === active.size, count = active.size, began = performance.now();
      try{
        const { words } = await worker.ask({ type: "run", ...job });
        busy--;
        results.push({ offset: job.offset, words });
        if(active.has(worker)) measure(job.seconds / Math.max(0.001, (performance.now() - began) / 1000), full, count);
        onDone(job.seconds);
      }catch(e){
        busy--;
        if(active.size > 1){ queue.unshift(job); growing = false; retire(worker); }   // Too much for this computer: carry on with fewer.
        else error = e;
      }
      notify();
    }
    if(!active.has(worker)) worker.stop();
  };

  // speed: seconds of sound per second, for one piece. Only counts when every worker was busy.
  function measure(speed, full, count){
    if(!growing || starting || !full || count !== active.size) return;
    if(skip > 0){ skip--; return; }   // The first pieces after a change are not typical.
    samples.push(speed);
    if(samples.length < Math.max(2, count)) return;
    const overall = count * samples.reduce((a, b) => a + b, 0) / samples.length;
    samples = [];
    if(newest && overall < best * 1.12){ active.delete(newest); all.delete(newest); growing = false; notify(); return; }
    best = Math.max(best, overall);
    if(count >= limit){ growing = false; return; }
    grow();
  }

  async function grow(){
    starting = true;
    const helper = openWorker();
    all.add(helper);
    try{
      await helper.ask({ type: "load", device });
      if(stopped) return;
      newest = helper; samples = []; skip = active.size + 1;
      serve(helper);
    }catch(_){ growing = false; all.delete(helper); helper.stop(); }
    finally{ starting = false; }
  }

  const first = openWorker(onDownload);
  all.add(first);
  let device;
  try{ device = (await first.ask({ type: "load" })).device; }
  catch(e){ first.stop(); throw e; }
  limit = mostWorkers(device);
  skip = 1;
  serve(first);

  return {
    device,
    get size(){ return active.size; },
    add(job){ queue.push(job); notify(); },
    // Waits until at most `left` pieces are unfinished.
    async settle(left = 0){
      while(!error && queue.length + busy > left) await new Promise(f => wake.push(f));
      if(error) throw error;
    },
    words(){ return results.sort((a, b) => a.offset - b.offset).flatMap(r => r.words); },
    stop(){ stopped = true; notify(); all.forEach(w => w.stop()); }
  };
}

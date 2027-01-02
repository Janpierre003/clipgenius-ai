// Follows whoever is talking. Faces are found on this device; nothing is uploaded.
const LIB = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14";
const MODEL = "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";
const STEP = 0.25;   // Look at four frames a second.
let engine = null;

function getEngine(){
  engine ??= (async () => {
    const { FilesetResolver, FaceLandmarker } = await import(LIB + "/vision_bundle.mjs");
    const files = await FilesetResolver.forVisionTasks(LIB + "/wasm");
    const make = delegate => FaceLandmarker.createFromOptions(files, {
      baseOptions: { modelAssetPath: MODEL, delegate }, runningMode: "IMAGE", numFaces: 4, minFaceDetectionConfidence: 0.5 });
    try{ return await make("GPU"); }catch(_){ return await make("CPU"); }
  })();
  engine.catch(() => { engine = null; });
  return engine;
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const median = a => [...a].sort((x, y) => x - y)[a.length >> 1];

// ---- Working out where the camera should point (no browser features used here) ----

// samples: [{ t, cut, faces: [{ x, w, mouth }] }], x and w as a share of the picture's width.
// view: how much of the width fits in a vertical clip. Returns [{ t, x, jump }] with x from 0 to 100, or null.
export function planPath(samples, view){
  if(view >= 1 || !samples.some(s => s.faces.length)) return null;
  const pan = x => clamp((x - view / 2) / (1 - view), 0, 1) * 100;
  const keys = [];
  let shot = [];
  const finish = () => { if(shot.length) keys.push(...planShot(shot, view, pan)); shot = []; };
  for(const s of samples){ if(s.cut) finish(); shot.push(s); }
  finish();
  // Drop points that change nothing.
  return keys.filter((k, i) => i === 0 || k.jump || i === keys.length - 1 || k.x !== keys[i-1].x || (!keys[i+1].jump && keys[i+1].x !== k.x));
}

function planShot(shot, view, pan){
  // Join faces across frames into people.
  const people = [];
  shot.forEach((s, i) => {
    const free = new Set(people);
    for(const f of [...s.faces].sort((a, b) => b.w - a.w)){
      let match = null, near = Infinity;
      for(const p of free){
        const gap = Math.abs(p.last.x - f.x);
        if(gap < Math.max(0.07, f.w) && gap < near){ near = gap; match = p; }
      }
      if(!match){ match = { at: [] }; people.push(match); }
      free.delete(match);
      match.at[i] = f; match.last = f;
    }
  });
  const seen = people.filter(p => p.at.filter(Boolean).length >= Math.min(3, shot.length));
  if(!seen.length) return [{ t: shot[0].t, x: 50, jump: true }];

  // How much each mouth moves, over about a second and a half.
  const biggest = Math.max(...seen.map(p => median(p.at.filter(Boolean).map(f => f.w))));
  for(const p of seen){
    p.size = median(p.at.filter(Boolean).map(f => f.w)) / biggest;
    p.talk = shot.map((_, i) => {
      let sum = 0, n = 0;
      for(let k = Math.max(1, i - 3); k <= Math.min(shot.length - 1, i + 3); k++) if(p.at[k] && p.at[k-1]){ sum += Math.abs(p.at[k].mouth - p.at[k-1].mouth); n++; }
      return n ? sum / n : 0;
    });
  }
  const score = (p, i, top) => {
    const here = p.at.slice(Math.max(0, i - 3), i + 4).some(Boolean);
    return here ? p.talk[i] / (0.015 + top) + 0.35 * p.size : -1;
  };

  // Choose who to show. Only switch when someone else has clearly been talking for a moment.
  const chosen = [];
  let current = null, held = 0, rival = null, run = 0;
  shot.forEach((_, i) => {
    const top = Math.max(...seen.map(p => p.talk[i]));
    const ranked = [...seen].sort((a, b) => score(b, i, top) - score(a, i, top));
    if(!current){ current = ranked[0]; held = 0; }
    const leader = ranked[0];
    if(leader !== current && score(leader, i, top) > score(current, i, top) + 0.25){
      run = leader === rival ? run + 1 : 1; rival = leader;
      if(run >= 3 && held >= 4){ for(let k = i - run + 1; k < i; k++) chosen[k] = leader; current = leader; held = run; run = 0; rival = null; }
    }else{ run = 0; rival = null; }
    chosen[i] = current; held++;
  });

  // Keep the camera still while the face stays near the middle; glide after it when it does not.
  const keys = [];
  let camera = 0, moving = false, x = 0;
  shot.forEach((s, i) => {
    const p = chosen[i], fresh = i === 0 || chosen[i-1] !== p;
    if(p.at[i]) x = p.at[i].x;
    if(fresh){
      const nearby = p.at.slice(i, i + 5).filter(Boolean);
      x = nearby.length ? median(nearby.map(f => f.x)) : p.at.filter(Boolean)[0].x;
      camera = x; moving = false;
    }else{
      const off = Math.abs(x - camera);
      if(off > view * 0.16) moving = true;
      if(off < view * 0.04) moving = false;
      if(moving) camera += (x - camera) * 0.35;
    }
    keys.push({ t: s.t, x: Math.round(pan(camera) * 10) / 10, jump: fresh });
  });
  return keys;
}

// Where the camera points at a moment, 0 (left) to 100 (right).
export function panAt(keys, t){
  let i = keys.length - 1;
  while(i > 0 && keys[i].t > t) i--;
  const a = keys[i], b = keys[i+1];
  if(!b || b.jump || t <= a.t) return a.x;
  return a.x + (b.x - a.x) * (t - a.t) / (b.t - a.t);
}

// The same path as an ffmpeg formula giving 0 to 1, with time measured from the clip's start.
export function panFormula(keys, start, end){
  const inside = keys.filter(k => k.t > start && k.t < end);
  const before = keys.filter(k => k.t <= start).pop();
  const points = [{ t: start, x: panAt(keys, start), jump: true, hold: before }, ...inside];
  const n = v => String(Math.round(v * 1e5) / 1e5);
  return "(" + points.map((a, i) => {
    const b = points[i+1], from = a.t - start, slope = b && !b.jump ? (b.x - a.x) / 100 / (b.t - a.t) : 0;
    const when = b ? `gte(t,${n(from)})*lt(t,${n(b.t - start)})` : `gte(t,${n(from)})`;
    return `${when}*(${n(a.x / 100)}${slope ? `+(${n(slope)})*(t-${n(from)})` : ""})`;
  }).join("+") + ")";   // The brackets matter: the caller multiplies the whole formula.
}

// ---- Looking at the video ----

function seek(video, t){
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => done(new Error("The video could not be read for face tracking.")), 8000);
    const done = e => { clearTimeout(timer); video.onseeked = video.onerror = null; e ? reject(e) : resolve(); };
    video.onseeked = () => done();
    video.onerror = () => done(new Error("The video could not be read for face tracking."));
    video.currentTime = t;
  });
}

function difference(a, b){
  let sum = 0;
  for(let i = 0; i < a.length; i += 4) sum += Math.abs(a[i] - b[i]) + Math.abs(a[i+1] - b[i+1]) + Math.abs(a[i+2] - b[i+2]);
  return sum / (a.length / 4 * 3);
}

// Looks through start..end and returns { from, to, keys }. keys is null when there is no face to follow.
export async function trackSpeaker(file, start, end, onProgress = () => {}){
  const finder = await getEngine();
  const video = document.createElement("video"), url = URL.createObjectURL(file);
  video.muted = true; video.playsInline = true; video.preload = "auto";
  try{
    await new Promise((resolve, reject) => { video.onloadeddata = resolve; video.onerror = () => reject(new Error("The video could not be read for face tracking.")); video.src = url; });
    const w = video.videoWidth, h = video.videoHeight, view = h * 9 / 16 / w;
    const result = { from: start, to: end, keys: null };
    if(view >= 0.98) return result;   // Already vertical.

    // Square tiles make small faces in wide shots easier to find.
    const side = Math.min(w, h), tiles = w / h > 1.25 ? [0, (w - side) / 2, w - side] : [(w - side) / 2];
    const tile = document.createElement("canvas"); tile.width = tile.height = 448;
    const tctx = tile.getContext("2d", { willReadFrequently: true });
    const tiny = document.createElement("canvas"); tiny.width = 32; tiny.height = 18;
    const sctx = tiny.getContext("2d", { willReadFrequently: true });
    const thumb = () => { sctx.drawImage(video, 0, 0, 32, 18); return sctx.getImageData(0, 0, 32, 18).data; };
    const look = () => {
      const faces = [];
      for(const left of tiles){
        tctx.drawImage(video, left, 0, side, side, 0, 0, 448, 448);
        for(const points of finder.detect(tile).faceLandmarks || []){
          let lo = 1, hi = 0;
          for(const p of points){ lo = Math.min(lo, p.x); hi = Math.max(hi, p.x); }
          const face = { x: (left + (lo + hi) / 2 * side) / w, w: (hi - lo) * side / w,
            mouth: Math.abs(points[14].y - points[13].y) / Math.max(0.001, Math.abs(points[152].y - points[10].y)), edge: lo < 0.01 || hi > 0.99 };
          if(face.w < 0.02) continue;
          const same = faces.findIndex(f => Math.abs(f.x - face.x) < Math.max(f.w, face.w) * 0.6);
          if(same < 0) faces.push(face);
          else if(faces[same].edge && !face.edge) faces[same] = face;
        }
      }
      return faces;
    };

    const samples = [];
    let previous = null;
    for(let t = start; t < end - 0.02; t += STEP){
      await seek(video, t);
      const now = thumb(), faces = look();
      let cut = false, at = t;
      if(previous && difference(previous, now) > 28){
        cut = true;
        // Narrow down the exact moment the shot changes.
        let a = t - STEP, b = t;
        for(let k = 0; k < 3; k++){
          const mid = (a + b) / 2;
          await seek(video, mid);
          const m = thumb();
          if(difference(m, previous) > difference(m, now)) b = mid; else a = mid;
        }
        at = b;
      }
      samples.push({ t: at, cut, faces });
      previous = now;
      onProgress((t - start) / (end - start));
      if(samples.length % 4 === 0) await new Promise(f => setTimeout(f));
    }
    result.keys = planPath(samples, view);
    return result;
  }finally{
    video.removeAttribute("src"); video.load();
    URL.revokeObjectURL(url);
  }
}

// Draws word-by-word captions as transparent images, using the browser's own fonts.

export const CAPTION_WIDTH = 720;
export const CAPTION_HEIGHT = 260;
export const TITLE_Y = 150;
export const TITLE_HEIGHT = 300;
export const TITLE_SECONDS = 4;
const PAD = 40;

export function groupWords(words){
  const groups = [];
  let cur = [];
  words.forEach((w, i) => {
    cur.push(w);
    const next = words[i+1];
    const chars = cur.reduce((n, x) => n + x.text.length + 1, 0);
    if(!next || cur.length >= 3 || chars + next.text.length > 20 || next.start - w.end > 0.5 || /[.?!,;:…]$/.test(w.text)){
      groups.push(cur);
      cur = [];
    }
  });
  return groups;
}

// A gap-free list of { group, active, from, to } covering 0..length. group is null when nothing is shown.
export function buildTimeline(words, clipStart, clipEnd){
  const length = clipEnd - clipStart;
  const local = words
    .filter(w => w.start >= clipStart - 0.05 && w.start < clipEnd - 0.05)
    .map(w => ({ text: w.text, start: Math.max(0, w.start - clipStart), end: Math.min(length, w.end - clipStart) }));
  const groups = groupWords(local);
  const out = [];
  let t = 0;
  const push = (group, active, to) => {
    to = Math.min(length, to);
    if(to - t < 0.02) return;
    out.push({ group, active, from: t, to });
    t = to;
  };
  groups.forEach((g, gi) => {
    if(g[0].start > t) push(null, -1, g[0].start);
    g.forEach((w, i) => {
      const nextStart = i + 1 < g.length ? g[i+1].start : (groups[gi+1]?.[0].start ?? length);
      push(g, i, i + 1 < g.length ? nextStart : Math.min(nextStart, Math.max(w.end, w.start + 0.25) + 0.3));
    });
  });
  if(length - t >= 0.02) push(null, -1, length);
  return out;
}

export function draw(ctx, group, active, colour){
  ctx.clearRect(0, 0, CAPTION_WIDTH, CAPTION_HEIGHT);
  if(!group) return;
  const texts = group.map(w => w.text.replace(/[.,;:…]+$/, "").toUpperCase());
  let size = 76, lines;
  for(; size >= 30; size -= 4){
    ctx.font = `900 ${size}px "Arial Black", "Segoe UI Black", Impact, Arial, sans-serif`;
    const space = ctx.measureText(" ").width;
    lines = [{ items: [], width: 0 }];
    texts.forEach((text, i) => {
      const width = ctx.measureText(text).width;
      let line = lines[lines.length-1];
      if(line.items.length && line.width + space + width > CAPTION_WIDTH - PAD * 2){
        line = { items: [], width: 0 };
        lines.push(line);
      }
      if(line.items.length) line.width += space;
      line.items.push({ text, i, x: line.width });
      line.width += width;
    });
    if(lines.length <= 2 && lines.every(l => l.width <= CAPTION_WIDTH - PAD * 2)) break;
  }
  const lineHeight = size * 1.2;
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  ctx.lineWidth = Math.max(8, size * 0.2);
  ctx.strokeStyle = "#000";
  lines.forEach((line, row) => {
    const left = (CAPTION_WIDTH - line.width) / 2;
    const y = CAPTION_HEIGHT / 2 + (row - (lines.length - 1) / 2) * lineHeight;
    line.items.forEach(item => ctx.strokeText(item.text, left + item.x, y));
    line.items.forEach(item => {
      ctx.fillStyle = item.i === active ? colour : "#fff";
      ctx.fillText(item.text, left + item.x, y);
    });
  });
}

// Headline shown over the first few seconds: black text on white boxes.
export function drawTitle(ctx, text){
  ctx.clearRect(0, 0, CAPTION_WIDTH, TITLE_HEIGHT);
  let size = 54, lines;
  for(; size >= 26; size -= 4){
    ctx.font = `800 ${size}px "Segoe UI", Inter, Arial, sans-serif`;
    lines = [""];
    for(const word of text.trim().split(/\s+/)){
      const next = (lines[lines.length-1] + " " + word).trim();
      if(lines[lines.length-1] && ctx.measureText(next).width > CAPTION_WIDTH - 140) lines.push(word);
      else lines[lines.length-1] = next;
    }
    if(lines.length <= 3 && lines.every(l => ctx.measureText(l).width <= CAPTION_WIDTH - 140)) break;
  }
  const row = size * 1.45, top = (TITLE_HEIGHT - row * lines.length) / 2;
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#fff";
  lines.forEach((l, i) => {
    const w = ctx.measureText(l).width + 44;
    ctx.beginPath(); ctx.roundRect((CAPTION_WIDTH - w) / 2, top + i * row - 1, w, row + 2, 14); ctx.fill();
  });
  ctx.fillStyle = "#111";
  lines.forEach((l, i) => ctx.fillText(l, (CAPTION_WIDTH - ctx.measureText(l).width) / 2, top + (i + 0.52) * row));
}

// scale is 1 for 720p video and 1.5 for 1080p, so the text is drawn sharp at either size.
export async function makeTitleFile(text, path, scale = 1){
  const canvas = document.createElement("canvas");
  canvas.width = CAPTION_WIDTH * scale; canvas.height = TITLE_HEIGHT * scale;
  const ctx = canvas.getContext("2d");
  ctx.scale(scale, scale);
  drawTitle(ctx, text);
  const blob = await new Promise(done => canvas.toBlob(done, "image/png"));
  return { path, data: new Uint8Array(await blob.arrayBuffer()) };
}

// Returns the images plus an ffmpeg "concat" playlist that times them.
export async function makeCaptionFiles(words, clip, colour, folder, scale = 1){
  const timeline = buildTimeline(words, clip.start, clip.end);
  if(!timeline.some(t => t.group)) return null;
  const canvas = document.createElement("canvas");
  canvas.width = CAPTION_WIDTH * scale;
  canvas.height = CAPTION_HEIGHT * scale;
  const ctx = canvas.getContext("2d");
  ctx.scale(scale, scale);
  const files = [];
  let list = "ffconcat version 1.0\n", blank = null, last = "";
  for(const item of timeline){
    let name = item.group ? null : blank;
    if(!name){
      name = "c" + files.length + ".png";
      draw(ctx, item.group, item.active, colour);
      const blob = await new Promise(done => canvas.toBlob(done, "image/png"));
      files.push({ path: folder + "/" + name, data: new Uint8Array(await blob.arrayBuffer()) });
      if(!item.group) blank = name;
    }
    list += `file ${name}\nduration ${(item.to - item.from).toFixed(3)}\n`;
    last = name;
  }
  list += `file ${last}\n`;
  files.push({ path: folder + "/list.txt", data: new TextEncoder().encode(list) });
  return files;
}

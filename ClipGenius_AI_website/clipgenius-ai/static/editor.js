// The clip editor and the quick-post panel.
import { groupWords, buildTimeline, draw, drawTitle, CAPTION_WIDTH, CAPTION_HEIGHT, TITLE_Y, TITLE_SECONDS } from "/static/captions.js?v=3";

import { trackSpeaker, panAt } from "/static/track.js?v=2";

const el = id => document.getElementById(id);
const time = s => Math.floor(s / 60) + ":" + (s % 60).toFixed(1).padStart(4, "0");
const MIN = 1, MAX = 180, MARGIN = 30;
const inRange = (w, d) => w.start >= d.start - 0.05 && w.start < d.end - 0.05;

// Replace the text of a run of words. Timing is kept word for word when the count is unchanged.
export function editWords(words, group, text){
  const parts = text.trim().split(/\s+/).filter(Boolean);
  const at = words.indexOf(group[0]);
  const from = group[0].start, to = group[group.length-1].end, step = (to - from) / (parts.length || 1);
  const fresh = parts.map((t, i) => parts.length === group.length ? { ...group[i], text: t } : { text: t, start: from + i * step, end: from + (i + 1) * step });
  return [...words.slice(0, at), ...fresh, ...words.slice(at + group.length)];
}

let close = null;

// onSave(draft) re-renders the clip and resolves when finished.
export function openEditor(clip, file, duration, onSave){
  const d = { ...clip, words: clip.words };
  const box = el("editor"), video = el("edVideo"), layer = el("edLayer"), back = el("edBack");
  const ctx = layer.getContext("2d"), bctx = back.getContext("2d");
  const url = URL.createObjectURL(file);
  let timeline = [], frame = 0, open = true;
  video.src = url;
  video.currentTime = d.start;
  el("edNote").textContent = "";

  const low = Math.max(0, clip.start - MARGIN), high = Math.min(duration, clip.end + MARGIN);
  for(const id of ["edStart", "edEnd"]){ el(id).min = low; el(id).max = high; el(id).step = 0.1; }

  const refresh = () => {
    el("edStart").value = d.start; el("edEnd").value = d.end;
    el("edStartText").textContent = time(d.start); el("edEndText").textContent = time(d.end);
    el("edLength").textContent = (d.end - d.start).toFixed(1) + " seconds";
    timeline = d.colour ? buildTimeline(d.words, d.start, d.end) : [];
    video.style.objectFit = d.framing === "fit" ? "contain" : "cover";
    back.hidden = d.framing !== "fit";
    el("edCropRow").hidden = d.framing !== "fill";
    el("edCaptionRow").hidden = !d.colour || !d.words.length;
  };
  const listWords = () => {
    const list = el("edWords");
    list.replaceChildren();
    for(const group of groupWords(d.words.filter(w => inRange(w, d)))){
      const input = document.createElement("input");
      input.value = group.map(w => w.text).join(" ");
      input.setAttribute("aria-label", "Caption at " + time(group[0].start));
      input.onfocus = () => { video.pause(); video.currentTime = group[0].start + 0.05; };
      input.onchange = () => { d.words = editWords(d.words, group, input.value); refresh(); listWords(); };
      list.appendChild(input);
    }
  };
  const paint = () => {
    if(!open) return;
    if(!video.paused && video.currentTime >= d.end){ video.pause(); video.currentTime = d.start; }
    const pan = d.framing === "fill" ? d.cropX : d.framing === "follow" && d.path?.keys ? panAt(d.path.keys, video.currentTime) : 50;
    video.style.objectPosition = pan + "% 50%";
    ctx.clearRect(0, 0, 720, 1280);
    const t = video.currentTime - d.start;
    const now = timeline.find(x => x.group && t >= x.from && t < x.to);
    if(now){ ctx.save(); ctx.translate(0, d.captionY); draw(ctx, now.group, now.active, d.colour); ctx.restore(); }
    if(d.hook && t < TITLE_SECONDS){ ctx.save(); ctx.translate(0, TITLE_Y); drawTitle(ctx, d.hook); ctx.restore(); }
    if(d.framing === "fit" && video.videoWidth){
      const scale = Math.max(90 / video.videoWidth, 160 / video.videoHeight), w = video.videoWidth * scale, h = video.videoHeight * scale;
      bctx.drawImage(video, (90 - w) / 2, (160 - h) / 2, w, h);
    }
    el("edPlay").textContent = video.paused ? "Play clip" : "Pause";
    frame = requestAnimationFrame(paint);
  };

  el("edStart").oninput = e => { d.start = Math.min(Math.max(Number(e.target.value), d.end - MAX), d.end - MIN); video.pause(); video.currentTime = d.start; refresh(); };
  el("edEnd").oninput = e => { d.end = Math.max(Math.min(Number(e.target.value), d.start + MAX), d.start + MIN); video.pause(); video.currentTime = Math.max(d.start, d.end - 0.1); refresh(); };
  el("edStart").onchange = el("edEnd").onchange = listWords;
  el("edPlay").onclick = () => {
    if(!video.paused) return video.pause();
    if(video.currentTime < d.start || video.currentTime >= d.end - 0.15) video.currentTime = d.start;
    video.play();
  };
  el("edHook").value = d.hook; el("edHook").oninput = e => { d.hook = e.target.value.trim(); if(d.hook && video.paused) video.currentTime = d.start + 0.1; };
  el("edColour").value = d.colour; el("edColour").onchange = e => { d.colour = e.target.value; refresh(); };
  el("edHeight").value = d.captionY; el("edHeight").oninput = e => { d.captionY = Number(e.target.value); };
  el("edFraming").value = d.framing; el("edFraming").onchange = async e => {
    d.framing = e.target.value; refresh();
    if(d.framing !== "follow" || d.path) return;
    const { start, end } = d;
    el("edSave").disabled = true;
    try{
      d.path = await trackSpeaker(file, start, end, s => { if(open) el("edNote").textContent = "Finding the person talking… " + Math.round(s * 100) + "%"; });
      if(open) el("edNote").textContent = d.path.keys ? "" : "No face was found in this clip, so it stays in the centre.";
    }catch(_){ if(open) el("edNote").textContent = "Face tracking could not start."; }
    finally{ if(open) el("edSave").disabled = false; }
  };
  el("edQuality").value = d.quality; el("edQuality").onchange = e => { d.quality = e.target.value; };
  el("edCrop").value = d.cropX; el("edCrop").oninput = e => { d.cropX = Number(e.target.value); refresh(); };

  close = () => {
    if(!open) return;
    open = false; close = null;
    cancelAnimationFrame(frame);
    video.pause(); video.removeAttribute("src"); video.load();
    URL.revokeObjectURL(url);
    if(box.open) box.close();
  };
  box.onclose = () => close?.();
  box.oncancel = e => { if(el("edSave").disabled) e.preventDefault(); };
  el("edCancel").onclick = () => close?.();
  el("edSave").onclick = async () => {
    video.pause();
    if(box.contains(document.activeElement)) document.activeElement.blur();   // commits a caption still being typed
    el("edSave").disabled = el("edCancel").disabled = true;
    el("edNote").textContent = "Saving your changes…";
    try{ await onSave(d, text => { el("edNote").textContent = text; }); close?.(); }
    catch(e){ el("edNote").textContent = "That did not work: " + (e?.message || e); }
    finally{ el("edSave").disabled = el("edCancel").disabled = false; }
  };
  refresh(); listWords();
  box.showModal();
  paint();
}

const PLACES = { TikTok: "https://www.tiktok.com/upload", YouTube: "https://www.youtube.com/upload", Instagram: "https://www.instagram.com/" };
const THEN = {
  TikTok: "choose the downloaded clip, paste the caption and post.",
  YouTube: "choose the downloaded clip and paste the caption as the title. Vertical clips up to 3 minutes become Shorts.",
  Instagram: "press Create (the plus), choose the downloaded clip and paste the caption. It posts as a Reel."
};

export function openPost(clip, blob, filename, save){
  const box = el("post"), caption = el("postText"), note = el("postNote");
  caption.value = (clip.hook || clip.title || "").replace(/…$/, "") + (clip.postTag ?? " #shorts #fyp");
  note.textContent = "";
  const file = new File([blob], filename, { type: "video/mp4" });
  const canShare = !!navigator.canShare?.({ files: [file] });
  el("postShare").hidden = !canShare;
  el("postShare").onclick = async () => {
    navigator.clipboard?.writeText(caption.value).catch(() => {});
    try{ await navigator.share({ files: [file], text: caption.value }); }
    catch(e){ if(e.name !== "AbortError") note.textContent = "Sharing is not available here. Use a button below instead."; }
  };
  for(const [site, address] of Object.entries(PLACES)) el("post" + site).onclick = () => {
    const copied = navigator.clipboard ? navigator.clipboard.writeText(caption.value).then(() => true, () => false) : Promise.resolve(false);
    save();
    window.open(address, "_blank", "noopener");
    copied.then(ok => { note.textContent = "Clip downloaded" + (ok ? " and caption copied" : ". Copy the caption above") + ". In the " + site + " tab, " + THEN[site]; });
  };
  el("postClose").onclick = () => box.close();
  box.showModal();
}

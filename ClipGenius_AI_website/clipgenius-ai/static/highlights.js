// Free, rule-based highlight picking. No API and no network access.

const HOOKS = /\b(here'?s (why|how|what|the)|the (secret|truth|problem|reason|biggest|best|worst|craziest|first thing)|nobody (tells|talks|knows)|no one (tells|talks|knows)|you won'?t believe|did you know|what if|imagine|let me tell you|i'?ll never forget|i (was|got) so|the moment|this is (why|how|the)|stop (doing|trying)|never (do|ever)|most people|if you (want|ever|are|have)|one day|turns out|biggest mistake)\b/i;
const STRONG = new Set("amazing insane crazy unbelievable incredible shocking secret mistake never always worst best love hate money million billion thousand free dead died fight scared afraid hilarious funny laugh cry wrong truth lie lied failed fail win won lost dangerous illegal genius stupid perfect impossible huge finally suddenly literally actually wow hell damn god changed life".split(" "));
const FILLER = new Set("um uh erm hmm er".split(" "));
const WEAK_START = /^(and|but|so|because|or|then|also|which|that|it|he|she|they|him|her|them|yeah|okay|ok|um|uh|well)\b/i;
const PROMO = /\b(sponsor|sponsored|subscribe|like button|link in the (description|bio)|promo code|discount code|patreon|merch)\b/i;
const clean = w => w.toLowerCase().replace(/[^\p{L}\p{N}']/gu, "");

export function toSentences(words){
  const out = [];
  let cur = [];
  const flush = () => {
    if(!cur.length) return;
    out.push({ start: cur[0].start, end: cur[cur.length-1].end, words: cur, text: cur.map(w => w.text).join(" ") });
    cur = [];
  };
  words.forEach((w, i) => {
    cur.push(w);
    const next = words[i+1];
    if(!next || /[.?!…。？！]["'”’)]*$/.test(w.text) || next.start - w.end > 0.8 || cur.length >= 35) flush();
  });
  return out;
}

function average(a){ return a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0; }

function scoreWindow(sentences, target, loudness, typicalLoudness){
  const start = sentences[0].start, end = sentences[sentences.length-1].end;
  const length = end - start;
  const words = sentences.flatMap(s => s.words);
  const text = words.map(w => w.text).join(" ");
  const opening = words.slice(0, 14).map(w => w.text).join(" ");
  const reasons = [];
  let score = 0;

  if(HOOKS.test(opening)){ score += 20; reasons.push("strong opening"); }
  if(sentences[0].text.trim().endsWith("?")){ score += 14; reasons.push("opens with a question"); }
  else if(text.includes("?")) score += 4;
  if(/\d/.test(opening)) score += 5;
  if(/\byou(r|'re)?\b/i.test(opening)) score += 4;
  if(WEAK_START.test(opening)) score -= 10;

  const strong = words.filter(w => STRONG.has(clean(w.text))).length;
  score += Math.min(18, strong / length * 120);
  if(strong >= 3) reasons.push("emotive language");

  const talking = words.reduce((t, w) => t + Math.max(0, Math.min(1, w.end - w.start)), 0) / length;
  score += Math.min(1, talking / 0.8) * 14;
  if(words.length / length > 2.9) reasons.push("fast-paced");

  score -= Math.min(10, words.filter(w => FILLER.has(clean(w.text))).length / words.length * 100);
  if(PROMO.test(text)) score -= 25;

  const levels = loudness.slice(Math.floor(start), Math.ceil(end));
  if(levels.length && typicalLoudness > 0){
    const mean = average(levels) / typicalLoudness, peak = Math.max(...levels) / typicalLoudness;
    score += Math.max(-8, Math.min(12, (mean - 1) * 25)) + Math.max(0, Math.min(8, (peak - 1.5) * 8));
    if(mean > 1.25 || peak > 2.2) reasons.push("high energy");
  }
  if(/[.?!…]["'”’)]*$/.test(text)) score += 6;
  score -= Math.abs(length - target) / target * 12;
  return { score, reasons };
}

function takeBest(candidates, count){
  const picked = [];
  for(const c of [...candidates].sort((a, b) => b.score - a.score)){
    if(picked.length >= count) break;
    if(picked.every(p => c.end <= p.start || c.start >= p.end)) picked.push(c);
  }
  return picked;
}

function shorten(text, max = 70){
  text = text.trim();
  if(text.length <= max) return text;
  return text.slice(0, max).replace(/\s+\S*$/, "") + "…";
}

// heard: optional list of [from, to] ranges that were listened to. Clips never cross a part that was skipped.
export function pickFromSpeech({ words, loudness, duration, target, count, heard = null }){
  const sentences = toSentences(words);
  const typical = average(loudness.filter(v => v > 0.003));
  const candidates = [];
  for(let i = 0; i < sentences.length; i++){
    for(let j = i; j < sentences.length; j++){
      const length = sentences[j].end - sentences[i].start;
      if(heard && !heard.some(([from, to]) => sentences[i].start >= from - 0.1 && sentences[j].end <= to + 0.1)) break;
      if(length > target * 1.2) break;
      if(length < target * 0.6) continue;
      const group = sentences.slice(i, j + 1);
      const { score, reasons } = scoreWindow(group, target, loudness, typical);
      // Small breathing room, without running into neighbouring words.
      const before = i ? sentences[i-1].end : 0;
      const after = j + 1 < sentences.length ? sentences[j+1].start : duration;
      candidates.push({
        start: Math.max(0, before, sentences[i].start - 0.2),
        end: Math.min(duration, Math.max(sentences[j].end, Math.min(after, sentences[j].end + 0.4))),
        score, reasons, title: shorten(sentences[i].text)
      });
    }
  }
  return takeBest(candidates, count);
}

export function pickFromLoudness({ loudness, duration, target, count }){
  const candidates = [];
  for(let s = 0; s + target <= duration + 0.01; s += 2){
    candidates.push({ start: s, end: Math.min(duration, s + target), score: average(loudness.slice(s, Math.ceil(s + target))), reasons: ["loudest section"], title: "" });
  }
  return takeBest(candidates, count);
}

export function pickEvenly({ duration, target, count }){
  const n = Math.min(count, Math.max(1, Math.floor(duration / target)));
  const room = Math.max(0, duration - target);
  return Array.from({ length: n }, (_, i) => {
    const start = n === 1 ? 0 : room * i / (n - 1);
    return { start, end: start + target, reasons: ["evenly spaced"], title: "" };
  });
}

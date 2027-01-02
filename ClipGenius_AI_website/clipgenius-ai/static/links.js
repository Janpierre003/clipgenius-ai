// Works out what a pasted link is. Streaming sites only offer downloads to a video's owner,
// so for those we point to the owner's official download page.

const on = (host, ...domains) => domains.some(d => host === d || host.endsWith("." + d));
const OWN = "This works for videos on your own channel. For someone else's video, ask them for the file and permission to use it.";

export function readLink(text){
  text = text.trim();
  if(!text) return { type: "error", message: "Paste a link first." };
  let url;
  try{ url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(text) ? text : "https://" + text); }catch(_){}
  if(!url || !/^https?:$/.test(url.protocol) || !url.hostname.includes("."))
    return { type: "error", message: "That does not look like a web link. Copy the full address and try again." };
  let host = url.hostname.toLowerCase();

  // Links copied from Google results or Gmail wrap the real address.
  if(/^(www\.)?google\.[a-z.]+$/.test(host) && url.pathname === "/url"){
    const inner = url.searchParams.get("q") || url.searchParams.get("url");
    if(inner && inner !== text) return readLink(inner);
  }
  if(on(host, "drive.google.com", "docs.google.com", "drive.usercontent.google.com")){
    if(/\/folders\//.test(url.pathname)) return { type: "error", message: "That is a Google Drive folder. Open it, then copy the link of one video." };
    const id = (url.pathname.match(/\/file\/(?:u\/\d+\/)?d\/([\w-]+)/) || [])[1] || url.searchParams.get("id") || "";
    if(!/^[\w-]{15,}$/.test(id)) return { type: "error", message: "That Google link is not a video file. In Google Drive, choose Share on the video, then Copy link." };
    return { type: "drive", site: "Google Drive", id, resourceKey: url.searchParams.get("resourcekey") || "",
      button: "Download from Google Drive", open: "https://drive.google.com/uc?export=download&id=" + id,
      steps: ["Press the button below to download the video."], note: "If Google says you need access, sign in to the account that owns the video." };
  }
  if(on(host, "photos.google.com", "photos.app.goo.gl"))
    return { type: "steps", site: "Google Photos", note: "", button: "Open Google Photos", open: url.href,
      steps: ["Open the video in Google Photos.", "Click the three dots at the top, then Download."] };

  if(on(host, "youtube.com", "youtu.be")){
    const id = (on(host, "youtu.be") ? url.pathname.slice(1) : url.searchParams.get("v") || (url.pathname.match(/^\/(?:shorts|live|embed)\/([^/]+)/) || [])[1] || "").split("/")[0];
    return { type: "steps", site: "YouTube", note: OWN, button: "Open YouTube Studio",
      open: /^[\w-]{11}$/.test(id) ? "https://studio.youtube.com/video/" + id + "/edit" : "https://studio.youtube.com/",
      steps: ["Open YouTube Studio and sign in.", "Go to Content and find the video.", "Click the three dots next to it, then Download."] };
  }
  if(on(host, "twitch.tv"))
    return { type: "steps", site: "Twitch", note: OWN, button: "Open Twitch dashboard", open: "https://dashboard.twitch.tv/",
      steps: ["Open your Creator Dashboard and sign in.", "Go to Content, then Video Producer.", "Click the three dots next to the stream, then Download."] };
  if(on(host, "kick.com"))
    return { type: "steps", site: "Kick", note: OWN, button: "Open Kick dashboard", open: "https://dashboard.kick.com/studio/vods",
      steps: ["On a computer, open your Creator Dashboard and sign in.", "Go to Studio, then VODs.", "Find the stream, click Download and choose a quality."] };
  const other = [["TikTok", "tiktok.com"], ["Instagram", "instagram.com"], ["Facebook", "facebook.com", "fb.watch"], ["X", "x.com", "twitter.com"], ["Vimeo", "vimeo.com"], ["Rumble", "rumble.com"]].find(([, ...d]) => on(host, ...d));
  if(other)
    return { type: "steps", site: other[0], note: OWN, button: "", open: "",
      steps: ["Find your original video file, or save your own video from your " + other[0] + " account."] };

  if(/\.(mp4|m4v|mov|webm|mkv)$/i.test(url.pathname)){
    let name = url.pathname.split("/").pop();
    try{ name = decodeURIComponent(name); }catch(_){}
    return { type: "file", url: url.href, name };
  }
  return { type: "error", message: "This link is a web page, not a video file. Download the video to your device, then add it above." };
}

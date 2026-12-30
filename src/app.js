"use strict";
const $ = (id) => document.getElementById(id);
const message = (text) => ($("status").textContent = text);
const model = { file: "zh.tzf", lang: "zh-Hant" };
const player = $("player"),
  out = $("out");
let worker,
  state = "init",
  recording,
  chunks = [],
  samples = 0,
  words = [],
  follow = true,
  dirty = false;
const time = (s) =>
  String(Math.floor(s / 60)).padStart(2, "0") +
  ":" +
  String(Math.floor(s % 60)).padStart(2, "0");
function view(next, text) {
  state = next;
  const home = ["init", "idle"].includes(next);
  $("home").hidden = !home;
  $("sheet").hidden = home;
  $("file").disabled = $("drop").disabled = next !== "idle";
  $("mic").disabled = next !== "idle" || !navigator.mediaDevices?.getUserMedia;
  $("live").hidden = !["live", "paused"].includes(next);
  $("actions").hidden = next !== "done";
  $("progress").hidden = $("cancel").hidden = next !== "file";
  player.hidden = next !== "done" || !player.src;
  $("save").hidden = next !== "done" || !chunks.length;
  $("copy").disabled = $("txt").disabled = !words.length;
  message(text);
}
async function unpack(id) {
  const blocks =
    id === "zh" ? document.querySelectorAll("[data-model]") : [$(id)];
  const parts = Array.from(blocks, ({ textContent }) =>
    Uint8Array.fromBase64
      ? Uint8Array.fromBase64(textContent)
      : Uint8Array.from(atob(textContent), (c) => c.charCodeAt(0)),
  );
  return new Response(
    new Blob(parts).stream().pipeThrough(new DecompressionStream("gzip")),
  ).arrayBuffer();
}
async function engine() {
  const fast = await unpack("fast");
  return WebAssembly.validate(fast) ? fast : unpack("wasm");
}
async function boot() {
  $("loading").dataset.started = "true";
  $("loading").hidden = false;
  $("loadbar").removeAttribute("value");
  $("percent").textContent = "準備中…";
  view("init", "");
  try {
    const [wasm, vad, buf, para] = await Promise.all([
      engine(),
      unpack("vad"),
      unpack("zh"),
      unpack("para"),
    ]);
    const url = URL.createObjectURL(
      new Blob([$("worker").textContent], { type: "text/javascript" }),
    );
    worker = new Worker(url);
    worker.addEventListener("message", () => URL.revokeObjectURL(url), {
      once: true,
    });
    worker.onmessage = receive;
    worker.onerror = fail;
    worker.postMessage({ type: "init", wasm, vad, para }, [wasm, vad, para]);
    worker.postMessage({ type: "model", ...model, buf }, [buf]);
  } catch {
    fail();
  }
}
function fail() {
  $("loading").hidden = true;
  worker?.terminate();
  worker = null;
  if (state === "init")
    return message("無法啟動。請用新版 Chrome 或 Edge 重開。");
  if (recording) finishAudio();
  render();
  view("done", "轉錄中斷，請先存檔。");
}
function receive({ data: m }) {
  switch (m.type) {
    case "error":
      fail();
      break;
    case "loaded":
      $("loading").hidden = true;
      view(
        "idle",
        navigator.mediaDevices?.getUserMedia ? "" : "無法錄音，請選擇音檔。",
      );
      break;
    case "progress":
      $("progress").value = m.done;
      message("轉錄中 " + Math.round(m.done * 100) + "%");
      break;
    case "events": {
      if (!m.ev.length) return;
      let pending = [],
        changed = false;
      for (const e of m.ev) {
        if (e.type === "replace") words = [];
        if (e.type === "commit" || e.type === "replace") {
          words.push(...e.words);
          pending = [];
          changed = true;
        }
        if (e.type === "partial") pending = [...e.open, ...e.tail];
      }
      if (changed) render(false);
      updateDraft(pending);
      break;
    }
    case "filedone":
    case "stopped": {
      render();
      const speed =
        m.rtf > 0 && Number.isFinite(1 / m.rtf)
          ? " · " + (1 / m.rtf).toFixed(1) + "× 即時速度"
          : "";
      view(
        "done",
        words.length
          ? "轉錄完成" + speed + "，關閉前請存檔。"
          : "未辨識到語音。",
      );
      break;
    }
  }
}
function render(playable = true) {
  const fragment = document.createDocumentFragment();
  let line,
    span,
    start,
    previous,
    separator = "";
  for (const w of words) {
    if (!w.text.trim()) {
      if (w.text.includes("\n"))
        separator = w.text.includes("\n\n") ? "\n\n" : "\n";
      continue;
    }
    // Keep time anchors near sentence boundaries without forcing TXT paragraphs.
    const anchor = w.start - start >= 18 && /[。！？.!?]$/u.test(previous);
    if (!span || separator || anchor) {
      start = w.start;
      line = document.createElement("p");
      const button = document.createElement("button");
      button.className = "stamp";
      button.textContent = time(start);
      button.dataset.time = start;
      button.disabled = !playable || !player.src;
      button.setAttribute("aria-label", "從 " + time(start) + " 回聽");
      span = document.createElement("span");
      span.className = "words";
      if (separator === "\n\n") line.className = "paragraph";
      span.dataset.before = separator || (previous && !w.join ? " " : "");
      separator = "";
      line.append(button, span);
      fragment.append(line);
    }
    previous = w.text;
    if (span.hasChildNodes() && !w.join) span.append(" ");
    if (playable && player.src) {
      const token = document.createElement("span");
      token.className = "token";
      token.dataset.time = w.start;
      token.textContent = w.text;
      span.append(token);
    } else span.append(w.text);
  }
  out.replaceChildren(fragment);
  if (follow) out.scrollTop = out.scrollHeight;
}
function updateDraft(pending) {
  out.querySelector(".tail")?.remove();
  if (pending.length) {
    const draft = document.createElement("span");
    draft.className = "tail";
    draft.textContent = pending
      .map((w) => (w.join ? "" : " ") + w.text)
      .join("");
    out.append(draft);
  }
  if (follow) out.scrollTop = out.scrollHeight;
}
out.onscroll = () =>
  (follow = out.scrollHeight - out.scrollTop - out.clientHeight < 48);
out.onclick = async (e) => {
  if (state !== "done" || !player.src || !e.target.matches(".stamp,.token"))
    return;
  if (e.target.matches(".token") && !window.getSelection()?.isCollapsed) return;
  player.currentTime = Number(e.target.dataset.time);
  try {
    await player.play();
  } catch {
    message("瀏覽器無法播放此音檔。");
  }
};
player.ontimeupdate = () => {
  let current;
  for (const b of out.querySelectorAll(".stamp")) {
    if (+b.dataset.time > player.currentTime) break;
    current = b.parentElement;
  }
  out.querySelector(".playing")?.classList.remove("playing");
  current?.classList.add("playing");
};
async function importFile(file) {
  if (state !== "idle" || !file) return;
  $("name").textContent = file.name;
  $("progress").value = 0;
  view("file", "讀取中…");
  const job = worker;
  try {
    const data = await file.arrayBuffer();
    if (job !== worker) return;
    const context = new OfflineAudioContext(1, 1, 16000);
    const decoded = await context.decodeAudioData(data);
    if (job !== worker) return;
    const x = new Float32Array(decoded.length);
    for (let i = 0; i < decoded.numberOfChannels; i++) {
      const channel = decoded.getChannelData(i);
      for (let j = 0; j < x.length; j++)
        x[j] += channel[j] / decoded.numberOfChannels;
    }
    player.src = URL.createObjectURL(file);
    $("clock").textContent = time(decoded.duration);
    worker.postMessage({ type: "file", ...model, x }, [x.buffer]);
    dirty = true;
    message("轉錄中…");
  } catch (error) {
    if (job !== worker) return;
    const unreadable = [
      "NotFoundError",
      "NotReadableError",
      "SecurityError",
    ].includes(error.name);
    view(
      "idle",
      unreadable
        ? "讀取失敗，請先存到本機再試。"
        : "無法解碼。請試 WAV、MP3 或分段匯入。",
    );
  }
}
$("drop").onclick = () => $("file").click();
$("file").onchange = (e) => {
  importFile(e.target.files[0]);
  e.target.value = "";
};
document.ondragover = (e) => {
  e.preventDefault();
  $("drop").classList.add("over");
};
document.ondragleave = () => $("drop").classList.remove("over");
document.ondrop = (e) => {
  e.preventDefault();
  document.ondragleave();
  importFile(e.dataTransfer.files[0]);
};
$("cancel").onclick = () => {
  worker.terminate();
  worker = null;
  render();
  view("done", "已取消，已完成段落仍保留。");
};
$("mic").onclick = async () => {
  view("init", "請允許使用麥克風…");
  try {
    recording = await openMic(true, (x) => {
      if (state !== "live") return;
      chunks.push(x.slice());
      samples += x.length;
      $("clock").textContent = time(samples / 16000);
      let peak = 0;
      for (const v of x) peak = Math.max(peak, Math.abs(v));
      $("level").value = Math.min(1, peak * 5);
      worker.postMessage({ type: "audio", x }, [x.buffer]);
    });
    recording.stream.getAudioTracks()[0].onended = stopRecording;
    worker.postMessage({ type: "start", ...model });
    $("name").textContent = "錄音中";
    $("clock").textContent = "00:00";
    $("pause").textContent = "暫停";
    dirty = true;
    view("live", "請保持畫面開啟。");
  } catch {
    view("idle", "請允許麥克風權限或選擇音檔。");
  }
};
$("pause").onclick = () => {
  const pause = state === "live";
  recording.stream.getAudioTracks()[0].enabled = !pause;
  $("name").textContent = pause ? "已暫停" : "錄音中";
  $("pause").textContent = pause ? "繼續" : "暫停";
  $("level").value = 0;
  view(pause ? "paused" : "live", pause ? "" : "請保持畫面開啟。");
};
function finishAudio() {
  closeMic(recording);
  recording = null;
  $("name").textContent = "我的錄音";
  if (chunks.length) player.src = URL.createObjectURL(wav(chunks));
}
function stopRecording() {
  if (!recording) return;
  view("finishing", "整理中…");
  finishAudio();
  worker.postMessage({ type: "stop" });
}
$("stop").onclick = stopRecording;
const text = () =>
  Array.from(
    out.querySelectorAll(".words"),
    (s) => s.dataset.before + s.textContent,
  ).join("");
function download(blob, name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
$("txt").onclick = () => {
  download(
    new Blob([text()], { type: "text/plain;charset=utf-8" }),
    "VoiceNote.txt",
  );
  if (!chunks.length) dirty = false;
};
$("save").onclick = () => download(wav(chunks), "VoiceNote.wav");
$("copy").onclick = async () => {
  const content = text();
  try {
    await navigator.clipboard.writeText(content);
    message("已複製");
  } catch {
    const box = document.createElement("textarea");
    box.value = content;
    box.readOnly = true;
    box.style.width = "100%";
    $("actions").after(box);
    box.select();
    box.onblur = () => box.remove();
    message("請按 Ctrl+C 或使用選單複製。");
  }
};
$("again").onclick = () => {
  if (dirty && !confirm("清除逐字稿和錄音，重新開始？")) return;
  player.pause();
  if (player.src) URL.revokeObjectURL(player.src);
  player.removeAttribute("src");
  player.load();
  chunks = [];
  samples = 0;
  words = [];
  follow = true;
  dirty = false;
  $("clock").textContent = "";
  out.replaceChildren();
  if (worker) view("idle", "");
  else boot();
};
window.onbeforeunload = (e) => {
  if (dirty) {
    e.preventDefault();
    e.returnValue = true;
  }
};
$("help").onclick = () => $("manual").showModal();
if (location.protocol === "https:" || location.protocol === "http:") {
  $("download").href = location.href;
  $("download").hidden = false;
}
boot();

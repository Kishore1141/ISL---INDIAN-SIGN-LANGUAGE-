// ISL-Voice front end: gloss input with autocomplete, translation, speech, heatmap, history, metrics.
(function () {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const COMMON = ["ME", "YOU", "WANT", "GO", "TOMORROW", "TODAY", "YESTERDAY", "DOCTOR", "MEDICINE",
    "PLEASE", "WHAT", "WHERE", "NOT", "FRIEND", "MY", "NAME", "FOOD", "WATER", "TRAIN", "TICKET", "HELP",
    "LIKE", "HAVE", "PAIN", "HOME"];
  const HISTORY_KEY = "isl-voice-history";
  const THEME_KEY = "isl-voice-theme";

  let vocab = [];
  let lastGloss = "";
  let lastSentence = "";
  let suggestIndex = -1;

  const input = $("gloss-input");
  const suggest = $("suggest");
  const output = $("output");

  // ----- helpers -----
  async function postJSON(url, body) {
    const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || ("Request failed (" + res.status + ")"));
    return data;
  }
  function loadHistory() {
    try { return JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]"); } catch (e) { return []; }
  }
  function saveHistory(items) {
    try { localStorage.setItem(HISTORY_KEY, JSON.stringify(items.slice(0, 10))); } catch (e) { /* storage may be blocked */ }
  }
  function escapeHTML(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[c]));
  }

  // ----- vocabulary and chips -----
  async function loadVocab() {
    try {
      const res = await fetch("/vocab");
      vocab = res.ok ? await res.json() : [];
    } catch (e) { vocab = []; }
    const chips = $("chips");
    chips.innerHTML = "<span class='label muted'>Tap to add:</span>";
    COMMON.filter((t) => vocab.includes(t)).forEach((t) => {
      const b = document.createElement("button");
      b.type = "button"; b.className = "chip"; b.textContent = t;
      b.addEventListener("click", () => appendToken(t));
      chips.appendChild(b);
    });
  }
  function appendToken(token) {
    const parts = input.value.trim().split(/\s+/).filter(Boolean);
    parts.push(token);
    input.value = parts.join(" ");
    input.focus();
    hideSuggest();
  }

  // ----- autocomplete -----
  function currentPrefix() {
    const parts = input.value.split(/\s+/);
    return (parts[parts.length - 1] || "").toUpperCase();
  }
  function showSuggest() {
    const prefix = currentPrefix();
    const items = prefix ? vocab.filter((t) => t.startsWith(prefix) && t !== prefix).slice(0, 8) : [];
    suggest.innerHTML = "";
    suggestIndex = -1;
    if (!items.length) { hideSuggest(); return; }
    items.forEach((t, i) => {
      const li = document.createElement("li");
      li.setAttribute("role", "option");
      li.id = "opt-" + i;
      li.textContent = t;
      li.addEventListener("mousedown", (e) => { e.preventDefault(); pick(t); });
      suggest.appendChild(li);
    });
    suggest.hidden = false;
    input.setAttribute("aria-expanded", "true");
  }
  function hideSuggest() {
    suggest.hidden = true;
    input.setAttribute("aria-expanded", "false");
  }
  function pick(token) {
    const parts = input.value.split(/\s+/);
    parts[parts.length - 1] = token;
    input.value = parts.filter(Boolean).join(" ") + " ";
    hideSuggest();
  }
  input.addEventListener("input", showSuggest);
  input.addEventListener("keydown", (e) => {
    const items = [...suggest.querySelectorAll("li")];
    if (!suggest.hidden && items.length && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
      e.preventDefault();
      suggestIndex = (suggestIndex + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
      items.forEach((li, i) => li.setAttribute("aria-selected", String(i === suggestIndex)));
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      if (!suggest.hidden && suggestIndex >= 0 && items[suggestIndex]) pick(items[suggestIndex].textContent);
      else translate();
    }
    if (e.key === "Escape") hideSuggest();
  });
  input.addEventListener("blur", () => setTimeout(hideSuggest, 120));

  // ----- translation -----
  function setBusy(busy) {
    $("translateBtn").disabled = busy;
    output.setAttribute("aria-busy", String(busy));
    if (busy) output.innerHTML = "<p class='placeholder'>Translating...</p>";
  }

  function renderOOV(data) {
    const box = $("oovBox");
    if (!data.oov || !data.oov.length) { box.hidden = true; box.innerHTML = ""; return; }
    const parts = data.oov.map((t) => {
      const sug = (data.suggestions[t] || []);
      const sugHTML = sug.length
        ? " Did you mean: " + sug.map((s) => "<button type='button' class='chip sug-chip' data-from='" + escapeHTML(t) + "' data-to='" + escapeHTML(s) + "'>" + escapeHTML(s) + "</button>").join(" ")
        : " No close match in the vocabulary.";
      return "<span class='bad'>" + escapeHTML(t) + "</span>" + sugHTML;
    });
    box.innerHTML = "<strong>Unknown sign" + (data.oov.length > 1 ? "s" : "") + " (not in the vocabulary, shown as unknown):</strong><div class='sug'>" + parts.join("<br>") + "</div>";
    box.hidden = false;
    box.querySelectorAll(".sug-chip").forEach((b) => {
      b.addEventListener("click", () => {
        input.value = input.value.split(/\s+/).map((t) => (t.toUpperCase() === b.dataset.from ? b.dataset.to : t)).join(" ");
        translate();
      });
    });
  }

  function renderHeatmap(att) {
    const box = $("heatmap");
    if (!att || !att.weights || !att.weights.length) { box.hidden = true; box.innerHTML = ""; return; }
    let html = "<table><caption class='muted'>Attention: which signs the model looked at for each English word</caption><thead><tr><th scope='col'>English \\ Sign</th>";
    att.source.forEach((s) => { html += "<th scope='col'>" + escapeHTML(s) + "</th>"; });
    html += "</tr></thead><tbody>";
    att.weights.forEach((row, i) => {
      html += "<tr><th scope='row'>" + escapeHTML(att.target[i] || "") + "</th>";
      row.forEach((w) => {
        const alpha = Math.max(0.05, Math.min(1, w));
        html += "<td class='cell' style='background: rgba(11,92,173," + alpha.toFixed(2) + ");color:" + (alpha > 0.55 ? "#fff" : "#111") + "'>" + w.toFixed(2) + "</td>";
      });
      html += "</tr>";
    });
    html += "</tbody></table>";
    box.innerHTML = html;
    box.hidden = false;
  }

  function addHistory(gloss, sentence) {
    const items = loadHistory().filter((h) => h.gloss !== gloss);
    items.unshift({ gloss, sentence });
    saveHistory(items);
    renderHistory();
  }
  function renderHistory() {
    const list = $("history");
    const items = loadHistory();
    list.innerHTML = "";
    if (!items.length) { list.innerHTML = "<li class='muted'>Nothing yet.</li>"; return; }
    items.forEach((h) => {
      const li = document.createElement("li");
      const b = document.createElement("button");
      b.type = "button"; b.textContent = h.gloss;
      b.addEventListener("click", () => { input.value = h.gloss; translate(); });
      li.appendChild(b);
      li.append(" → " + h.sentence);
      list.appendChild(li);
    });
  }

  async function translate() {
    const gloss = input.value.trim();
    hideSuggest();
    if (!gloss) { output.innerHTML = "<p class='placeholder'>Type some glosses first.</p>"; return; }
    setBusy(true);
    try {
      const data = await postJSON("/translate", {
        gloss,
        attention: $("showAttention").checked,
        decoding: $("decoding").value,
        beam_width: 3,
      });
      lastGloss = gloss;
      lastSentence = data.sentence;
      output.innerHTML = "<p class='result' lang='en'></p>";
      output.querySelector(".result").textContent = data.sentence || "(no sentence)";
      $("copyBtn").disabled = !data.sentence;
      $("speakBtn").disabled = !data.sentence;
      $("playPauseBtn").disabled = true;
      $("replayBtn").disabled = true;
      $("player").removeAttribute("src");
      renderOOV(data);
      renderHeatmap(data.attention);
      if (data.sentence) addHistory(gloss, data.sentence);
    } catch (err) {
      output.innerHTML = "<p class='placeholder' style='color:var(--err)'></p>";
      output.querySelector("p").textContent = err.message;
      $("copyBtn").disabled = true;
      $("speakBtn").disabled = true;
    } finally {
      output.setAttribute("aria-busy", "false");
      $("translateBtn").disabled = false;
    }
  }

  // ----- copy -----
  $("copyBtn").addEventListener("click", async () => {
    const status = $("copyStatus");
    try {
      await navigator.clipboard.writeText(lastSentence);
      status.textContent = "Copied.";
    } catch (e) {
      status.textContent = "Copy not available. Select the text and copy it.";
    }
    setTimeout(() => { status.textContent = ""; }, 2500);
  });

  // ----- speech -----
  const player = $("player");
  $("speakBtn").addEventListener("click", async () => {
    if (!lastSentence) return;
    $("speakStatus").textContent = "Generating audio...";
    $("speakBtn").disabled = true;
    try {
      const data = await postJSON("/speak", { text: lastSentence, voice: $("voice").value });
      player.src = data.url;
      player.load();
      $("playPauseBtn").disabled = false;
      $("replayBtn").disabled = false;
      $("speakStatus").textContent = "Ready.";
      player.play().catch(() => { $("speakStatus").textContent = "Press play to listen."; });
    } catch (err) {
      $("speakStatus").textContent = err.message;
    } finally {
      $("speakBtn").disabled = !lastSentence;
    }
  });
  $("playPauseBtn").addEventListener("click", () => { player.paused ? player.play() : player.pause(); });
  $("replayBtn").addEventListener("click", () => { player.currentTime = 0; player.play(); });

  // ----- clear and examples -----
  $("clearBtn").addEventListener("click", () => {
    input.value = "";
    hideSuggest();
    output.innerHTML = "<p class='placeholder'>Your sentence will appear here.</p>";
    $("oovBox").hidden = true; $("heatmap").hidden = true;
    $("copyBtn").disabled = true; $("speakBtn").disabled = true;
    $("playPauseBtn").disabled = true; $("replayBtn").disabled = true;
    player.removeAttribute("src");
    lastSentence = "";
    input.focus();
  });
  document.querySelectorAll(".chip.example").forEach((b) => {
    b.addEventListener("click", () => { input.value = b.textContent; translate(); });
  });
  $("translateBtn").addEventListener("click", translate);
  $("clearHistory").addEventListener("click", () => { saveHistory([]); renderHistory(); });

  // ----- theme -----
  function applyTheme(dark) {
    document.body.classList.toggle("dark", dark);
    $("themeToggle").textContent = dark ? "Light mode" : "Dark mode";
    $("themeToggle").setAttribute("aria-pressed", String(dark));
  }
  $("themeToggle").addEventListener("click", () => {
    const dark = !document.body.classList.contains("dark");
    applyTheme(dark);
    try { localStorage.setItem(THEME_KEY, dark ? "dark" : "light"); } catch (e) { /* ignore */ }
  });
  try { applyTheme(localStorage.getItem(THEME_KEY) === "dark"); } catch (e) { applyTheme(false); }

  // ----- metrics for "About model" -----
  async function loadMetrics() {
    const box = $("metrics");
    try {
      const res = await fetch("/metrics");
      if (!res.ok) throw new Error((await res.json()).error || "Metrics not available");
      const m = await res.json();
      const cb = m.corpus_bleu || {};
      let html = "<dl>" +
        "<dt>Test corpus BLEU (beam)</dt><dd>" + cb.beam + "</dd>" +
        "<dt>Test corpus BLEU (greedy)</dt><dd>" + cb.greedy + "</dd>" +
        "<dt>Exact match (beam)</dt><dd>" + m.exact_match_beam_pct + "%</dd>" +
        "<dt>Test sentences</dt><dd>" + m.test_size + "</dd>" +
        "<dt>Attention</dt><dd>" + escapeHTML(m.model.attention) + "</dd>" +
        "<dt>Trainable parameters</dt><dd>" + Number(m.model.trainable_params).toLocaleString() + "</dd>" +
        "<dt>Epochs run</dt><dd>" + m.model.epochs_run + "</dd>" +
        "</dl>";
      const comp = m.attention_comparison && m.attention_comparison.results;
      if (comp) {
        html += "<table><caption class='muted'>Attention comparison (same split and seed)</caption><thead><tr><th>Attention</th><th>BLEU (beam)</th><th>Exact match</th></tr></thead><tbody>";
        comp.forEach((r) => { html += "<tr><td>" + escapeHTML(r.attention) + "</td><td>" + r.corpus_bleu_beam + "</td><td>" + r.exact_match_beam_pct + "%</td></tr>"; });
        html += "</tbody></table>";
      }
      html += "<p class='muted'>Sentence-level scores and attention plots are in <code>results/</code>.</p>";
      box.innerHTML = html;
    } catch (err) {
      box.innerHTML = "<p class='muted'></p>";
      box.querySelector("p").textContent = err.message;
    }
  }

  renderHistory();
  loadVocab();
  loadMetrics();
  if (!input.value) input.value = "";
})();

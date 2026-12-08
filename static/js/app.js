(() => {
  const SUPPORTED_EXTENSIONS = [".pdf", ".txt", ".md", ".docx"];

  const elements = {
    sidebar: document.getElementById("sidebar"),
    inspector: document.getElementById("inspector"),
    backdrop: document.getElementById("backdrop"),
    openSidebarBtn: document.getElementById("open-sidebar-btn"),
    closeSidebarBtn: document.getElementById("close-sidebar-btn"),
    toggleInspectorBtn: document.getElementById("toggle-inspector-btn"),
    closeInspectorBtn: document.getElementById("close-inspector-btn"),

    healthBadge: document.getElementById("health-badge"),
    healthText: document.getElementById("health-text"),
    clearChatBtn: document.getElementById("clear-chat-btn"),

    chatMessages: document.getElementById("chat-messages"),
    welcomeState: document.getElementById("welcome-state"),
    chatForm: document.getElementById("chat-form"),
    questionInput: document.getElementById("question-input"),
    sendBtn: document.getElementById("send-btn"),
    composerMeta: document.querySelector(".composer-meta"),
    composerHint: document.getElementById("composer-hint"),
    charCount: document.getElementById("char-count"),

    ingestForm: document.getElementById("ingest-form"),
    adminKeyInput: document.getElementById("admin-key-input"),
    toggleKeyBtn: document.getElementById("toggle-key-btn"),
    dropzone: document.getElementById("dropzone"),
    docFileInput: document.getElementById("doc-file-input"),
    selectedFileInfo: document.getElementById("selected-file-info"),
    ingestBtn: document.getElementById("ingest-btn"),
    ingestStatus: document.getElementById("ingest-status"),

    pipelineSteps: document.getElementById("pipeline-steps"),
    inspectorSourcePill: document.getElementById("inspector-source-pill"),
    rewrittenQueryBox: document.getElementById("rewritten-query-box"),
    rewrittenQueryText: document.getElementById("rewritten-query-text"),
    traceList: document.getElementById("trace-list"),
    citationsList: document.getElementById("citations-list"),
  };

  const SOURCE_LABELS = {
    private_kb: "Private Company KB",
    web_search: "External Web Search",
    direct: "Direct Reply",
    insufficient_evidence: "Insufficient Evidence",
  };

  const state = {
    turns: [],
    activeTurnId: null,
    isSending: false,
    isUploading: false,
    selectedFile: null,
  };

  /* ---------- Utilities ---------- */

  function extractErrorMessage(payload, fallback) {
    if (!payload) return fallback;
    if (typeof payload.detail === "string") return payload.detail;
    if (Array.isArray(payload.detail) && payload.detail.length > 0) {
      return payload.detail.map((d) => d.msg || String(d)).join("; ");
    }
    if (typeof payload.message === "string") return payload.message;
    return fallback;
  }

  function sanitizeHttpUrl(rawUrl) {
    if (!rawUrl || typeof rawUrl !== "string") return null;
    try {
      const parsed = new URL(rawUrl, window.location.origin);
      if (parsed.protocol === "http:" || parsed.protocol === "https:") {
        return parsed.href;
      }
    } catch {
      return null;
    }
    return null;
  }

  function formatBytes(bytes) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }

  function basename(path) {
    if (!path) return "Source";
    const parts = String(path).split(/[/\\]/);
    return parts[parts.length - 1] || path;
  }

  function appendInlineFormatting(parent, text) {
    const tokenRegex = /(\*\*[^*]+\*\*|`[^`]+`)/g;
    let lastIndex = 0;
    let match;

    while ((match = tokenRegex.exec(text)) !== null) {
      if (match.index > lastIndex) {
        parent.appendChild(document.createTextNode(text.slice(lastIndex, match.index)));
      }
      const token = match[0];
      if (token.startsWith("**") && token.endsWith("**")) {
        const strong = document.createElement("strong");
        strong.textContent = token.slice(2, -2);
        parent.appendChild(strong);
      } else if (token.startsWith("`") && token.endsWith("`")) {
        const code = document.createElement("code");
        code.textContent = token.slice(1, -1);
        parent.appendChild(code);
      }
      lastIndex = tokenRegex.lastIndex;
    }

    if (lastIndex < text.length) {
      parent.appendChild(document.createTextNode(text.slice(lastIndex)));
    }
  }

  function renderFormattedText(container, rawText) {
    const text = String(rawText || "").trim();
    if (!text) return;

    const lines = text.split(/\r?\n/);
    let currentList = null;
    let listType = null;

    function flushList() {
      if (currentList) {
        container.appendChild(currentList);
        currentList = null;
        listType = null;
      }
    }

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) {
        flushList();
        continue;
      }

      const bulletMatch = trimmed.match(/^[-*]\s+(.+)$/);
      const orderedMatch = trimmed.match(/^\d+\.\s+(.+)$/);

      if (bulletMatch) {
        if (listType !== "ul") {
          flushList();
          currentList = document.createElement("ul");
          listType = "ul";
        }
        const li = document.createElement("li");
        appendInlineFormatting(li, bulletMatch[1]);
        currentList.appendChild(li);
      } else if (orderedMatch) {
        if (listType !== "ol") {
          flushList();
          currentList = document.createElement("ol");
          listType = "ol";
        }
        const li = document.createElement("li");
        appendInlineFormatting(li, orderedMatch[1]);
        currentList.appendChild(li);
      } else {
        flushList();
        const p = document.createElement("p");
        appendInlineFormatting(p, trimmed);
        container.appendChild(p);
      }
    }

    flushList();
  }

  function scrollToBottom() {
    elements.chatMessages.scrollTop = elements.chatMessages.scrollHeight;
  }

  /* ---------- Responsive Drawers ---------- */

  function closeDrawers() {
    elements.sidebar.classList.remove("is-open");
    elements.inspector.classList.remove("is-open");
    elements.backdrop.classList.remove("is-visible");
  }

  function openDrawer(drawer) {
    closeDrawers();
    drawer.classList.add("is-open");
    elements.backdrop.classList.add("is-visible");
  }

  /* ---------- Health Check ---------- */

  async function checkHealth() {
    elements.healthBadge.className = "health-badge is-checking";
    elements.healthText.textContent = "Checking API...";
    try {
      const res = await fetch("/api/health");
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (data.status === "ok") {
        elements.healthBadge.className = "health-badge is-online";
        elements.healthText.textContent = "API Online";
      } else {
        throw new Error("Unexpected status");
      }
    } catch {
      elements.healthBadge.className = "health-badge is-offline";
      elements.healthText.textContent = "API Offline";
    }
  }

  /* ---------- Inspector & Pipeline Visualizer ---------- */

  function resetPipeline() {
    const nodes = elements.pipelineSteps.querySelectorAll(".pipeline-node");
    nodes.forEach((node) => {
      node.className = "pipeline-node";
    });
  }

  function updatePipeline(trace, sourceUsed) {
    resetPipeline();
    const traceText = (trace || []).join("\n");

    const states = {
      route: "is-skipped",
      retrieve_kb: "is-skipped",
      grade_kb: "is-skipped",
      search_web: "is-skipped",
      grade_web: "is-skipped",
      rewrite: "is-skipped",
      answer: "is-skipped",
    };

    if (/Router/i.test(traceText)) {
      states.route = "is-success";
    }
    if (/Private KB retrieval/i.test(traceText)) {
      states.retrieve_kb = "is-success";
    }
    if (/KB evidence grade → GOOD/i.test(traceText)) {
      states.grade_kb = "is-success";
    } else if (/KB evidence grade → WEAK/i.test(traceText)) {
      states.grade_kb = "is-warn";
    }
    if (/Web fallback/i.test(traceText)) {
      states.search_web = "is-warn";
    }
    if (/Web evidence grade → GOOD/i.test(traceText)) {
      states.grade_web = "is-success";
    } else if (/Web evidence grade → WEAK/i.test(traceText)) {
      states.grade_web = "is-warn";
    }
    if (/Query rewrite/i.test(traceText)) {
      states.rewrite = "is-active";
    }

    if (sourceUsed === "private_kb" || sourceUsed === "direct") {
      states.answer = "is-success";
    } else if (sourceUsed === "web_search" || sourceUsed === "insufficient_evidence") {
      states.answer = "is-warn";
    }

    Object.entries(states).forEach(([step, cls]) => {
      const node = elements.pipelineSteps.querySelector(`[data-step="${step}"]`);
      if (node) node.classList.add(cls);
    });
  }

  function renderInspector(turn) {
    if (!turn) {
      resetPipeline();
      elements.inspectorSourcePill.className = "source-pill pill-muted";
      elements.inspectorSourcePill.textContent = "Waiting";
      elements.rewrittenQueryBox.hidden = true;
      elements.rewrittenQueryText.textContent = "";

      elements.traceList.innerHTML = "";
      const emptyTrace = document.createElement("li");
      emptyTrace.className = "trace-empty";
      emptyTrace.textContent = "Send a message to inspect the agent's decision trace.";
      elements.traceList.appendChild(emptyTrace);

      elements.citationsList.innerHTML = "";
      const emptyCitation = document.createElement("li");
      emptyCitation.className = "trace-empty";
      emptyCitation.textContent = "Cited internal documents or web pages will appear here.";
      elements.citationsList.appendChild(emptyCitation);
      return;
    }

    const { question, response } = turn;
    const sourceUsed = response.source_used || "direct";

    updatePipeline(response.trace, sourceUsed);

    elements.inspectorSourcePill.className = `source-pill source-${sourceUsed}`;
    elements.inspectorSourcePill.textContent = SOURCE_LABELS[sourceUsed] || sourceUsed;

    if (response.rewritten_query && response.rewritten_query.trim() !== question.trim()) {
      elements.rewrittenQueryBox.hidden = false;
      elements.rewrittenQueryText.textContent = response.rewritten_query;
    } else {
      elements.rewrittenQueryBox.hidden = true;
      elements.rewrittenQueryText.textContent = "";
    }

    elements.traceList.innerHTML = "";
    const trace = Array.isArray(response.trace) ? response.trace : [];
    if (trace.length === 0) {
      const emptyTrace = document.createElement("li");
      emptyTrace.className = "trace-empty";
      emptyTrace.textContent = "No trace steps returned.";
      elements.traceList.appendChild(emptyTrace);
    } else {
      trace.forEach((step, idx) => {
        const li = document.createElement("li");
        li.className = "trace-item";

        const num = document.createElement("span");
        num.className = "trace-step-num";
        num.textContent = String(idx + 1);

        const text = document.createElement("span");
        text.className = "trace-step-text";
        text.textContent = step;

        li.append(num, text);
        elements.traceList.appendChild(li);
      });
    }

    elements.citationsList.innerHTML = "";
    const citations = Array.isArray(response.citations) ? response.citations : [];
    if (citations.length === 0) {
      const emptyCitation = document.createElement("li");
      emptyCitation.className = "trace-empty";
      emptyCitation.textContent =
        sourceUsed === "direct"
          ? "Direct response required no document or web retrieval."
          : "No citations returned for this answer.";
      elements.citationsList.appendChild(emptyCitation);
    } else {
      citations.forEach((cite) => {
        const li = document.createElement("li");
        li.className = "citation-item";

        const typeLabel = document.createElement("span");
        typeLabel.className = "citation-type";
        typeLabel.textContent = cite.type === "web" ? "Web Source" : "Private KB";
        li.appendChild(typeLabel);

        const safeUrl = sanitizeHttpUrl(cite.url);
        const titleText = basename(cite.title) || safeUrl || "Source";

        if (safeUrl) {
          const link = document.createElement("a");
          link.className = "citation-link";
          link.href = safeUrl;
          link.target = "_blank";
          link.rel = "noopener noreferrer";
          link.textContent = titleText;
          li.appendChild(link);
        } else {
          const span = document.createElement("span");
          span.className = "citation-title";
          span.textContent = titleText;
          li.appendChild(span);
        }

        elements.citationsList.appendChild(li);
      });
    }
  }

  function selectTurn(turnId) {
    state.activeTurnId = turnId;
    const rows = elements.chatMessages.querySelectorAll(".message-row.is-assistant[data-turn-id]");
    rows.forEach((row) => {
      row.classList.toggle("is-selected", row.dataset.turnId === turnId);
    });
    const turn = state.turns.find((t) => t.id === turnId);
    renderInspector(turn || null);
  }

  /* ---------- Chat Rendering ---------- */

  function appendUserMessage(question) {
    if (elements.welcomeState) {
      elements.welcomeState.hidden = true;
    }

    const row = document.createElement("div");
    row.className = "message-row is-user";

    const avatar = document.createElement("div");
    avatar.className = "message-avatar";
    avatar.textContent = "You";

    const card = document.createElement("div");
    card.className = "message-card";

    const meta = document.createElement("div");
    meta.className = "message-meta";
    const author = document.createElement("span");
    author.className = "message-author";
    author.textContent = "Employee";
    meta.appendChild(author);

    const body = document.createElement("div");
    body.className = "message-body";
    renderFormattedText(body, question);

    card.append(meta, body);
    row.append(avatar, card);
    elements.chatMessages.appendChild(row);
    scrollToBottom();
  }

  function appendPendingAssistant() {
    const row = document.createElement("div");
    row.className = "message-row is-assistant is-pending";

    const avatar = document.createElement("div");
    avatar.className = "message-avatar";
    avatar.textContent = "AI";

    const card = document.createElement("div");
    card.className = "message-card";

    const meta = document.createElement("div");
    meta.className = "message-meta";
    const author = document.createElement("span");
    author.className = "message-author";
    author.textContent = "IT Support Copilot";
    meta.appendChild(author);

    const body = document.createElement("div");
    body.className = "message-body";
    const dots = document.createElement("div");
    dots.className = "typing-dots";
    dots.setAttribute("aria-label", "Thinking");
    dots.innerHTML = "<span></span><span></span><span></span>";
    body.appendChild(dots);

    card.append(meta, body);
    row.append(avatar, card);
    elements.chatMessages.appendChild(row);
    scrollToBottom();
    return row;
  }

  function populateAssistantRow(row, turn) {
    row.classList.remove("is-pending");
    row.dataset.turnId = turn.id;

    const card = row.querySelector(".message-card");
    card.innerHTML = "";

    const { response } = turn;
    const sourceUsed = response.source_used || "direct";

    const meta = document.createElement("div");
    meta.className = "message-meta";

    const author = document.createElement("span");
    author.className = "message-author";
    author.textContent = "IT Support Copilot";

    const badge = document.createElement("span");
    badge.className = `source-pill source-${sourceUsed}`;
    badge.textContent = SOURCE_LABELS[sourceUsed] || sourceUsed;

    meta.append(author, badge);
    card.appendChild(meta);

    const body = document.createElement("div");
    body.className = "message-body";
    renderFormattedText(body, response.answer || "No response text returned.");
    card.appendChild(body);

    if (sourceUsed === "web_search") {
      const caution = document.createElement("div");
      caution.className = "message-caution";
      caution.textContent =
        "External web information was used because the private company KB did not contain sufficient evidence. Confirm with IT before modifying company-managed systems.";
      card.appendChild(caution);
    }

    const citations = Array.isArray(response.citations) ? response.citations : [];
    if (citations.length > 0) {
      const citeBar = document.createElement("div");
      citeBar.className = "message-citations";

      citations.forEach((cite) => {
        const safeUrl = sanitizeHttpUrl(cite.url);
        const label = basename(cite.title) || safeUrl || "Source";

        if (safeUrl) {
          const a = document.createElement("a");
          a.className = "citation-chip";
          a.href = safeUrl;
          a.target = "_blank";
          a.rel = "noopener noreferrer";
          a.textContent = `Web: ${label}`;
          citeBar.appendChild(a);
        } else {
          const span = document.createElement("span");
          span.className = "citation-chip";
          span.textContent = `KB: ${label}`;
          citeBar.appendChild(span);
        }
      });

      card.appendChild(citeBar);
    }

    const footer = document.createElement("div");
    footer.className = "message-footer";
    const inspectBtn = document.createElement("button");
    inspectBtn.type = "button";
    inspectBtn.className = "inspect-btn";
    inspectBtn.textContent = "Inspect trace";
    inspectBtn.addEventListener("click", () => {
      selectTurn(turn.id);
      if (window.innerWidth <= 1180) {
        openDrawer(elements.inspector);
      }
    });
    footer.appendChild(inspectBtn);
    card.appendChild(footer);
  }

  function populateAssistantError(row, errorMessage) {
    row.classList.remove("is-pending");
    row.classList.add("is-error");

    const card = row.querySelector(".message-card");
    card.innerHTML = "";

    const meta = document.createElement("div");
    meta.className = "message-meta";

    const author = document.createElement("span");
    author.className = "message-author";
    author.textContent = "IT Support Copilot";

    const badge = document.createElement("span");
    badge.className = "source-pill source-insufficient_evidence";
    badge.textContent = "Request Failed";

    meta.append(author, badge);

    const body = document.createElement("div");
    body.className = "message-body";
    const p = document.createElement("p");
    p.textContent = errorMessage;
    body.appendChild(p);

    card.append(meta, body);
  }

  /* ---------- Chat Actions ---------- */

  function autoResizeTextarea() {
    const el = elements.questionInput;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }

  function updateComposerCounter() {
    const len = elements.questionInput.value.length;
    elements.charCount.textContent = `${len} / 3000`;
    elements.composerMeta.classList.remove("is-error");
    elements.composerHint.textContent = "Press Enter to send, Shift+Enter for new line";
  }

  function showComposerError(msg) {
    elements.composerMeta.classList.add("is-error");
    elements.composerHint.textContent = msg;
  }

  async function submitQuestion(rawQuestion) {
    if (state.isSending) return;
    const question = rawQuestion.trim();

    if (question.length < 2) {
      showComposerError("Please enter at least 2 characters.");
      elements.questionInput.focus();
      return;
    }
    if (question.length > 3000) {
      showComposerError("Question must be 3000 characters or fewer.");
      elements.questionInput.focus();
      return;
    }

    state.isSending = true;
    elements.sendBtn.disabled = true;
    elements.questionInput.value = "";
    autoResizeTextarea();
    updateComposerCounter();
    closeDrawers();

    appendUserMessage(question);
    const pendingRow = appendPendingAssistant();

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question }),
      });

      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(extractErrorMessage(data, `Server returned ${res.status}`));
      }

      const turn = {
        id: `turn-${Date.now()}-${Math.random().toString(16).slice(2, 7)}`,
        question,
        response: data,
      };
      state.turns.push(turn);
      populateAssistantRow(pendingRow, turn);
      selectTurn(turn.id);
    } catch (err) {
      populateAssistantError(
        pendingRow,
        err && err.message ? err.message : "Unable to reach the copilot backend."
      );
    } finally {
      state.isSending = false;
      elements.sendBtn.disabled = false;
      scrollToBottom();
      elements.questionInput.focus();
    }
  }

  function clearChat() {
    if (state.isSending) return;
    state.turns = [];
    state.activeTurnId = null;

    const rows = elements.chatMessages.querySelectorAll(".message-row");
    rows.forEach((row) => row.remove());
    if (elements.welcomeState) {
      elements.welcomeState.hidden = false;
    }
    renderInspector(null);
  }

  /* ---------- Document Ingestion ---------- */

  function setIngestStatus(kind, message) {
    elements.ingestStatus.hidden = !message;
    elements.ingestStatus.className = `status-banner ${kind ? `is-${kind}` : ""}`;
    elements.ingestStatus.textContent = message || "";
  }

  function setSelectedFile(file) {
    if (!file) {
      state.selectedFile = null;
      elements.docFileInput.value = "";
      elements.dropzone.classList.remove("has-file");
      elements.selectedFileInfo.textContent = "No file selected";
      return;
    }

    const lower = file.name.toLowerCase();
    const valid = SUPPORTED_EXTENSIONS.some((ext) => lower.endsWith(ext));
    if (!valid) {
      setSelectedFile(null);
      setIngestStatus("error", `Unsupported file type. Allowed: ${SUPPORTED_EXTENSIONS.join(", ")}`);
      return;
    }

    state.selectedFile = file;
    elements.dropzone.classList.add("has-file");
    elements.selectedFileInfo.textContent = `${file.name} (${formatBytes(file.size)})`;
    setIngestStatus("", "");
  }

  async function handleIngestSubmit(event) {
    event.preventDefault();
    if (state.isUploading) return;

    const adminKey = elements.adminKeyInput.value.trim();
    const file = state.selectedFile || (elements.docFileInput.files && elements.docFileInput.files[0]);

    if (!adminKey) {
      setIngestStatus("error", "Enter your X-Admin-Key before uploading.");
      elements.adminKeyInput.focus();
      return;
    }
    if (!file) {
      setIngestStatus("error", "Select a .pdf, .txt, .md, or .docx file first.");
      return;
    }

    const formData = new FormData();
    formData.append("file", file);

    state.isUploading = true;
    elements.ingestBtn.disabled = true;
    setIngestStatus("loading", `Uploading and indexing ${file.name}...`);

    try {
      const res = await fetch("/api/ingest", {
        method: "POST",
        headers: { "X-Admin-Key": adminKey },
        body: formData,
      });

      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(extractErrorMessage(data, `Upload failed (${res.status})`));
      }

      setIngestStatus(
        "success",
        `${data.message}: ${data.file} (${data.chunks} chunks, ${data.ids_created} Pinecone vectors).`
      );
      setSelectedFile(null);
    } catch (err) {
      setIngestStatus(
        "error",
        err && err.message ? err.message : "Document upload failed."
      );
    } finally {
      state.isUploading = false;
      elements.ingestBtn.disabled = false;
    }
  }

  /* ---------- Event Wiring ---------- */

  elements.chatForm.addEventListener("submit", (event) => {
    event.preventDefault();
    submitQuestion(elements.questionInput.value);
  });

  elements.questionInput.addEventListener("input", () => {
    autoResizeTextarea();
    updateComposerCounter();
  });

  elements.questionInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      submitQuestion(elements.questionInput.value);
    }
  });

  elements.clearChatBtn.addEventListener("click", clearChat);

  document.querySelectorAll("[data-question]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const q = btn.getAttribute("data-question");
      if (q) submitQuestion(q);
    });
  });

  elements.toggleKeyBtn.addEventListener("click", () => {
    const isPassword = elements.adminKeyInput.type === "password";
    elements.adminKeyInput.type = isPassword ? "text" : "password";
    elements.toggleKeyBtn.textContent = isPassword ? "Hide" : "Show";
    elements.toggleKeyBtn.setAttribute("aria-pressed", String(isPassword));
    elements.toggleKeyBtn.setAttribute("aria-label", isPassword ? "Hide admin key" : "Show admin key");
  });

  elements.dropzone.addEventListener("click", () => {
    elements.docFileInput.click();
  });

  elements.dropzone.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      elements.docFileInput.click();
    }
  });

  elements.docFileInput.addEventListener("change", () => {
    const file = elements.docFileInput.files && elements.docFileInput.files[0];
    if (file) setSelectedFile(file);
  });

  elements.dropzone.addEventListener("dragover", (event) => {
    event.preventDefault();
    elements.dropzone.classList.add("is-dragover");
  });

  elements.dropzone.addEventListener("dragleave", () => {
    elements.dropzone.classList.remove("is-dragover");
  });

  elements.dropzone.addEventListener("drop", (event) => {
    event.preventDefault();
    elements.dropzone.classList.remove("is-dragover");
    const file = event.dataTransfer && event.dataTransfer.files && event.dataTransfer.files[0];
    if (file) setSelectedFile(file);
  });

  elements.ingestForm.addEventListener("submit", handleIngestSubmit);

  elements.openSidebarBtn.addEventListener("click", () => openDrawer(elements.sidebar));
  elements.closeSidebarBtn.addEventListener("click", closeDrawers);
  elements.toggleInspectorBtn.addEventListener("click", () => openDrawer(elements.inspector));
  elements.closeInspectorBtn.addEventListener("click", closeDrawers);
  elements.backdrop.addEventListener("click", closeDrawers);

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeDrawers();
  });

  checkHealth();
})();

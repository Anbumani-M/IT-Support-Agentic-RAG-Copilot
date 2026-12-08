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
    healthDot: document.getElementById("health-dot"),
    healthText: document.getElementById("health-text"),
    healthTag: document.getElementById("health-tag"),
    clearChatBtn: document.getElementById("clear-chat-btn"),

    chatMessages: document.getElementById("chat-messages"),
    welcomeState: document.getElementById("welcome-state"),
    chatForm: document.getElementById("chat-form"),
    questionInput: document.getElementById("question-input"),
    sendBtn: document.getElementById("send-btn"),
    composerHint: document.getElementById("composer-hint"),
    composerError: document.getElementById("composer-error"),
    charCount: document.getElementById("char-count"),

    pipelineSteps: document.getElementById("pipeline-steps"),
    workflowStateChip: document.getElementById("workflow-state-chip"),
    traceStatusDot: document.getElementById("trace-status-dot"),
    traceStatus: document.getElementById("trace-status"),
    finalSourceValue: document.getElementById("final-source-value"),
    metricsGrid: document.getElementById("metrics-grid"),
    metricSteps: document.getElementById("metric-steps"),
    metricLatency: document.getElementById("metric-latency"),
    metricSources: document.getElementById("metric-sources"),
    rewrittenQueryBox: document.getElementById("rewritten-query-box"),
    rewrittenQueryText: document.getElementById("rewritten-query-text"),
    traceBlock: document.getElementById("trace-block"),
    traceList: document.getElementById("trace-list"),
    citationsBlock: document.getElementById("citations-block"),
    citationsList: document.getElementById("citations-list"),

    ingestModal: document.getElementById("ingest-modal"),
    openIngestModalBtn: document.getElementById("open-ingest-modal-btn"),
    closeIngestModalBtn: document.getElementById("close-ingest-modal-btn"),
    ingestForm: document.getElementById("ingest-form"),
    adminKeyInput: document.getElementById("admin-key-input"),
    toggleKeyBtn: document.getElementById("toggle-key-btn"),
    dropzone: document.getElementById("dropzone"),
    docFileInput: document.getElementById("doc-file-input"),
    selectedFileInfo: document.getElementById("selected-file-info"),
    clearFileBtn: document.getElementById("clear-file-btn"),
    ingestBtn: document.getElementById("ingest-btn"),
    ingestStatus: document.getElementById("ingest-status"),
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
    elapsedTimer: null,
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

  function formatLatency(ms) {
    if (typeof ms !== "number" || Number.isNaN(ms)) return "\u2014";
    return ms < 1000 ? `${Math.round(ms)}ms` : `${(ms / 1000).toFixed(1)}s`;
  }

  function basename(path) {
    if (!path) return "Source";
    const parts = String(path).split(/[/\\]/);
    return parts[parts.length - 1] || path;
  }

  function createSvgIcon(type) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "1.9");
    svg.setAttribute("aria-hidden", "true");
    svg.classList.add("ui-icon");

    const addPath = (d) => {
      const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      path.setAttribute("d", d);
      svg.appendChild(path);
    };

    if (type === "copy") {
      addPath("M9 9h10v11H9z");
      addPath("M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1");
    } else if (type === "check") {
      addPath("M5 12l5 5L20 7");
    } else if (type === "alert") {
      addPath("M12 9v4M12 17h.01");
      addPath("M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z");
    } else if (type === "doc") {
      addPath("M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z");
      addPath("M14 2v6h6");
    } else if (type === "globe") {
      addPath("M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z");
      addPath("M2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z");
    }
    return svg;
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
    let inCodeBlock = false;
    let codeLines = [];

    function flushList() {
      if (currentList) {
        container.appendChild(currentList);
        currentList = null;
        listType = null;
      }
    }

    function flushCodeBlock() {
      if (codeLines.length > 0) {
        const pre = document.createElement("pre");
        const code = document.createElement("code");
        code.textContent = codeLines.join("\n");
        pre.appendChild(code);
        container.appendChild(pre);
        codeLines = [];
      }
    }

    for (const line of lines) {
      const trimmed = line.trim();

      if (trimmed.startsWith("```")) {
        flushList();
        if (inCodeBlock) {
          flushCodeBlock();
          inCodeBlock = false;
        } else {
          inCodeBlock = true;
        }
        continue;
      }

      if (inCodeBlock) {
        codeLines.push(line);
        continue;
      }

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
        const headingMatch = trimmed.match(/^#{1,4}\s+(.+)$/);
        const p = document.createElement("p");
        if (headingMatch) {
          const strong = document.createElement("strong");
          appendInlineFormatting(strong, headingMatch[1]);
          p.appendChild(strong);
        } else {
          appendInlineFormatting(p, trimmed);
        }
        container.appendChild(p);
      }
    }

    flushCodeBlock();
    flushList();
  }

  function scrollToBottom() {
    window.requestAnimationFrame(() => {
      elements.chatMessages.scrollTop = elements.chatMessages.scrollHeight;
    });
  }

  /* ---------- Drawers & Modal ---------- */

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

  function openIngestModal() {
    closeDrawers();
    elements.ingestModal.hidden = false;
    elements.adminKeyInput.focus({ preventScroll: true });
  }

  function closeIngestModal() {
    elements.ingestModal.hidden = true;
  }

  /* ---------- Health Check ---------- */

  async function checkHealth() {
    elements.healthDot.className = "status-dot is-checking";
    elements.healthTag.className = "health-tag";
    elements.healthTag.textContent = "Checking";
    try {
      const res = await fetch("/api/health");
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (data.status === "ok") {
        elements.healthDot.className = "status-dot is-online";
        elements.healthTag.className = "health-tag is-online";
        elements.healthTag.textContent = "Online";
        elements.healthBadge.title = `${data.service || "API"}: Online`;
      } else {
        throw new Error("Unexpected status");
      }
    } catch {
      elements.healthDot.className = "status-dot is-offline";
      elements.healthTag.className = "health-tag is-offline";
      elements.healthTag.textContent = "Offline";
      elements.healthBadge.title = "Backend API Offline";
    }
  }

  /* ---------- Workflow & Agent Trace ---------- */

  function stopElapsedTimer() {
    if (state.elapsedTimer) {
      window.clearInterval(state.elapsedTimer);
      state.elapsedTimer = null;
    }
  }

  function resetWorkflow() {
    const nodes = elements.pipelineSteps.querySelectorAll(".workflow-step");
    nodes.forEach((node) => {
      node.className = "workflow-step";
    });
    elements.workflowStateChip.className = "workflow-chip";
    elements.workflowStateChip.textContent = "Idle";
  }

  function updateWorkflow(trace, sourceUsed) {
    resetWorkflow();
    const traceText = (trace || []).join("\n");

    const states = {
      route: "is-skipped",
      retrieve_kb: "is-skipped",
      grade_kb: "is-skipped",
      search_web: "is-skipped",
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
    if (/Query rewrite/i.test(traceText)) {
      states.rewrite = "is-active";
    }
    if (sourceUsed === "private_kb" || sourceUsed === "direct") {
      states.answer = "is-success";
      elements.workflowStateChip.className = "workflow-chip is-done";
      elements.workflowStateChip.textContent = "Grounded";
    } else if (sourceUsed === "web_search" || sourceUsed === "insufficient_evidence") {
      states.answer = "is-warn";
      elements.workflowStateChip.className = "workflow-chip is-warn";
      elements.workflowStateChip.textContent = sourceUsed === "web_search" ? "Fallback" : "Stopped";
    }

    Object.entries(states).forEach(([step, cls]) => {
      const node = elements.pipelineSteps.querySelector(`[data-step="${step}"]`);
      if (node) node.classList.add(cls);
    });
  }

  function setRunningTraceState(startedAt) {
    stopElapsedTimer();
    resetWorkflow();
    const routeNode = elements.pipelineSteps.querySelector('[data-step="route"]');
    if (routeNode) routeNode.classList.add("is-active");

    elements.workflowStateChip.className = "workflow-chip is-running";
    elements.workflowStateChip.textContent = "Running";
    elements.traceStatusDot.className = "trace-status-dot is-running";
    elements.traceStatus.className = "trace-status is-running";
    elements.traceStatus.textContent = "Running LangGraph workflow (0.0s)...";

    state.elapsedTimer = window.setInterval(() => {
      const sec = ((performance.now() - startedAt) / 1000).toFixed(1);
      elements.traceStatus.textContent = `Running LangGraph workflow (${sec}s)...`;
    }, 200);

    elements.finalSourceValue.className = "final-source-value";
    elements.finalSourceValue.textContent = "Evaluating...";
    elements.metricsGrid.hidden = true;
    elements.rewrittenQueryBox.hidden = true;
    elements.traceBlock.hidden = true;
    elements.citationsBlock.hidden = true;
  }

  function renderInspector(turn) {
    stopElapsedTimer();

    if (!turn) {
      resetWorkflow();
      elements.traceStatusDot.className = "trace-status-dot";
      elements.traceStatus.className = "trace-status";
      elements.traceStatus.textContent = "No request yet.";
      elements.finalSourceValue.className = "final-source-value";
      elements.finalSourceValue.textContent = "\u2014";
      elements.metricsGrid.hidden = true;
      elements.rewrittenQueryBox.hidden = true;
      elements.rewrittenQueryText.textContent = "";
      elements.traceBlock.hidden = true;
      elements.traceList.innerHTML = "";
      elements.citationsBlock.hidden = true;
      elements.citationsList.innerHTML = "";
      return;
    }

    const { question, response, latencyMs } = turn;
    const sourceUsed = response.source_used || "direct";
    const trace = Array.isArray(response.trace) ? response.trace : [];
    const citations = Array.isArray(response.citations) ? response.citations : [];

    updateWorkflow(trace, sourceUsed);

    elements.traceStatusDot.className = "trace-status-dot is-done";
    elements.traceStatus.className = "trace-status";
    elements.traceStatus.textContent = `Completed ${trace.length} ${trace.length === 1 ? "step" : "steps"} in ${formatLatency(latencyMs)}.`;

    elements.finalSourceValue.textContent = SOURCE_LABELS[sourceUsed] || sourceUsed;
    elements.finalSourceValue.className = "final-source-value";
    if (sourceUsed === "private_kb") {
      elements.finalSourceValue.classList.add("is-kb");
    } else if (sourceUsed === "web_search") {
      elements.finalSourceValue.classList.add("is-web");
    } else if (sourceUsed === "direct") {
      elements.finalSourceValue.classList.add("is-direct");
    } else if (sourceUsed === "insufficient_evidence") {
      elements.finalSourceValue.classList.add("is-error");
    }

    elements.metricsGrid.hidden = false;
    elements.metricSteps.textContent = String(trace.length);
    elements.metricLatency.textContent = formatLatency(latencyMs);
    elements.metricSources.textContent = String(citations.length);

    if (response.rewritten_query && response.rewritten_query.trim() !== question.trim()) {
      elements.rewrittenQueryBox.hidden = false;
      elements.rewrittenQueryText.textContent = response.rewritten_query;
    } else {
      elements.rewrittenQueryBox.hidden = true;
      elements.rewrittenQueryText.textContent = "";
    }

    elements.traceList.innerHTML = "";
    if (trace.length > 0) {
      elements.traceBlock.hidden = false;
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
    } else {
      elements.traceBlock.hidden = true;
    }

    elements.citationsList.innerHTML = "";
    if (citations.length > 0) {
      elements.citationsBlock.hidden = false;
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
    } else {
      elements.citationsBlock.hidden = true;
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
    elements.clearChatBtn.hidden = false;

    const row = document.createElement("div");
    row.className = "message-row is-user";

    const avatar = document.createElement("div");
    avatar.className = "message-avatar";
    avatar.textContent = "You";

    const card = document.createElement("div");
    card.className = "message-card";

    const body = document.createElement("div");
    body.className = "message-body";
    renderFormattedText(body, question);

    card.appendChild(body);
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

    const body = document.createElement("div");
    body.className = "message-body";

    const thinking = document.createElement("div");
    thinking.className = "thinking-row";
    const dots = document.createElement("div");
    dots.className = "typing-dots";
    dots.setAttribute("aria-hidden", "true");
    dots.innerHTML = "<span></span><span></span><span></span>";
    const label = document.createElement("span");
    label.textContent = "Routing and checking company knowledge...";
    thinking.append(dots, label);

    body.appendChild(thinking);
    card.appendChild(body);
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

    const { response, latencyMs } = turn;
    const sourceUsed = response.source_used || "direct";
    const answerText = response.answer || "No response text returned.";

    const meta = document.createElement("div");
    meta.className = "message-meta";

    const metaLeft = document.createElement("div");
    metaLeft.className = "message-meta-left";

    const author = document.createElement("span");
    author.className = "message-author";
    author.textContent = "Enterprise Knowledge Copilot";

    const badge = document.createElement("span");
    badge.className = `source-pill source-${sourceUsed}`;
    badge.textContent = SOURCE_LABELS[sourceUsed] || sourceUsed;

    const latencySpan = document.createElement("span");
    latencySpan.className = "message-latency";
    latencySpan.textContent = formatLatency(latencyMs);

    metaLeft.append(author, badge, latencySpan);

    const metaActions = document.createElement("div");
    metaActions.className = "message-meta-actions";

    const copyBtn = document.createElement("button");
    copyBtn.type = "button";
    copyBtn.className = "copy-btn";
    copyBtn.setAttribute("aria-label", "Copy answer");
    copyBtn.append(createSvgIcon("copy"), document.createTextNode("Copy"));
    copyBtn.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(answerText);
        copyBtn.innerHTML = "";
        copyBtn.classList.add("is-copied");
        copyBtn.append(createSvgIcon("check"), document.createTextNode("Copied"));
        window.setTimeout(() => {
          copyBtn.innerHTML = "";
          copyBtn.classList.remove("is-copied");
          copyBtn.append(createSvgIcon("copy"), document.createTextNode("Copy"));
        }, 1600);
      } catch {
        // Clipboard permission unavailable
      }
    });

    metaActions.appendChild(copyBtn);
    meta.append(metaLeft, metaActions);
    card.appendChild(meta);

    const body = document.createElement("div");
    body.className = "message-body";
    renderFormattedText(body, answerText);
    card.appendChild(body);

    if (sourceUsed === "web_search") {
      const caution = document.createElement("div");
      caution.className = "message-caution";
      const cautionText = document.createElement("span");
      cautionText.textContent =
        "External web information was used because the private company KB did not contain sufficient evidence. Verify with IT before changing company-managed systems.";
      caution.append(createSvgIcon("alert"), cautionText);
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
          a.append(createSvgIcon("globe"), document.createTextNode(label));
          citeBar.appendChild(a);
        } else {
          const span = document.createElement("span");
          span.className = "citation-chip";
          span.append(createSvgIcon("doc"), document.createTextNode(label));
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

  function populateAssistantError(row, errorMessage, failedQuestion) {
    stopElapsedTimer();
    row.classList.remove("is-pending");
    row.classList.add("is-error");

    const card = row.querySelector(".message-card");
    card.innerHTML = "";

    const meta = document.createElement("div");
    meta.className = "message-meta";

    const metaLeft = document.createElement("div");
    metaLeft.className = "message-meta-left";
    const author = document.createElement("span");
    author.className = "message-author";
    author.textContent = "Enterprise Knowledge Copilot";

    const badge = document.createElement("span");
    badge.className = "source-pill source-insufficient_evidence";
    badge.textContent = "Request Failed";
    metaLeft.append(author, badge);
    meta.appendChild(metaLeft);

    const body = document.createElement("div");
    body.className = "message-body";
    const p = document.createElement("p");
    p.textContent = errorMessage;
    body.appendChild(p);

    const footer = document.createElement("div");
    footer.className = "message-footer";
    const retryBtn = document.createElement("button");
    retryBtn.type = "button";
    retryBtn.className = "retry-btn";
    retryBtn.textContent = "Retry question";
    retryBtn.addEventListener("click", () => {
      if (!state.isSending) {
        submitQuestion(failedQuestion);
      }
    });
    footer.appendChild(retryBtn);

    card.append(meta, body, footer);

    resetWorkflow();
    elements.workflowStateChip.className = "workflow-chip";
    elements.workflowStateChip.textContent = "Error";
    elements.traceStatusDot.className = "trace-status-dot is-error";
    elements.traceStatus.className = "trace-status";
    elements.traceStatus.textContent = "Request failed.";
    elements.finalSourceValue.className = "final-source-value is-error";
    elements.finalSourceValue.textContent = "Error";
  }

  /* ---------- Chat Actions ---------- */

  function autoResizeTextarea() {
    const el = elements.questionInput;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 136)}px`;
  }

  function updateComposerFooter() {
    const len = elements.questionInput.value.length;
    elements.composerError.hidden = true;
    elements.composerError.textContent = "";
    elements.composerHint.hidden = false;
    if (len >= 1500) {
      elements.charCount.hidden = false;
      elements.charCount.textContent = `${len} / 3000`;
    } else {
      elements.charCount.hidden = true;
    }
  }

  function showComposerError(msg) {
    elements.composerHint.hidden = true;
    elements.composerError.hidden = false;
    elements.composerError.textContent = msg;
  }

  async function submitQuestion(rawQuestion) {
    if (state.isSending) return;
    const question = rawQuestion.trim();

    if (question.length < 2) {
      showComposerError("Please enter at least 2 characters.");
      elements.questionInput.focus({ preventScroll: true });
      return;
    }
    if (question.length > 3000) {
      showComposerError("Question must be 3000 characters or fewer.");
      elements.questionInput.focus({ preventScroll: true });
      return;
    }

    state.isSending = true;
    elements.sendBtn.disabled = true;
    elements.questionInput.value = "";
    autoResizeTextarea();
    updateComposerFooter();
    closeDrawers();

    appendUserMessage(question);
    const pendingRow = appendPendingAssistant();
    const startedAt = performance.now();
    setRunningTraceState(startedAt);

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

      const latencyMs = performance.now() - startedAt;
      const turn = {
        id: `turn-${Date.now()}-${Math.random().toString(16).slice(2, 7)}`,
        question,
        response: data,
        latencyMs,
      };
      state.turns.push(turn);
      populateAssistantRow(pendingRow, turn);
      selectTurn(turn.id);
    } catch (err) {
      populateAssistantError(
        pendingRow,
        err && err.message ? err.message : "Unable to reach the copilot backend.",
        question
      );
    } finally {
      state.isSending = false;
      elements.sendBtn.disabled = false;
      scrollToBottom();
      elements.questionInput.focus({ preventScroll: true });
    }
  }

  function clearChat() {
    if (state.isSending) return;
    state.turns = [];
    state.activeTurnId = null;

    const rows = elements.chatMessages.querySelectorAll(".message-row:not(.is-welcome)");
    rows.forEach((row) => row.remove());
    elements.clearChatBtn.hidden = true;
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
      elements.clearFileBtn.hidden = true;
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
    elements.clearFileBtn.hidden = false;
    setIngestStatus("", "");
  }

  async function handleIngestSubmit(event) {
    event.preventDefault();
    if (state.isUploading) return;

    const adminKey = elements.adminKeyInput.value.trim();
    const file = state.selectedFile || (elements.docFileInput.files && elements.docFileInput.files[0]);

    if (!adminKey) {
      setIngestStatus("error", "Enter your X-Admin-Key before uploading.");
      elements.adminKeyInput.focus({ preventScroll: true });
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
    elements.ingestBtn.textContent = "Indexing into Pinecone...";
    setIngestStatus("loading", `Uploading and chunking ${file.name}...`);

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
      elements.ingestBtn.textContent = "Upload & Index Document";
    }
  }

  /* ---------- Event Wiring ---------- */

  elements.chatForm.addEventListener("submit", (event) => {
    event.preventDefault();
    submitQuestion(elements.questionInput.value);
  });

  elements.questionInput.addEventListener("input", () => {
    autoResizeTextarea();
    updateComposerFooter();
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

  elements.openIngestModalBtn.addEventListener("click", openIngestModal);
  elements.closeIngestModalBtn.addEventListener("click", closeIngestModal);
  elements.ingestModal.addEventListener("click", (event) => {
    if (event.target === elements.ingestModal) {
      closeIngestModal();
    }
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

  elements.clearFileBtn.addEventListener("click", () => {
    setSelectedFile(null);
    setIngestStatus("", "");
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
    if (event.key === "Escape") {
      closeDrawers();
      closeIngestModal();
    }
  });

  checkHealth();
})();

/* ==========================================================
   PromptCraft – AI Prompt Engineer
   Vanilla ES6+ · Local Storage history · Demo mode + optional secure backend
   ========================================================== */
(() => {
  "use strict";

  /* ---------- Helpers ---------- */
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const STORE_KEY = "promptcraft.history.v1";
  const THEME_KEY = "promptcraft.theme";
  const MAX_HISTORY = 100;
  // To use a backend hosted elsewhere, set window.PROMPTCRAFT_API = "https://your-server" before this script.
  const API_BASE = (window.PROMPTCRAFT_API || "").replace(/\/$/, "");

  const safeParse = (v, fallback) => { try { return JSON.parse(v) ?? fallback; } catch { return fallback; } };
  const store = {
    get: (k, f) => { try { return safeParse(localStorage.getItem(k), f); } catch { return f; } },
    set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } },
    raw: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
    rawSet: (k, v) => { try { localStorage.setItem(k, v); } catch { /* storage unavailable */ } },
  };
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const pick = (arr, seed) => arr[Math.abs(seed) % arr.length];

  /* ---------- Toasts ---------- */
  function toast(message, type = "success", ms = 2800) {
    const box = $("#toasts");
    const el = document.createElement("div");
    el.className = `toast ${type}`;
    const ic = document.createElement("span");
    ic.className = "t-ic";
    ic.textContent = type === "error" ? "!" : type === "info" ? "i" : "✓";
    const tx = document.createElement("span");
    tx.textContent = message;
    el.append(ic, tx);
    box.appendChild(el);
    setTimeout(() => {
      el.classList.add("out");
      el.addEventListener("animationend", () => el.remove(), { once: true });
    }, ms);
  }

  /* ---------- Theme ---------- */
  function applyTheme(t) { document.documentElement.setAttribute("data-theme", t); }
  (function initTheme() {
    const saved = store.raw(THEME_KEY);
    const prefersLight = window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches;
    applyTheme(saved || (prefersLight ? "light" : "dark"));
    $("#themeToggle").addEventListener("click", () => {
      const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
      applyTheme(next);
      store.rawSet(THEME_KEY, next);
      toast(`${next === "dark" ? "Dark" : "Light"} mode on`, "info", 1600);
    });
  })();

  /* ---------- Navigation ---------- */
  (function initNav() {
    const nav = $("#nav"), burger = $("#burger"), links = $("#navLinks");
    const setOpen = (open) => {
      links.classList.toggle("open", open);
      burger.setAttribute("aria-expanded", String(open));
      burger.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    };
    burger.addEventListener("click", () => setOpen(!links.classList.contains("open")));
    $$("a", links).forEach((a) => a.addEventListener("click", () => setOpen(false)));
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") setOpen(false); });
    document.addEventListener("click", (e) => { if (!nav.contains(e.target)) setOpen(false); });

    const onScroll = () => nav.classList.toggle("scrolled", window.scrollY > 24);
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();

    // Active link highlighting
    const map = new Map();
    $$("a", links).forEach((a) => {
      const id = a.getAttribute("href").slice(1);
      const sec = document.getElementById(id);
      if (sec) map.set(sec, a);
    });
    if ("IntersectionObserver" in window) {
      const io = new IntersectionObserver((entries) => {
        entries.forEach((en) => {
          if (en.isIntersecting) {
            $$("a", links).forEach((a) => a.classList.remove("active"));
            map.get(en.target)?.classList.add("active");
          }
        });
      }, { rootMargin: "-45% 0px -50% 0px" });
      map.forEach((_, sec) => io.observe(sec));
    }
  })();

  /* ---------- Scroll reveal + counters ---------- */
  (function initReveal() {
    const els = $$(".reveal");
    if (!("IntersectionObserver" in window)) { els.forEach((e) => e.classList.add("in")); runCounters(); return; }
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (en.isIntersecting) {
          const el = en.target;
          const idx = [...el.parentElement.children].indexOf(el);
          el.style.transitionDelay = `${clamp(idx, 0, 6) * 70}ms`;
          el.classList.add("in");
          io.unobserve(el);
        }
      });
    }, { threshold: 0.12 });
    els.forEach((e) => io.observe(e));
    runCounters();
  })();

  function runCounters() {
    $$("[data-count]").forEach((el) => {
      const target = +el.dataset.count;
      const start = performance.now(), dur = 1400;
      const tick = (t) => {
        const p = clamp((t - start) / dur, 0, 1);
        el.textContent = Math.round(target * (1 - Math.pow(1 - p, 3)));
        if (p < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  }

  /* ---------- Hero typing animation ---------- */
  (function initTyping() {
    const el = $("#typing");
    const phrases = [
      "make a logo for my cafe",
      "write a blog about healthy habits",
      "build a todo app in React",
      "explain photosynthesis to kids",
      "create a marketing plan for a startup",
    ];
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { el.textContent = phrases[0]; return; }
    let p = 0, c = 0, del = false;
    const step = () => {
      const word = phrases[p];
      el.textContent = word.slice(0, c);
      let delay = del ? 28 : 65;
      if (!del && c === word.length) { del = true; delay = 1500; }
      else if (del && c === 0) { del = false; p = (p + 1) % phrases.length; delay = 400; }
      else c += del ? -1 : 1;
      setTimeout(step, delay);
    };
    step();
  })();

  /* ==========================================================
     DEMO PROMPT ENGINE
     Rule-based transformation used when no backend is connected.
     ========================================================== */
  const CATS = {
    "Website Development": {
      role: ["Senior Full-Stack Web Developer and UI/UX Designer", "Principal Front-End Engineer with a strong design sense", "Lead Web Developer specialising in modern, accessible interfaces"],
      verb: "design and build",
      context: "The result should feel like a polished, production-quality product rather than a basic template.",
      reqs: [
        "Modern, visually appealing UI with a consistent colour palette, typography and spacing system",
        "Fully responsive layout for desktop, tablet and mobile",
        "Clear navigation and logically organised pages or sections",
        "Interactive elements that actually work (forms, menus, buttons, validation)",
        "Semantic HTML, accessible markup (ARIA, keyboard support, good contrast)",
        "Smooth animations and micro-interactions that do not hurt performance",
        "Clean, well-commented code in a sensible file structure",
      ],
      cons: ["Use HTML5, CSS3 and modern JavaScript unless another stack is specified", "No placeholder 'lorem ipsum' where real, relevant content can be written", "Never expose secrets or API keys in client-side code"],
      format: "Provide the complete, runnable source code in separate, clearly labelled files, followed by brief setup instructions.",
    },
    "Image Generation": {
      role: ["Expert AI Art Director and Prompt Artist", "Award-winning Visual Concept Designer", "Professional Digital Illustrator and Photographer"],
      verb: "create a detailed image of",
      context: "The image should be visually striking with a clear focal point and a cohesive mood.",
      reqs: [
        "A clearly described main subject with specific details (pose, expression, materials, colours)",
        "Setting and background that support the subject",
        "Defined lighting (e.g. golden hour, soft studio light, neon glow) and mood",
        "Camera or art style details (lens, angle, composition, medium, art movement)",
        "A cohesive colour palette",
        "High detail, sharp focus and professional-quality rendering",
      ],
      cons: ["No text, watermarks or logos in the image", "Avoid distorted anatomy and extra limbs or fingers", "Keep a single clear focal point; avoid visual clutter"],
      format: "Return one final image prompt as a single descriptive paragraph, then list 3 variations (different mood, angle or style) and suggested aspect ratio.",
    },
    "Content Writing": {
      role: ["Senior Content Strategist and Copywriter", "Award-winning Editor and Storyteller", "Professional Writer with deep SEO and audience-engagement expertise"],
      verb: "write compelling content about",
      context: "The writing should hold attention from the first line and leave the reader with a clear takeaway.",
      reqs: [
        "A strong hook in the opening and a clear, logical structure",
        "Natural, engaging tone suited to the target audience",
        "Concrete examples, specifics or short stories instead of vague claims",
        "Scannable formatting (headings, short paragraphs, bullets where useful)",
        "A memorable conclusion with a call to action",
        "Original phrasing with no filler or clichés",
      ],
      cons: ["Do not invent statistics, quotes or sources", "Keep sentences clear and concise; avoid jargon unless explained", "Maintain a consistent voice throughout"],
      format: "Deliver a title, the full piece with headings, and a 1-line summary or meta description.",
    },
    Education: {
      role: ["Experienced Teacher and Instructional Designer", "Patient Subject-Matter Expert and Tutor", "Curriculum Designer who makes complex topics simple"],
      verb: "teach and explain",
      context: "The learner is encountering this topic and needs it explained clearly, step by step, with ways to check understanding.",
      reqs: [
        "Start from fundamentals and build up gradually",
        "Use simple language, analogies and real-world examples",
        "Break the topic into clear, numbered steps or short sections",
        "Include practice questions or exercises with answers",
        "Highlight common mistakes and misconceptions",
        "End with a concise summary of key points",
      ],
      cons: ["Avoid unexplained jargon", "Keep an encouraging, supportive tone", "Check facts carefully and say so when something is uncertain"],
      format: "Structured lesson: overview → step-by-step explanation → examples → quick quiz → key takeaways.",
    },
    Business: {
      role: ["Senior Business Strategist and Management Consultant", "Experienced Operations and Growth Advisor", "Seasoned Executive Coach and Analyst"],
      verb: "develop a practical business deliverable for",
      context: "The output will be used by decision-makers who need clear, actionable and realistic guidance.",
      reqs: [
        "A short executive summary up front",
        "Clear goals, target audience and key assumptions",
        "Actionable steps with owners, timelines and priorities",
        "Risks, trade-offs and mitigation ideas",
        "Measurable success metrics (KPIs)",
        "Realistic resource and budget considerations",
      ],
      cons: ["Be specific and practical; avoid generic advice", "State assumptions explicitly rather than inventing data", "Keep a professional, concise tone"],
      format: "A structured document with headings, bullet points and a summary table of action items.",
    },
    Coding: {
      role: ["Senior Software Engineer and Code Reviewer", "Staff Engineer with deep expertise in clean architecture", "Pragmatic Full-Stack Developer and mentor"],
      verb: "write production-quality code to",
      context: "The code should be correct, readable, maintainable and ready to run or integrate.",
      reqs: [
        "Working code that fully solves the problem, with the language/framework stated",
        "Clear naming, modular structure and helpful comments",
        "Input validation and sensible error handling",
        "Consideration of edge cases and performance",
        "Example usage and, where relevant, unit tests",
        "A short explanation of how the solution works",
      ],
      cons: ["Follow the language's best practices and idioms", "Avoid unnecessary dependencies", "Never hard-code secrets or credentials", "If requirements are ambiguous, state your assumptions"],
      format: "Code in fenced blocks with filenames, followed by usage instructions and a brief explanation.",
    },
    Marketing: {
      role: ["Senior Digital Marketing Strategist and Brand Copywriter", "Growth Marketer with expertise in conversion psychology", "Creative Director for high-performing campaigns"],
      verb: "create persuasive marketing material for",
      context: "The goal is to attract the right audience, communicate a clear value proposition and drive measurable action.",
      reqs: [
        "Define the target audience and their main pain points",
        "A clear unique value proposition and brand voice",
        "Attention-grabbing headlines and strong calls to action",
        "Channel-specific adaptations (social, email, ads, landing page)",
        "Benefits-led messaging backed by proof or social proof",
        "Suggested A/B tests and success metrics",
      ],
      cons: ["No exaggerated or unverifiable claims", "Keep the tone consistent with the brand", "Respect platform character limits and advertising policies"],
      format: "Campaign brief with audience, key message, 3 headline options, channel copy, CTA and measurement plan.",
    },
    "General Purpose": {
      role: ["Knowledgeable and Thoughtful AI Assistant", "Expert Generalist with strong analytical and communication skills", "Helpful Subject-Matter Expert"],
      verb: "help with",
      context: "Give a thorough, accurate and genuinely useful response tailored to the person asking.",
      reqs: [
        "Understand the real goal behind the request before answering",
        "Provide clear, accurate and well-organised information",
        "Use concrete examples where they help",
        "Cover the most important considerations and likely follow-up questions",
        "Offer practical next steps",
      ],
      cons: ["Be honest about uncertainty and do not make things up", "Avoid unnecessary filler", "Keep the tone friendly and respectful"],
      format: "A well-structured answer with headings or bullets as appropriate, ending with next steps.",
    },
  };

  const STYLE = {
    Professional: { tone: "Maintain a polished, professional tone.", open: "Your task is to" },
    Creative: { tone: "Be imaginative and bold. Offer fresh, original ideas that go beyond the obvious.", open: "Your creative mission is to" },
    Detailed: { tone: "Be exhaustive and precise; leave nothing important implicit.", open: "Your task is to thoroughly" },
    Simple: { tone: "Keep everything clear, short and easy to follow.", open: "Please" },
  };

  const MODEL_NOTE = {
    ChatGPT: "Think through the task step by step before answering, and use Markdown headings for structure.",
    Gemini: "Organise the answer with clear sections and bullet points, and be explicit about any assumptions.",
    Claude: "Think carefully before responding, and ask a clarifying question only if the request cannot be completed without it.",
    "Other AI Models": "Follow the instructions literally and ask for clarification if anything is unclear.",
  };

  const LEVEL_COUNT = { Basic: 3, Advanced: 5, Expert: 99 };
  const EXPERT_REQS = [
    "Anticipate edge cases, trade-offs and failure modes, and address them proactively",
    "Self-review your answer against every requirement before finalising it",
  ];

  function cleanIdea(raw) {
    let t = raw.replace(/\s+/g, " ").trim().replace(/[.!?]+$/, "");
    if (!t) return t;
    return t.charAt(0).toUpperCase() + t.slice(1);
  }
  const lowerFirst = (s) => s.charAt(0).toLowerCase() + s.slice(1);

  function buildDemo({ idea, model, category, style, level, seed = 0 }) {
    const cat = CATS[category] || CATS["General Purpose"];
    const st = STYLE[style] || STYLE.Professional;
    const topic = cleanIdea(idea);
    const role = pick(cat.role, seed);

    const objective = `${st.open} ${cat.verb} the following: "${topic}". Deliver a result that is complete, accurate and ready to use without further rework.`;

    const ctx = [
      `The original request was brief: "${topic}".`,
      cat.context,
      level === "Basic"
        ? "Fill any gaps sensibly and state your assumptions."
        : "Where details are missing, make sensible, clearly stated assumptions about the audience, purpose and scope rather than asking many questions.",
    ].join(" ");

    let reqs = cat.reqs.slice(0, LEVEL_COUNT[level] ?? 5);
    if (level === "Expert") reqs = reqs.concat(EXPERT_REQS);
    if (style === "Creative") reqs = [...reqs.slice(0, 2), "Include at least one original, unexpected idea that makes the result stand out", ...reqs.slice(2)];
    if (style === "Simple") reqs = reqs.slice(0, Math.min(reqs.length, 4));

    let cons = cat.cons.slice(0, level === "Basic" ? 2 : cat.cons.length);
    cons = [st.tone, ...cons, MODEL_NOTE[model] || MODEL_NOTE["Other AI Models"]];

    const format = cat.format;

    const text = renderPrompt({ role, objective, context: ctx, requirements: reqs, constraints: cons, format }, model);
    return { role, objective, context: ctx, requirements: reqs, constraints: cons, format, prompt: text };
  }

  /** Builds the final copy-paste prompt text. Claude gets XML-style sections. */
  function renderPrompt(p, model) {
    const bullets = (a) => a.map((x) => `- ${x}`).join("\n");
    if (model === "Claude") {
      return [
        `<role>\nAct as a ${p.role}.\n</role>`,
        `<objective>\n${p.objective}\n</objective>`,
        `<context>\n${p.context}\n</context>`,
        `<requirements>\n${bullets(p.requirements)}\n</requirements>`,
        `<constraints>\n${bullets(p.constraints)}\n</constraints>`,
        `<output_format>\n${p.format}\n</output_format>`,
      ].join("\n\n");
    }
    return [
      `Act as a ${p.role}.`,
      `## Objective\n${p.objective}`,
      `## Context\n${p.context}`,
      `## Requirements\n${bullets(p.requirements)}`,
      `## Constraints\n${bullets(p.constraints)}`,
      `## Expected Output Format\n${p.format}`,
    ].join("\n\n");
  }

  /* ---------- Backend (optional, secure) ---------- */
  let liveMode = false;
  async function detectBackend() {
    const noteEl = $("#modeNote"), txt = $("#modeText");
    if (location.protocol === "file:" && !API_BASE) return setMode(false);
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 1800);
      const res = await fetch(`${API_BASE}/api/health`, { signal: ctrl.signal });
      clearTimeout(t);
      const data = res.ok ? await res.json() : null;
      setMode(!!(data && data.live));
    } catch { setMode(false); }

    function setMode(live) {
      liveMode = live;
      noteEl.classList.toggle("live", live);
      txt.textContent = live
        ? "Live AI mode: prompts are generated by a secure backend."
        : "Demo mode: sample prompt transformations (no API key connected).";
    }
  }

  async function generateViaBackend(input) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 45000);
    try {
      const res = await fetch(`${API_BASE}/api/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idea: input.idea, model: input.model, category: input.category, style: input.style, level: input.level }),
        signal: ctrl.signal,
      });
      if (!res.ok) throw new Error(`Server responded ${res.status}`);
      const d = await res.json();
      if (!d || !d.role || !Array.isArray(d.requirements)) throw new Error("Unexpected response");
      d.constraints = Array.isArray(d.constraints) ? d.constraints : [];
      d.prompt = d.prompt || renderPrompt(d, input.model);
      return d;
    } finally { clearTimeout(t); }
  }

  /* ==========================================================
     UI STATE
     ========================================================== */
  const el = {
    form: $("#genForm"), idea: $("#idea"), count: $("#charCount"), err: $("#ideaError"),
    model: $("#model"), category: $("#category"),
    genBtn: $("#genBtn"),
    empty: $("#emptyOutput"), result: $("#result"), promptText: $("#promptText"), promptEdit: $("#promptEdit"),
    promptBox: $(".prompt-box"), meta: $("#resultMeta"), badge: $("#resultBadge"), breakdown: $("#breakdown"),
    copy: $("#copyBtn"), regen: $("#regenBtn"), edit: $("#editBtn"), dl: $("#downloadBtn"), clear: $("#clearBtn"),
    hList: $("#historyList"), hCount: $("#historyCount"), hSearch: $("#historySearch"), hClear: $("#clearHistory"),
  };

  let current = null;       // { id, input, data, live }
  let regenSeed = 0;
  let editing = false;
  let history = store.get(STORE_KEY, []);
  if (!Array.isArray(history)) history = [];

  const radio = (name) => $(`input[name="${name}"]:checked`)?.value;
  const setRadio = (name, value) => { const r = $(`input[name="${name}"][value="${value}"]`); if (r) r.checked = true; };
  const getInput = () => ({
    idea: el.idea.value.trim(), model: el.model.value, category: el.category.value,
    style: radio("style"), level: radio("level"),
  });
  const setInput = (i) => {
    el.idea.value = i.idea; el.model.value = i.model; el.category.value = i.category;
    setRadio("style", i.style); setRadio("level", i.level); updateCount();
  };

  /* Character counter */
  function updateCount() {
    const n = el.idea.value.length;
    el.count.textContent = n;
    el.count.parentElement.classList.toggle("warn", n > 900);
    if (n > 0) el.err.hidden = true;
  }
  el.idea.addEventListener("input", updateCount);
  updateCount();

  /* Generate */
  async function generate({ regenerate = false } = {}) {
    const input = getInput();
    if (!input.idea) {
      el.err.hidden = false; el.idea.focus();
      toast("Add a rough idea first", "error");
      return;
    }
    if (editing) exitEdit(false);
    regenSeed = regenerate ? regenSeed + 1 : 0;

    el.genBtn.classList.add("loading"); el.genBtn.disabled = true; el.regen.disabled = true;
    el.result.setAttribute("aria-busy", "true");

    let data, live = false;
    const started = performance.now();
    try {
      if (liveMode) {
        try { data = await generateViaBackend(input); live = true; }
        catch (e) { toast("Backend unavailable, using demo mode instead", "info", 3200); }
      }
      if (!data) data = buildDemo({ ...input, seed: regenSeed });
      // Give the loading animation a moment so it never flashes.
      const wait = 900 - (performance.now() - started);
      if (wait > 0) await sleep(wait);
    } finally {
      el.genBtn.classList.remove("loading"); el.genBtn.disabled = false; el.regen.disabled = false;
      el.result.removeAttribute("aria-busy");
    }

    const prevId = regenerate && current ? current.id : null;
    current = { id: prevId || uid(), input, data, live };
    renderResult();
    saveToHistory(current, !!prevId);
    toast(regenerate ? "Fresh variation generated" : "Prompt generated!");
    if (window.innerWidth < 1000) $("#output").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  el.form.addEventListener("submit", (e) => { e.preventDefault(); generate(); });
  el.idea.addEventListener("keydown", (e) => { if ((e.ctrlKey || e.metaKey) && e.key === "Enter") { e.preventDefault(); generate(); } });
  el.regen.addEventListener("click", () => { if (!current) return; setInput(current.input); generate({ regenerate: true }); });

  /* Render result */
  function renderResult() {
    const { data, input, live } = current;
    el.empty.hidden = true; el.result.hidden = false;
    el.result.style.animation = "none"; void el.result.offsetWidth; el.result.style.animation = "";

    el.promptText.textContent = data.prompt;
    el.badge.textContent = live ? "Live AI" : "Demo";
    el.badge.classList.toggle("live", live);
    el.meta.replaceChildren(...[input.model, input.category, input.style, input.level].map((t) => {
      const s = document.createElement("span"); s.className = "tag"; s.textContent = t; return s;
    }));

    const section = (title, content) => {
      const box = document.createElement("div"); box.className = "bd";
      const h = document.createElement("h4"); h.textContent = title; box.appendChild(h);
      if (Array.isArray(content)) {
        const ul = document.createElement("ul");
        content.forEach((c) => { const li = document.createElement("li"); li.textContent = c; ul.appendChild(li); });
        box.appendChild(ul);
      } else { const p = document.createElement("p"); p.textContent = content; box.appendChild(p); }
      return box;
    };
    el.breakdown.replaceChildren(
      section("Role", data.role), section("Objective", data.objective), section("Context", data.context),
      section("Requirements", data.requirements), section("Constraints", data.constraints),
      section("Expected Output Format", data.format)
    );
  }

  /* Copy */
  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); return true; }
    catch {
      const ta = document.createElement("textarea");
      ta.value = text; ta.style.cssText = "position:fixed;opacity:0;top:0;left:0";
      document.body.appendChild(ta); ta.select();
      let ok = false; try { ok = document.execCommand("copy"); } catch { /* ignore */ }
      ta.remove(); return ok;
    }
  }
  const currentText = () => (editing ? el.promptEdit.value : current?.data.prompt) || "";
  el.copy.addEventListener("click", async () => {
    if (!current) return;
    const ok = await copyText(currentText());
    toast(ok ? "Prompt copied to clipboard!" : "Couldn't copy. Select the text and copy manually.", ok ? "success" : "error");
    if (ok) {
      const label = el.copy.lastChild; const old = label.textContent;
      label.textContent = "Copied!"; setTimeout(() => (label.textContent = old), 1500);
    }
  });

  /* Edit */
  function enterEdit() {
    editing = true;
    el.promptEdit.value = current.data.prompt;
    el.promptText.hidden = true; el.promptEdit.hidden = false; el.promptBox.classList.add("editing");
    el.edit.querySelector("span").textContent = "Save Changes";
    el.promptEdit.focus();
  }
  function exitEdit(save) {
    if (save && current) {
      const v = el.promptEdit.value.trim();
      if (v) { current.data.prompt = v; el.promptText.textContent = v; updateHistoryPrompt(current.id, v); }
    }
    editing = false;
    el.promptEdit.hidden = true; el.promptText.hidden = false; el.promptBox.classList.remove("editing");
    el.edit.querySelector("span").textContent = "Edit Prompt";
  }
  el.edit.addEventListener("click", () => {
    if (!current) return;
    if (editing) { exitEdit(true); toast("Changes saved"); } else enterEdit();
  });

  /* Download */
  el.dl.addEventListener("click", () => {
    if (!current) return;
    const blob = new Blob([currentText()], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const slug = current.input.idea.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "prompt";
    a.href = url; a.download = `promptcraft-${slug}.txt`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast("Downloaded as TXT");
  });

  /* Clear */
  el.clear.addEventListener("click", () => {
    if (editing) exitEdit(false);
    current = null;
    el.result.hidden = true; el.empty.hidden = false;
    el.idea.value = ""; updateCount();
    toast("Cleared. Your history is still saved.", "info");
    el.idea.focus({ preventScroll: true });
  });

  /* ---------- History ---------- */
  function persist() {
    if (!store.set(STORE_KEY, history)) toast("Couldn't save history (storage full or blocked)", "error");
  }
  function saveToHistory(cur, replace) {
    const entry = { id: cur.id, ts: Date.now(), input: cur.input, data: cur.data, live: cur.live };
    const i = history.findIndex((h) => h.id === cur.id);
    if (i >= 0 && replace) history[i] = entry;
    else { history = history.filter((h) => h.id !== cur.id); history.unshift(entry); }
    history = history.slice(0, MAX_HISTORY);
    persist(); renderHistory();
  }
  function updateHistoryPrompt(id, prompt) {
    const h = history.find((x) => x.id === id);
    if (h) { h.data.prompt = prompt; persist(); renderHistory(); }
  }
  const fmtDate = (ts) => new Date(ts).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

  const ICON = {
    copy: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg>',
    open: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
    del: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/></svg>',
  };
  function miniBtn(cls, label, svg, onClick) {
    const b = document.createElement("button");
    b.className = `mini ${cls}`; b.type = "button"; b.title = label; b.setAttribute("aria-label", label);
    b.innerHTML = svg; b.addEventListener("click", onClick); return b;
  }

  function renderHistory() {
    const q = el.hSearch.value.trim().toLowerCase();
    el.hCount.textContent = history.length;
    const items = q
      ? history.filter((h) => [h.input.idea, h.data.prompt, h.input.category, h.input.model, h.input.style].join(" ").toLowerCase().includes(q))
      : history;

    if (!items.length) {
      const d = document.createElement("div"); d.className = "history-empty";
      const b = document.createElement("b");
      const p = document.createElement("span");
      if (q) { b.textContent = "No matches"; p.textContent = `Nothing in your history matches "${el.hSearch.value.trim()}".`; }
      else { b.textContent = "No saved prompts yet"; p.textContent = "Generate your first prompt and it will be saved here automatically."; }
      d.append(b, p); el.hList.replaceChildren(d); return;
    }

    el.hList.replaceChildren(...items.map((h, idx) => {
      const card = document.createElement("article"); card.className = "h-item"; card.style.animationDelay = `${Math.min(idx, 8) * 40}ms`;
      const idea = document.createElement("div"); idea.className = "h-idea"; idea.textContent = h.input.idea;
      const tags = document.createElement("div"); tags.className = "meta";
      [h.input.category, h.input.model].forEach((t) => { const s = document.createElement("span"); s.className = "tag"; s.textContent = t; tags.appendChild(s); });
      const snip = document.createElement("div"); snip.className = "h-snip"; snip.textContent = h.data.prompt;
      const foot = document.createElement("div"); foot.className = "h-foot";
      const date = document.createElement("span"); date.className = "h-date"; date.textContent = fmtDate(h.ts);
      const btns = document.createElement("div"); btns.className = "h-btns";
      btns.append(
        miniBtn("", "Copy prompt", ICON.copy, async () => { const ok = await copyText(h.data.prompt); toast(ok ? "Prompt copied to clipboard!" : "Couldn't copy", ok ? "success" : "error"); }),
        miniBtn("", "Open prompt", ICON.open, () => loadFromHistory(h.id)),
        miniBtn("del", "Delete prompt", ICON.del, () => deleteHistory(h.id))
      );
      foot.append(date, btns);
      card.append(idea, tags, snip, foot);
      return card;
    }));
  }

  function loadFromHistory(id) {
    const h = history.find((x) => x.id === id); if (!h) return;
    if (editing) exitEdit(false);
    current = { id: h.id, input: h.input, data: h.data, live: h.live };
    setInput(h.input); renderResult();
    $("#output").scrollIntoView({ behavior: "smooth", block: "center" });
    toast("Prompt loaded", "info", 1600);
  }
  function deleteHistory(id) {
    history = history.filter((h) => h.id !== id); persist(); renderHistory();
    toast("Prompt deleted", "info", 1800);
  }
  el.hSearch.addEventListener("input", renderHistory);
  el.hClear.addEventListener("click", () => {
    if (!history.length) return toast("History is already empty", "info", 1800);
    if (confirm("Delete all saved prompts? This can't be undone.")) {
      history = []; persist(); renderHistory(); toast("History cleared", "info");
    }
  });

  /* ---------- Examples ---------- */
  const EXAMPLES = [
    {
      idea: "Create a website for a college", category: "Website Development", model: "ChatGPT", style: "Professional", level: "Advanced",
      result: "A detailed prompt instructing an AI developer to build a modern, responsive college website with admission information, course details, faculty profiles, events, contact forms, and an attractive dashboard.",
    },
    {
      idea: "Make a logo for my coffee shop", category: "Image Generation", model: "Gemini", style: "Creative", level: "Advanced",
      result: "A vivid image prompt describing the logo's concept, style, colour palette, composition and mood, plus variations and technical constraints for a clean, professional result.",
    },
    {
      idea: "Explain how photosynthesis works", category: "Education", model: "Claude", style: "Simple", level: "Basic",
      result: "A teaching prompt that assigns an expert tutor role and requests a step-by-step explanation with analogies, a quick quiz and key takeaways.",
    },
    {
      idea: "Marketing plan for a new fitness app", category: "Marketing", model: "ChatGPT", style: "Detailed", level: "Expert",
      result: "An expert-level campaign brief covering audience, value proposition, channel strategy, copy options, KPIs and A/B tests, structured for immediate use.",
    },
  ];
  (function renderExamples() {
    const grid = $("#examplesGrid");
    EXAMPLES.forEach((ex) => {
      const row = document.createElement("article"); row.className = "ex glass reveal";
      const left = document.createElement("div"); left.className = "ex-col";
      const s1 = document.createElement("small"); s1.textContent = "Rough Idea";
      const cat = document.createElement("span"); cat.className = "tag ex-cat"; cat.textContent = ex.category;
      const rough = document.createElement("div"); rough.className = "ex-rough"; rough.textContent = `"${ex.idea}"`;
      left.append(s1, cat, rough);
      const arrow = document.createElement("div"); arrow.className = "ex-arrow"; arrow.setAttribute("aria-hidden", "true");
      arrow.innerHTML = ICON.open.replace(/15/g, "18");
      const right = document.createElement("div"); right.className = "ex-col good";
      const s2 = document.createElement("small"); s2.textContent = "Optimized Result";
      const opt = document.createElement("p"); opt.className = "ex-opt"; opt.textContent = ex.result;
      const btn = document.createElement("button"); btn.className = "btn btn-ghost btn-sm"; btn.type = "button"; btn.textContent = "Try this example";
      btn.addEventListener("click", () => loadExample(ex));
      right.append(s2, opt, btn);
      row.append(left, arrow, right);
      grid.appendChild(row);
      if ("IntersectionObserver" in window === false) row.classList.add("in");
    });
    // Newly added .reveal nodes need observing
    if ("IntersectionObserver" in window) {
      const io = new IntersectionObserver((entries) => entries.forEach((en) => { if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); } }), { threshold: 0.12 });
      $$(".ex").forEach((n) => io.observe(n));
    }
  })();

  function loadExample(ex) {
    setInput(ex);
    $("#create").scrollIntoView({ behavior: "smooth" });
    setTimeout(() => generate(), 500);
  }
  $("#tryExample").addEventListener("click", () => loadExample(EXAMPLES[Math.floor(Math.random() * EXAMPLES.length)]));

  /* ---------- Subtle 3D tilt on feature cards ---------- */
  if (window.matchMedia("(hover: hover)").matches && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    $$(".tilt").forEach((card) => {
      card.addEventListener("mousemove", (e) => {
        const r = card.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
        card.style.transform = `translateY(-6px) perspective(700px) rotateX(${(-y * 5).toFixed(2)}deg) rotateY(${(x * 6).toFixed(2)}deg)`;
      });
      card.addEventListener("mouseleave", () => { card.style.transform = ""; });
    });
  }

  /* ---------- Privacy modal & footer ---------- */
  const modal = $("#privacyModal");
  $$("[data-modal='privacy']").forEach((a) => a.addEventListener("click", (e) => { e.preventDefault(); modal.hidden = false; $("#closeModal").focus(); }));
  $("#closeModal").addEventListener("click", () => (modal.hidden = true));
  modal.addEventListener("click", (e) => { if (e.target === modal) modal.hidden = true; });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") modal.hidden = true; });
  $("#year").textContent = new Date().getFullYear();

  /* ---------- Init ---------- */
  renderHistory();
  detectBackend();
})();

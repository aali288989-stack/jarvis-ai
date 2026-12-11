/* JARVIS AI — authoritative mode engine (Normal Friendly / Serious + Sharingan).
   Shared by the running application and the automated tests.
   No UI toggles live here: mode changes come only from commands or context detection. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.JarvisMode = factory();
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  function norm(text) {
    return String(text == null ? "" : text)
      .toLowerCase()
      .replace(/[\u2018\u2019\u201c\u201d]/g, "'")
      .replace(/[!?.,;:()\[\]{}"'`]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  /* ---- persistent manual locks (groups 5 & 6) --------------------------- */
  var OFF_LOCK = [
    /sharingan\s+off\s+(rakho|rakhna|rakh|hi\s+rakho)/,
    /sharingan\s+off\s+rakho.*\bon\s+mat\s+karn?a?/,
    /(normal|friendly)\s+mode\s+(mein|me)\s+(raho|rakho|rehna)/,
    /(normal|friendly)\s+mode\s+(mein|me)\s+rehna/,
    /back\s+to\s+normal.*(rakho|stay|rehna)/,
    /normal\s+mode\s+rakho/
  ];
  var ON_LOCK = [
    /sharingan\s+on\s+(rakho|rakhna|rakh|hi\s+rakho)/,
    /sharingan\s+on\s+rakho.*\boff\s+mat\s+karn?a?/,
    /(serious)\s+mode\s+(mein|me)\s+(raho|rakho|rehna)/,
    /(serious)\s+mode\s+(mein|me)\s+rehna/,
    /ab\s+se\s+(serious|sharingan)/,
    /jab\s+tak\s+main\s+na\s+(kahun|kahu|bolun)/,
    /until\s+i\s+say.*(serious|sharingan)/,
    /keep\s+(sharingan|serious\s+mode)\s+on/
  ];

  /* ---- OFF command groups ---------------------------------------------- */
  var OFF_CMD = [
    /sharingan\s+(off|band|bandh|deactivate|disable|stop)/,
    /(deactivate|disable|stop|turn\s+off)\s+(the\s+)?sharingan/,
    /(normal|friendly)\s+mode\s+(activate|chalu|start|on)\s+karo/,
    /(activate|enable|start)\s+(the\s+)?(normal|friendly)\s+mode/,
    /^(normal|friendly)\s+mode$/,
    /serious\s+mode\s+(band|off|bandh|deactivate|stop)/,
    /(exit|leave|quit)\s+serious\s+mode/,
    /back\s+to\s+normal/,
    /(shant|shaant)\s+mode/,
    /friendly\s+mode\s+mein\s+aa\s+jao/,
    /normal\s+mode\s+mein\s+aa\s+jao/
  ];

  /* ---- ON command groups ----------------------------------------------- */
  var ON_CMD = [
    /sharingan\s+(on|activate|start|chalu|jagrit)/,
    /(activate|enable|start|turn\s+on)\s+(the\s+)?sharingan/,
    /serious\s+mode\s+(activate|chalu|start|on)\s+karo/,
    /(activate|enable|start|enter)\s+(the\s+)?serious\s+mode/,
    /^serious\s+mode$/,
    /serious\s+ho\s+jao/,
    /(gambhir|gambhir)\s+mode/,
    /majak\s+band/,
    /mazaak\s+band/
  ];

  function anyMatch(list, text) {
    for (var i = 0; i < list.length; i++) if (list[i].test(text)) return true;
    return false;
  }

  /* Parse a manual command. Returns
     { mode:'serious'|'friendly', sharingan:boolean, lock:'on'|'off'|null } or null. */
  function parse(text) {
    var t = norm(text);
    if (!t) return null;
    // Lock phrasings must be checked before the plain commands because they
    // contain words like "on" / "off" that would otherwise collide.
    if (anyMatch(OFF_LOCK, t)) return { mode: "friendly", sharingan: false, lock: "off" };
    if (anyMatch(ON_LOCK, t)) return { mode: "serious", sharingan: true, lock: "on" };
    if (anyMatch(OFF_CMD, t)) return { mode: "friendly", sharingan: false, lock: null };
    if (anyMatch(ON_CMD, t)) return { mode: "serious", sharingan: true, lock: null };
    return null;
  }

  /* ---- automatic context detection ------------------------------------- */
  var SERIOUS_STRONG = /(emergency|life[- ]?threatening|suicid|self[- ]?harm|chest pain|severe bleed|bleeding|accident|hospital|police|hacked|security breach|blackmail|data loss|production down|outage|danger|crisis|threat|injur|attack|मदद|इमरजेंसी|खतरा|हमला|पुलिस|अस्पताल|आत्महत्या|धमकी|गंभीर समस्या)/;
  var SERIOUS_SOFT = /(deadline|exam tomorrow|interview|financial loss|money lost|loss|decision|analy[sz]e|report|diagnos|strategy|risk|focus|plan carefully|important|priority|troubleshoot|root cause|parīkṣā|परीक्षा|नुकसान|फैसला|जरूरी|महत्वपूर्ण|योजना|विश्लेषण|जोखिम|समस्या)/;
  var FRIENDLY = /(joke|funny|laugh|haha|lol|good morning|good night|hello|hey|thanks|thank you|love you|movie|song|music|game|weather|food|recipe|मजाक|हंसी|हँसी|नमस्ते|धन्यवाद|शुक्रिया|फिल्म|गाना|संगीत|खाना|मौसम|दोस्त)/;

  function seriousness(text) {
    var t = norm(text);
    if (!t) return 0;
    var s = 0;
    if (SERIOUS_STRONG.test(t)) s = 1;
    else if (SERIOUS_SOFT.test(t)) s = 0.55;
    if (FRIENDLY.test(t)) s = Math.max(0, s - 0.6);
    return s;
  }

  /* Decide from a conversation window. A single serious word is never
     enough: sustained context (two elevated messages) is required. */
  function detect(history, mode) {
    var win = (history || []).slice(-3).map(seriousness);
    if (!win.length) return null;
    var strong = win.filter(function (v) { return v >= 1; }).length;
    var elevated = win.filter(function (v) { return v >= 0.5; }).length;
    var normal = win.filter(function (v) { return v <= 0.05; }).length;
    if (mode === "serious") {
      if (win.length >= 2 && normal === win.length) return "friendly";
      return null;
    }
    if (strong >= 2) return "serious";
    if (strong >= 1 && elevated >= 2 && win.length >= 2) return "serious";
    return null;
  }

  function createEngine() {
    var state = { mode: "friendly", sharingan: false, lock: null, lastSwitchAt: 0 };

    function get() {
      return { mode: state.mode, sharingan: state.sharingan, lock: state.lock, lastSwitchAt: state.lastSwitchAt };
    }
    function apply(mode, sharingan, lock, now) {
      state.mode = mode;
      state.sharingan = mode === "serious" ? !!sharingan : false;
      state.lock = lock || null;
      state.lastSwitchAt = now || Date.now();
      return get();
    }
    // Fresh launch: Normal Friendly Mode, Sharingan OFF, no lock.
    function reset() { return apply("friendly", false, null, Date.now()); }
    // Explicit manual command. A new command always replaces the old lock.
    function command(text, now) {
      var c = parse(text);
      if (!c) return null;
      apply(c.mode, c.sharingan, c.lock, now);
      return { command: c, state: get() };
    }
    // Automatic context detection — never allowed to touch a locked mode.
    function auto(history, now) {
      if (state.lock) return null;
      var next = detect(history, state.mode);
      if (!next || next === state.mode) return null;
      apply(next, next === "serious", null, now);
      return get();
    }
    return { get: get, reset: reset, command: command, auto: auto };
  }

  return {
    norm: norm,
    parse: parse,
    seriousness: seriousness,
    detect: detect,
    createEngine: createEngine,
    ON_COMMANDS: [
      "Sharingan ON karo.",
      "Activate Sharingan.",
      "Serious Mode Activate karo.",
      "Serious Mode.",
      "Ab se Serious Mode mein raho.",
      "Sharingan ON rakho, OFF mat karna."
    ],
    OFF_COMMANDS: [
      "Sharingan OFF karo.",
      "Deactivate Sharingan.",
      "Normal Mode Activate karo.",
      "Normal Mode.",
      "Serious Mode band karo.",
      "Friendly Mode mein aa jao."
    ],
    LOCK_ON_COMMANDS: [
      "Ab se Serious Mode mein raho.",
      "Sharingan ON rakho, OFF mat karna.",
      "Jab tak main na kahun, Serious Mode mein rehna."
    ],
    LOCK_OFF_COMMANDS: [
      "Sharingan OFF rakho, ON mat karna."
    ]
  };
});

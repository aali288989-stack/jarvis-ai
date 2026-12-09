(function () {
  "use strict";
  var ctx = null;
  var rafId = 0;
  var simTimer = 0;

  function ensureContext() {
    if (!ctx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === "suspended") {
      try {
        ctx.resume();
      } catch (e) {}
    }
    return ctx;
  }

  function attachAudio(audio) {
    var c = ensureContext();
    if (!c || !window.Jarvis3D) return function () {};
    var source;
    var analyser;
    try {
      source = c.createMediaElementSource(audio);
      analyser = c.createAnalyser();
      analyser.fftSize = 512;
      analyser.smoothingTimeConstant = 0.6;
      source.connect(analyser);
      analyser.connect(c.destination);
    } catch (e) {
      return function () {};
    }
    var data = new Uint8Array(analyser.fftSize);
    var stopped = false;

    function tick() {
      if (stopped) return;
      analyser.getByteTimeDomainData(data);
      var sum = 0;
      for (var i = 0; i < data.length; i++) {
        var v = (data[i] - 128) / 128;
        sum += v * v;
      }
      var rms = Math.sqrt(sum / data.length);
      var level = Math.min(1, rms * 3.4);
      window.Jarvis3D.setMouth(level);
      rafId = requestAnimationFrame(tick);
    }
    rafId = requestAnimationFrame(tick);

    return function () {
      stopped = true;
      cancelAnimationFrame(rafId);
      try {
        source.disconnect();
        analyser.disconnect();
      } catch (e) {}
      if (window.Jarvis3D) window.Jarvis3D.setMouth(0);
    };
  }

  function startSynthetic() {
    stopSynthetic();
    if (!window.Jarvis3D) return;
    var t0 = performance.now();
    simTimer = setInterval(function () {
      var t = (performance.now() - t0) / 1000;
      var env = 0.18 + 0.5 * Math.abs(Math.sin(t * 7.1)) * Math.abs(Math.sin(t * 2.3 + 0.6));
      if (Math.sin(t * 0.85 + 1.2) > 0.96) env = 0;
      window.Jarvis3D.setMouth(env);
    }, 40);
  }

  function stopSynthetic() {
    if (simTimer) {
      clearInterval(simTimer);
      simTimer = 0;
    }
    if (window.Jarvis3D) window.Jarvis3D.setMouth(0);
  }

  window.JarvisVoice = {
    attachAudio: attachAudio,
    startSynthetic: startSynthetic,
    stopSynthetic: stopSynthetic
  };
})();

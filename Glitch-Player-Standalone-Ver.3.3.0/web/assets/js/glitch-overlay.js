(() => {
  function clamp01(v) {
    return Math.min(1, Math.max(0, Number.isFinite(v) ? v : 0));
  }

  function create(canvas) {
    const ctx = canvas.getContext('2d');
    const state = {
      enabled: true,
      noise: 0.35,
      scanlines: 0.45,
      rgb: 0.22,
      jitter: 0.18,
      seed: 0,
      raf: 0,
      tick: 0
    };

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const width = Math.max(1, Math.floor(window.innerWidth * dpr));
      const height = Math.max(1, Math.floor(window.innerHeight * dpr));
      canvas.width = width;
      canvas.height = height;
      canvas.style.width = window.innerWidth + 'px';
      canvas.style.height = window.innerHeight + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function pseudoRand(i) {
      const x = Math.sin((i + 1) * 12.9898 + state.seed * 78.233) * 43758.5453;
      return x - Math.floor(x);
    }

    function drawNoise(width, height) {
      const density = Math.floor(220 * state.noise);
      if (density <= 0) return;
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      for (let i = 0; i < density; i += 1) {
        const r1 = pseudoRand(state.tick + i);
        const r2 = pseudoRand(state.tick + i * 5);
        const r3 = pseudoRand(state.tick + i * 9);
        const x = r1 * width;
        const y = r2 * height;
        const a = r3 * 0.35 * state.noise;
        ctx.fillStyle = 'rgba(255,255,255,' + a.toFixed(3) + ')';
        ctx.fillRect(x, y, 1 + r2 * 2, 1 + r3 * 2);
      }
      ctx.restore();
    }

    function drawScanlines(width, height) {
      if (state.scanlines <= 0) return;
      ctx.save();
      const step = Math.max(2, Math.floor(8 - state.scanlines * 6));
      ctx.fillStyle = 'rgba(0,0,0,' + (0.08 + state.scanlines * 0.18).toFixed(3) + ')';
      for (let y = 0; y < height; y += step) {
        ctx.fillRect(0, y, width, 1);
      }
      ctx.restore();
    }

    function drawRgbShift(width, height) {
      if (state.rgb <= 0) return;
      const shift = Math.max(1, Math.floor(state.rgb * 8));
      const alpha = 0.03 + state.rgb * 0.08;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = 'rgba(255,0,64,' + alpha.toFixed(3) + ')';
      ctx.fillRect(Math.sin(state.tick * 0.05) * shift, 0, width, height);
      ctx.fillStyle = 'rgba(0,180,255,' + alpha.toFixed(3) + ')';
      ctx.fillRect(-Math.cos(state.tick * 0.06) * shift, 0, width, height);
      ctx.restore();
    }

    function drawJitter(width, height) {
      if (state.jitter <= 0) return;
      const slices = Math.floor(6 + state.jitter * 14);
      ctx.save();
      for (let i = 0; i < slices; i += 1) {
        const y = Math.random() * height;
        const h = 1 + Math.random() * (4 + state.jitter * 8);
        const dx = (Math.random() - 0.5) * (6 + state.jitter * 26);
        ctx.globalAlpha = 0.035 + state.jitter * 0.055;
        ctx.drawImage(canvas, 0, y, width, h, dx, y, width, h);
      }
      ctx.restore();
    }

    function loop() {
      const width = canvas.clientWidth || window.innerWidth;
      const height = canvas.clientHeight || window.innerHeight;
      ctx.clearRect(0, 0, width, height);
      if (state.enabled) {
        drawNoise(width, height);
        drawScanlines(width, height);
        drawRgbShift(width, height);
        drawJitter(width, height);
      }
      state.tick += 1;
      state.raf = requestAnimationFrame(loop);
    }

    function randomize() {
      state.noise = Math.random() * 0.8;
      state.scanlines = 0.2 + Math.random() * 0.7;
      state.rgb = Math.random() * 0.6;
      state.jitter = Math.random() * 0.6;
      state.seed = Math.random();
    }

    resize();
    window.addEventListener('resize', resize);
    state.raf = requestAnimationFrame(loop);

    return {
      setEnabled(v) { state.enabled = Boolean(v); },
      randomize,
      set(noise, scan, rgb, jitter) {
        state.noise = clamp01(noise);
        state.scanlines = clamp01(scan);
        state.rgb = clamp01(rgb);
        state.jitter = clamp01(jitter);
      },
      setSeed(seed) {
        state.seed = clamp01(seed);
      },
      get() {
        return {
          noise: state.noise,
          scanlines: state.scanlines,
          rgb: state.rgb,
          jitter: state.jitter,
          seed: state.seed,
          enabled: state.enabled
        };
      },
      destroy() {
        if (state.raf) cancelAnimationFrame(state.raf);
      }
    };
  }

  window.GlitchOverlay = { create };
})();

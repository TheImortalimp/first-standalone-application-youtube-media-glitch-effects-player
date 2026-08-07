(() => {
  function clamp01(v) {
    const n = Number(v);
    if (!Number.isFinite(n)) return 0;
    return Math.min(1, Math.max(0, n));
  }

  function GlitchEffectsR4(canvas) {
    const ctx = canvas.getContext('2d', { alpha: true });
    const state = {
      enabled: true,
      noise: 0.35,
      scanlines: 0.45,
      rgb: 0.22,
      jitter: 0.18,
      banding: 0.28,
      bloom: 0.20,
      vignette: 0.24,
      ghost: 1.0,
      seed: 0,
      raf: 0,
      tick: 0
    };

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.max(1, Math.floor(window.innerWidth * dpr));
      canvas.height = Math.max(1, Math.floor(window.innerHeight * dpr));
      canvas.style.width = window.innerWidth + 'px';
      canvas.style.height = window.innerHeight + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function rand(i) {
      const x = Math.sin((i + 1) * 12.9898 + state.seed * 78.233) * 43758.5453;
      return x - Math.floor(x);
    }

    function drawNoise(width, height) {
      const density = Math.floor(380 * state.noise);
      if (density <= 0) return;

      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      for (let i = 0; i < density; i += 1) {
        const r1 = rand(state.tick + i * 2);
        const r2 = rand(state.tick + i * 5);
        const r3 = rand(state.tick + i * 7);
        const x = r1 * width;
        const y = r2 * height;
        const alpha = (0.05 + r3 * 0.25) * state.noise;
        ctx.fillStyle = 'rgba(255,255,255,' + alpha.toFixed(3) + ')';
        ctx.fillRect(x, y, 1 + r3 * 2, 1 + r1 * 2);
      }
      ctx.restore();
    }

    function drawScanlines(width, height) {
      if (state.scanlines <= 0) return;

      ctx.save();
      const step = Math.max(2, Math.floor(10 - state.scanlines * 8));
      const alpha = 0.04 + state.scanlines * 0.26;
      ctx.fillStyle = 'rgba(0,0,0,' + alpha.toFixed(3) + ')';
      for (let y = 0; y < height; y += step) {
        ctx.fillRect(0, y, width, 1);
      }
      ctx.restore();
    }

    function drawRgbShift(width, height) {
      if (state.rgb <= 0) return;

      const shift = 1 + Math.floor(state.rgb * 10);
      const alpha = 0.025 + state.rgb * 0.14;
      const t = state.tick;

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = 'rgba(255,0,65,' + alpha.toFixed(3) + ')';
      ctx.fillRect(Math.sin(t * 0.05) * shift, 0, width, height);
      ctx.fillStyle = 'rgba(0,185,255,' + alpha.toFixed(3) + ')';
      ctx.fillRect(-Math.cos(t * 0.067) * shift, 0, width, height);
      ctx.restore();
    }

    function drawJitter(width, height) {
      if (state.jitter <= 0) return;

      const slices = 5 + Math.floor(state.jitter * 22);
      ctx.save();
      for (let i = 0; i < slices; i += 1) {
        const y = Math.random() * height;
        const h = 1 + Math.random() * (3 + state.jitter * 10);
        const dx = (Math.random() - 0.5) * (12 + state.jitter * 36);
        ctx.globalAlpha = 0.025 + state.jitter * 0.07;
        ctx.drawImage(canvas, 0, y, width, h, dx, y, width, h);
      }
      ctx.restore();
    }

    function drawDataBands(width, height) {
      if (state.banding <= 0) return;

      const bandCount = 2 + Math.floor(state.banding * 9);
      ctx.save();
      for (let i = 0; i < bandCount; i += 1) {
        const y = rand(state.tick + i * 13) * height;
        const h = 6 + rand(state.tick + i * 17) * (28 + state.banding * 40);
        const alpha = (0.04 + rand(state.tick + i * 19) * 0.14) * state.banding;
        const hue = Math.floor(rand(state.tick + i * 23) * 360);
        ctx.fillStyle = 'hsla(' + hue + ',90%,56%,' + alpha.toFixed(3) + ')';
        ctx.fillRect(0, y, width, h);
      }
      ctx.restore();
    }

    function drawBloom(width, height) {
      if (state.bloom <= 0) return;

      const alpha = 0.03 + state.bloom * 0.14;
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const gradient = ctx.createRadialGradient(width * 0.5, height * 0.5, 0, width * 0.5, height * 0.5, Math.max(width, height) * 0.65);
      gradient.addColorStop(0, 'rgba(255,255,255,' + alpha.toFixed(3) + ')');
      gradient.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    }

    function drawVignette(width, height) {
      if (state.vignette <= 0) return;

      const alpha = 0.08 + state.vignette * 0.34;
      ctx.save();
      const gradient = ctx.createRadialGradient(width * 0.5, height * 0.5, Math.min(width, height) * 0.15, width * 0.5, height * 0.5, Math.max(width, height) * 0.78);
      gradient.addColorStop(0, 'rgba(0,0,0,0)');
      gradient.addColorStop(1, 'rgba(0,0,0,' + alpha.toFixed(3) + ')');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, width, height);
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
        drawDataBands(width, height);
        drawJitter(width, height);
        drawBloom(width, height);
        drawVignette(width, height);
      }

      state.tick += 1;
      state.raf = requestAnimationFrame(loop);
    }

    function setParam(name, value) {
      if (!(name in state)) return;
      state[name] = clamp01(value);
    }

    function setAll(nextState) {
      const keys = ['noise', 'scanlines', 'rgb', 'jitter', 'banding', 'bloom', 'vignette', 'ghost', 'seed'];
      keys.forEach((key) => {
        if (key in nextState) {
          setParam(key, nextState[key]);
        }
      });
    }

    function randomize() {
      state.noise = Math.random() * 0.9;
      state.scanlines = 0.1 + Math.random() * 0.8;
      state.rgb = Math.random() * 0.7;
      state.jitter = Math.random() * 0.7;
      state.banding = Math.random() * 0.8;
      state.bloom = Math.random() * 0.6;
      state.vignette = Math.random() * 0.8;
      state.seed = Math.random();
    }

    resize();
    window.addEventListener('resize', resize);
    state.raf = requestAnimationFrame(loop);

    return {
      setEnabled(value) {
        state.enabled = Boolean(value);
      },
      setParam,
      setAll,
      randomize,
      getState() {
        return {
          noise: state.noise,
          scanlines: state.scanlines,
          rgb: state.rgb,
          jitter: state.jitter,
          banding: state.banding,
          bloom: state.bloom,
          vignette: state.vignette,
          ghost: state.ghost,
          seed: state.seed,
          enabled: state.enabled
        };
      },
      destroy() {
        if (state.raf) cancelAnimationFrame(state.raf);
        window.removeEventListener('resize', resize);
      }
    };
  }

  window.GlitchEffectsR4 = { create: GlitchEffectsR4 };
})();

/* =========================================================
   全站氛围层：动态星空 / 星云 / 鼠标光晕
   轻量：30fps、切到后台自动暂停、尊重"减少动态效果"
   ========================================================= */
(function () {
  'use strict';
  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const cv = document.getElementById('bgfx');
  const aura = document.getElementById('cursor-aura');
  if (!cv) return;
  const ctx = cv.getContext('2d', { alpha: true });

  let W = 0, H = 0, DPR = 1;
  let stars = [];
  let meteors = [];
  let nextMeteor = 900;
  let blobs = [];
  let running = true;
  let last = 0;
  const FPS = 30;
  const STEP = 1000 / FPS;

  const rand = (a, b) => a + Math.random() * (b - a);

  const build = () => {
    DPR = Math.min(2, window.devicePixelRatio || 1);
    W = window.innerWidth;
    H = window.innerHeight;
    cv.width = Math.floor(W * DPR);
    cv.height = Math.floor(H * DPR);
    cv.style.width = W + 'px';
    cv.style.height = H + 'px';
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);

    const n = Math.min(220, Math.round((W * H) / 9000));
    stars = Array.from({ length: n }, () => ({
      x: Math.random() * W,
      y: Math.random() * H,
      r: rand(0.4, 1.5),
      ph: Math.random() * Math.PI * 2,
      sp: rand(0.25, 0.9),
      vx: rand(-0.02, 0.02),
      vy: rand(0.004, 0.02),
      hue: Math.random() < 0.18 ? 'rgba(150,210,255,' : (Math.random() < 0.12 ? 'rgba(255,220,180,' : 'rgba(255,255,255,')
    }));

    blobs = [
      { x: 0.16, y: 0.14, r: 0.52, c: '86,150,255', a: 0.13, ph: 0 },
      { x: 0.84, y: 0.30, r: 0.46, c: '34,211,238', a: 0.10, ph: 1.7 },
      { x: 0.55, y: 0.88, r: 0.58, c: '120,90,220', a: 0.10, ph: 3.1 }
    ];
  };

  const draw = (t) => {
    ctx.clearRect(0, 0, W, H);

    // 星云
    for (const b of blobs) {
      const dx = Math.sin(t * 0.00005 + b.ph) * W * 0.03;
      const dy = Math.cos(t * 0.00004 + b.ph) * H * 0.025;
      const R = Math.max(W, H) * b.r;
      const g = ctx.createRadialGradient(b.x * W + dx, b.y * H + dy, 0, b.x * W + dx, b.y * H + dy, R);
      g.addColorStop(0, `rgba(${b.c},${b.a})`);
      g.addColorStop(0.45, `rgba(${b.c},${b.a * 0.4})`);
      g.addColorStop(1, `rgba(${b.c},0)`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    }

    // 星星
    for (const s of stars) {
      if (!reduce) {
        s.x += s.vx;
        s.y += s.vy;
        if (s.y > H + 2) { s.y = -2; s.x = Math.random() * W; }
        if (s.x < -2) s.x = W + 2;
        if (s.x > W + 2) s.x = -2;
      }
      const tw = 0.35 + 0.65 * Math.pow(Math.sin(t * 0.0012 * s.sp + s.ph) * 0.5 + 0.5, 2);
      ctx.fillStyle = s.hue + (0.25 + tw * 0.7).toFixed(3) + ')';
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r * (0.8 + tw * 0.5), 0, Math.PI * 2);
      ctx.fill();
    }

    // 流星雨
    if (!reduce) {
      for (let i = meteors.length - 1; i >= 0; i--) {
        const m = meteors[i];
        m.x += m.vx;
        m.y += m.vy;
        m.life++;
        const p = m.life / m.ttl;
        if (p >= 1 || m.y > H + 120 || m.x < -200 || m.x > W + 200) {
          meteors.splice(i, 1);
          continue;
        }
        // 淡入淡出
        const a = p < 0.15 ? p / 0.15 : (1 - (p - 0.15) / 0.85);
        const tailX = m.x - m.vx * (m.len / 7);
        const tailY = m.y - m.vy * (m.len / 7);

        const g = ctx.createLinearGradient(m.x, m.y, tailX, tailY);
        g.addColorStop(0, `rgba(255,255,255,${a})`);
        g.addColorStop(0.18, `rgba(200,235,255,${0.75 * a})`);
        g.addColorStop(0.55, `rgba(140,200,255,${0.28 * a})`);
        g.addColorStop(1, 'rgba(110,180,255,0)');
        ctx.strokeStyle = g;
        ctx.lineWidth = m.w;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(m.x, m.y);
        ctx.lineTo(tailX, tailY);
        ctx.stroke();

        // 头部亮点
        const hg = ctx.createRadialGradient(m.x, m.y, 0, m.x, m.y, 9 + m.w * 3);
        hg.addColorStop(0, `rgba(255,255,255,${a})`);
        hg.addColorStop(0.35, `rgba(190,235,255,${0.45 * a})`);
        hg.addColorStop(1, 'rgba(150,215,255,0)');
        ctx.fillStyle = hg;
        ctx.beginPath();
        ctx.arc(m.x, m.y, 6 + m.w * 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 底部地平辉光
    const hg = ctx.createLinearGradient(0, H * 0.72, 0, H);
    hg.addColorStop(0, 'rgba(30,80,140,0)');
    hg.addColorStop(1, 'rgba(30,90,150,.14)');
    ctx.fillStyle = hg;
    ctx.fillRect(0, H * 0.72, W, H * 0.28);
  };

  const loop = (ts) => {
    if (!running) return;
    requestAnimationFrame(loop);
    if (ts - last < STEP) return;
    last = ts;
    // 定时生成流星
    const gap = W > 900 ? 300 : 620;
    nextMeteor -= STEP;
    if (nextMeteor <= 0 && !reduce && meteors.length < 12) {
      nextMeteor = gap * (0.55 + Math.random() * 0.9);
      const dir = Math.random() < 0.5 ? 1 : -1;
      const big = Math.random() < 0.18;
      meteors.push({
        x: dir > 0 ? -80 - Math.random() * W * 0.2 : W + 80 + Math.random() * W * 0.2,
        y: -60 - Math.random() * H * 0.35,
        vx: dir * (2.6 + Math.random() * 2.6),
        vy: 4.4 + Math.random() * 3.0,
        len: 220 + Math.random() * 320,
        life: 0,
        ttl: 55 + Math.random() * 45,
        w: (big ? 2.4 : 1.2) + Math.random() * 1.6
      });
    }
    draw(ts);
  };

  const start = () => {
    if (running) return;
    running = true;
    requestAnimationFrame(loop);
  };
  const stop = () => { running = false; };

  // 调试：手动放一颗流星（也用于截图验证）
  window.__spawnMeteor = () => {
    meteors.push({ x: W * 0.85, y: -40, vx: -3.4, vy: 6.2, len: 320, life: 0, ttl: 70, w: 2.2 });
  };

  build();
  if (reduce) draw(0); else requestAnimationFrame(loop);

  let rt = null;
  window.addEventListener('resize', () => {
    clearTimeout(rt);
    rt = setTimeout(() => { build(); if (reduce) draw(0); }, 180);
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop(); else start();
  });

  /* ---------- 鼠标光晕 ---------- */
  if (aura) {
    const fine = window.matchMedia && window.matchMedia('(pointer: fine)').matches;
    if (!fine || reduce) {
      aura.style.display = 'none';
    } else {
      let tx = -999, ty = -999, cx = -999, cy = -999;
      window.addEventListener('pointermove', (e) => {
        tx = e.clientX; ty = e.clientY;
        aura.style.opacity = '1';
      }, { passive: true });
      window.addEventListener('pointerleave', () => { aura.style.opacity = '0'; });
      const follow = () => {
        cx += (tx - cx) * 0.12;
        cy += (ty - cy) * 0.12;
        aura.style.transform = `translate3d(${cx - 240}px, ${cy - 240}px, 0)`;
        requestAnimationFrame(follow);
      };
      follow();
    }
  }
})();

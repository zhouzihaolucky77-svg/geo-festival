/* =========================================================
   地理科创节 · 公共工具库
   画布自适应 / 动画循环 / 指针交互 / 数学 / 噪声 / 取色 / 组件
   全部无依赖，可直接在浏览器中运行
   ========================================================= */
window.GEO = window.GEO || {};

(function (G) {
  'use strict';

  const U = {};

  /* ---------------- 基础数学 ---------------- */
  U.clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  U.lerp = (a, b, t) => a + (b - a) * t;
  U.invLerp = (a, b, v) => (b === a ? 0 : (v - a) / (b - a));
  U.map = (v, a, b, c, d) => U.lerp(c, d, U.clamp(U.invLerp(a, b, v), 0, 1));
  U.smooth = (t) => t * t * (3 - 2 * t);
  U.easeOut = (t) => 1 - Math.pow(1 - t, 3);
  U.easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  U.deg = (r) => (r * 180) / Math.PI;
  U.rad = (d) => (d * Math.PI) / 180;
  U.fmt = (n, d = 0) => Number(n).toFixed(d);
  U.pad2 = (n) => String(n).padStart(2, '0');
  U.rand = (a, b) => a + Math.random() * (b - a);
  U.pick = (arr) => arr[(Math.random() * arr.length) | 0];
  U.TAU = Math.PI * 2;

  /* ---------------- 颜色 ---------------- */
  /**
   * 解析颜色 → {r,g,b}
   * 支持 #fff / #ffffff / rgb(r,g,b) / rgba(r,g,b,a) / 常见颜色名
   */
  const NAMED = {
    white: [255, 255, 255], black: [0, 0, 0], red: [248, 113, 113],
    green: [74, 222, 128], blue: [96, 165, 250], yellow: [250, 204, 21],
    orange: [251, 146, 60], cyan: [34, 211, 238], gray: [148, 163, 184]
  };
  U.hex2rgb = (col) => {
    if (col == null) return { r: 255, g: 255, b: 255 };
    if (typeof col === 'object' && 'r' in col) return { r: col.r | 0, g: col.g | 0, b: col.b | 0 };
    let s = String(col).trim();
    // rgb()/rgba()
    const m = s.match(/^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i);
    if (m) return { r: Math.round(+m[1]), g: Math.round(+m[2]), b: Math.round(+m[3]) };
    // 颜色名
    const named = NAMED[s.toLowerCase()];
    if (named) return { r: named[0], g: named[1], b: named[2] };
    // 十六进制
    s = s.replace('#', '');
    if (s.length === 3) s = s.split('').map((c) => c + c).join('');
    if (!/^[0-9a-f]{6}$/i.test(s)) return { r: 255, g: 255, b: 255 };
    const n = parseInt(s, 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  };
  U.rgba = (col, a) => {
    const c = U.hex2rgb(col);
    return `rgba(${c.r},${c.g},${c.b},${a})`;
  };
  U.mix = (h1, h2, t) => {
    const a = U.hex2rgb(h1), b = U.hex2rgb(h2);
    const r = Math.round(U.lerp(a.r, b.r, t));
    const g = Math.round(U.lerp(a.g, b.g, t));
    const bl = Math.round(U.lerp(a.b, b.b, t));
    return `rgb(${r},${g},${bl})`;
  };
  /** 多色标插值：stops = [[0,'#...'],[0.5,'#...'],[1,'#...']] */
  U.ramp = (stops) => (t) => {
    t = U.clamp(t, 0, 1);
    for (let i = 0; i < stops.length - 1; i++) {
      const [p0, c0] = stops[i], [p1, c1] = stops[i + 1];
      if (t >= p0 && t <= p1) return U.mix(c0, c1, U.invLerp(p0, p1, t));
    }
    return stops[stops.length - 1][1];
  };

  /* ---------------- 确定性随机 ---------------- */
  U.seedRandom = (seed) => {
    let s = seed >>> 0 || 1;
    return () => {
      s ^= s << 13; s >>>= 0;
      s ^= s >> 17;
      s ^= s << 5; s >>>= 0;
      return s / 4294967296;
    };
  };

  /* ---------------- 噪声（用于地形/云/纹理） ---------------- */
  const perm = new Uint8Array(512);
  (function initPerm() {
    const rnd = U.seedRandom(20261218);
    const p = new Uint8Array(256);
    for (let i = 0; i < 256; i++) p[i] = i;
    for (let i = 255; i > 0; i--) {
      const j = (rnd() * (i + 1)) | 0;
      const t = p[i]; p[i] = p[j]; p[j] = t;
    }
    for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
  })();

  const grad2 = (hash, x, y) => {
    const h = hash & 7;
    const u = h < 4 ? x : y;
    const v = h < 4 ? y : x;
    return ((h & 1) ? -u : u) + ((h & 2) ? -2 * v : 2 * v);
  };

  U.noise2 = (x, y) => {
    const X = Math.floor(x) & 255, Y = Math.floor(y) & 255;
    const xf = x - Math.floor(x), yf = y - Math.floor(y);
    const u = U.smooth(xf), v = U.smooth(yf);
    const aa = perm[perm[X] + Y];
    const ab = perm[perm[X] + Y + 1];
    const ba = perm[perm[X + 1] + Y];
    const bb = perm[perm[X + 1] + Y + 1];
    const x1 = U.lerp(grad2(aa, xf, yf), grad2(ba, xf - 1, yf), u);
    const x2 = U.lerp(grad2(ab, xf, yf - 1), grad2(bb, xf - 1, yf - 1), u);
    return U.lerp(x1, x2, v) * 0.5;
  };

  /** 分形叠加噪声，返回大致 -1..1 */
  U.fbm = (x, y, oct = 4, lac = 2, gain = 0.5) => {
    let amp = 1, freq = 1, sum = 0, norm = 0;
    for (let i = 0; i < oct; i++) {
      sum += amp * U.noise2(x * freq, y * freq);
      norm += amp;
      amp *= gain; freq *= lac;
    }
    return sum / norm;
  };

  /* ---------------- 画布控制器 ---------------- */
  /**
   * 创建自适应画布 + 渲染循环 + 指针交互
   * @param {HTMLElement} host 容器（.canvas-box）
   * @param {Function} draw   (ctx, w, h, t) => void
   * @param {Object} opts     { pointer:bool, onPointer:(type,x,y)=>void, still:bool }
   */
  U.stage = function (host, draw, opts = {}) {
    const canvas = document.createElement('canvas');
    canvas.style.touchAction = 'none';
    // 可访问性：画布可聚焦并被读屏识别，键盘用户也能操作 3D 视角
    canvas.tabIndex = 0;
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', opts.label || '交互式地理模型（支持拖动、滚轮、方向键操作）');
    host.appendChild(canvas);
    const ctx = canvas.getContext('2d', { alpha: opts.alpha !== false });
    let w = 0, h = 0, dpr = 1;
    let raf = 0, start = performance.now(), running = true;
    let t = 0;
    const listeners = [];

    const resize = () => {
      const r = host.getBoundingClientRect();
      const nw = Math.max(1, Math.round(r.width));
      const nh = Math.max(1, Math.round(r.height));
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (nw === w && nh === h) return;
      w = nw; h = nh;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      canvas.style.width = w + 'px';
      canvas.style.height = h + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (opts.onResize) opts.onResize(w, h);
      if (opts.still) safeDraw(t);
    };

    const ro = new ResizeObserver(resize);
    ro.observe(host);
    resize();

    let drawError = null;
    const safeDraw = (now) => {
      t = now;
      ctx.save();
      if (opts.clear !== false) ctx.clearRect(0, 0, w, h);
      try {
        draw(ctx, w, h, t);
      } catch (e) {
        if (!drawError) {
          drawError = e;
          console.error('[canvas draw error]', e);
        }
      }
      ctx.restore();
    };

    const loop = (now) => {
      if (!running) return;
      safeDraw((now - start) / 1000);
      raf = requestAnimationFrame(loop);
    };
    if (!opts.still) raf = requestAnimationFrame(loop);
    else safeDraw(0);

    const api = {
      canvas, ctx,
      get width() { return w; },
      get height() { return h; },
      get time() { return t; },
      get drawError() { return drawError; },
      redraw() { safeDraw(t); },
      destroy() {
        running = false;
        cancelAnimationFrame(raf);
        ro.disconnect();
        listeners.forEach(([el, ev, fn]) => el.removeEventListener(ev, fn));
        // 清掉全局键盘/双击监听，避免离开模型后仍劫持方向键
        if (typeof host.__camKeyCleanup === 'function') {
          try { host.__camKeyCleanup(); } catch (err) { /* ignore */ }
        }
        canvas.remove();
      }
    };

    /* 指针交互 */
    if (opts.pointer) {
      let down = false, lastX = 0, lastY = 0;
      const pos = (e) => {
        const r = canvas.getBoundingClientRect();
        return { x: e.clientX - r.left, y: e.clientY - r.top };
      };
      const onDown = (e) => {
        down = true;
        host.classList.add('dragging');
        const p = pos(e);
        lastX = p.x; lastY = p.y;
        // 先通知模型，再尝试指针捕获（捕获失败不能影响交互）
        try { opts.onPointer?.('down', p.x, p.y, e); } catch (err) { console.warn(err); }
        try {
          if (canvas.setPointerCapture && e.pointerId != null) {
            canvas.setPointerCapture(e.pointerId);
          }
        } catch (err) { /* 某些内置浏览器不支持，忽略 */ }
        if (e && e.cancelable) e.preventDefault?.();
      };
      const onMove = (e) => {
        const p = pos(e);
        try {
          if (down) opts.onPointer?.('drag', p.x, p.y, e, p.x - lastX, p.y - lastY);
          else opts.onPointer?.('move', p.x, p.y, e);
        } catch (err) { console.warn(err); }
        lastX = p.x; lastY = p.y;
        if (down && e && e.cancelable) e.preventDefault?.();
      };
      const onUp = (e) => {
        if (!down) return;
        down = false;
        host.classList.remove('dragging');
        const p = pos(e);
        try { opts.onPointer?.('up', p.x, p.y, e); } catch (err) { console.warn(err); }
        try { canvas.releasePointerCapture?.(e.pointerId); } catch (err) { /* ignore */ }
      };
      const onLeave = (e) => {
        opts.onPointer?.('leave', 0, 0, e);
      };
      canvas.addEventListener('pointerdown', onDown);
      canvas.addEventListener('pointermove', onMove);
      canvas.addEventListener('pointerup', onUp);
      canvas.addEventListener('pointercancel', onUp);
      canvas.addEventListener('pointerleave', onLeave);
      listeners.push(
        [canvas, 'pointerdown', onDown], [canvas, 'pointermove', onMove],
        [canvas, 'pointerup', onUp], [canvas, 'pointercancel', onUp],
        [canvas, 'pointerleave', onLeave]
      );
    }

    /* 触摸专用通道：只在没有 PointerEvent 的老内核（微信/QQ 内置）里启用，
       现代浏览器统一走上面的 pointer 事件，避免两套通道互相抢手势 */
    if (opts.pointer && !('onpointerdown' in window)) {
      let touchId = null, tlx = 0, tly = 0;
      const tpos = (t) => {
        const r = canvas.getBoundingClientRect();
        return { x: t.clientX - r.left, y: t.clientY - r.top };
      };
      canvas.addEventListener('touchstart', (e) => {
        if (e.touches.length !== 1) { touchId = null; return; }
        const t = e.touches[0];
        touchId = t.identifier;
        const p = tpos(t);
        tlx = p.x; tly = p.y;
        try { opts.onPointer?.('down', p.x, p.y, e); } catch (err) { console.warn(err); }
        if (e.cancelable) e.preventDefault();
      }, { passive: false });

      canvas.addEventListener('touchmove', (e) => {
        if (touchId === null) return;
        let t = null;
        for (let i = 0; i < e.touches.length; i++) {
          if (e.touches[i].identifier === touchId) { t = e.touches[i]; break; }
        }
        if (!t) return;
        const p = tpos(t);
        try { opts.onPointer?.('drag', p.x, p.y, e, p.x - tlx, p.y - tly); } catch (err) { console.warn(err); }
        tlx = p.x; tly = p.y;
        if (e.cancelable) e.preventDefault();
      }, { passive: false });

      const tEnd = (e) => {
        if (touchId === null) return;
        touchId = null;
        try { opts.onPointer?.('up', tlx, tly, e); } catch (err) { console.warn(err); }
      };
      canvas.addEventListener('touchend', tEnd);
      canvas.addEventListener('touchcancel', tEnd);

      // 兜底：手势被系统打断时也要复位
      window.addEventListener('blur', () => { if (touchId !== null) { touchId = null; } });
    }

    /* 兜底：部分内置浏览器（微信/QQ 等）不支持 PointerEvent，用鼠标+触摸事件 */
    if (!('onpointerdown' in window) && opts.pointer) {
      let down2 = false, lx = 0, ly = 0;
      const pos2 = (e) => {
        const r = canvas.getBoundingClientRect();
        const t = e.touches ? e.touches[0] : e;
        return { x: t.clientX - r.left, y: t.clientY - r.top };
      };
      const start = (e) => {
        down2 = true;
        host.classList.add('dragging');
        const p = pos2(e);
        lx = p.x; ly = p.y;
        opts.onPointer?.('down', p.x, p.y, e);
        e.preventDefault?.();
      };
      const move = (e) => {
        const p = pos2(e);
        if (down2) opts.onPointer?.('drag', p.x, p.y, e, p.x - lx, p.y - ly);
        else opts.onPointer?.('move', p.x, p.y, e);
        lx = p.x; ly = p.y;
        if (down2) e.preventDefault?.();
      };
      const end = (e) => {
        if (!down2) return;
        down2 = false;
        host.classList.remove('dragging');
        const p = pos2(e);
        opts.onPointer?.('up', p.x, p.y, e);
      };
      canvas.addEventListener('mousedown', start);
      window.addEventListener('mousemove', move);
      window.addEventListener('mouseup', end);
      canvas.addEventListener('touchstart', start, { passive: false });
      canvas.addEventListener('touchmove', move, { passive: false });
      canvas.addEventListener('touchend', end);
      canvas.addEventListener('touchcancel', end);
    }

    return api;
  };

  /* ---------------- 绘图助手 ---------------- */
  U.roundRect = (ctx, x, y, w, h, r) => {
    if (!(w > 0) || !(h > 0)) return;
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  };

  U.text = (ctx, str, x, y, opts = {}) => {
    const {
      size = 12, color = '#cfd9f0', weight = 400, align = 'left',
      baseline = 'middle', family = null, alpha = 1, shadow = 0
    } = opts;
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.font = `${weight} ${size}px ${family || '"PingFang SC","Microsoft YaHei",system-ui,sans-serif'}`;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = baseline;
    if (shadow) {
      ctx.shadowColor = 'rgba(0,0,0,.65)';
      ctx.shadowBlur = shadow;
    }
    ctx.fillText(str, x, y);
    ctx.restore();
  };

  U.line = (ctx, x1, y1, x2, y2, color, width = 1, dash = null) => {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    if (dash) ctx.setLineDash(dash);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.restore();
  };

  U.arrow = (ctx, x1, y1, x2, y2, color, width = 1.6, headSize = 7) => {
    const a = Math.atan2(y2 - y1, x2 - x1);
    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x2, y2);
    ctx.lineTo(x2 - headSize * Math.cos(a - 0.42), y2 - headSize * Math.sin(a - 0.42));
    ctx.lineTo(x2 - headSize * Math.cos(a + 0.42), y2 - headSize * Math.sin(a + 0.42));
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };

  U.dot = (ctx, x, y, r, color) => {
    ctx.save();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, U.TAU);
    ctx.fill();
    ctx.restore();
  };

  U.glowDot = (ctx, x, y, r, color, blur = 18) => {
    ctx.save();
    ctx.shadowColor = color;
    ctx.shadowBlur = blur;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, U.TAU);
    ctx.fill();
    ctx.restore();
  };

  /** 画一段平滑折线（Catmull-Rom 转贝塞尔） */
  U.smoothLine = (ctx, pts, color, width = 2, close = false) => {
    if (pts.length < 2) return;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i - 1] || pts[i];
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const p3 = pts[i + 2] || p2;
      const c1x = p1.x + (p2.x - p0.x) / 6;
      const c1y = p1.y + (p2.y - p0.y) / 6;
      const c2x = p2.x - (p3.x - p1.x) / 6;
      const c2y = p2.y - (p3.y - p1.y) / 6;
      ctx.bezierCurveTo(c1x, c1y, c2x, c2y, p2.x, p2.y);
    }
    if (close) ctx.closePath();
    ctx.stroke();
    ctx.restore();
  };

  /* ---------------- 日期工具 ---------------- */
  U.earthTilt = 23.44;
  /** 日序（1-365/366）→ 太阳直射点纬度（°） */
  U.declination = (doy) => {
    // 以春分(第80天)、秋分(第266天)严格为零点，夏至≈+23.44°、冬至≈-23.44°
    // （原式在这两天给出 0.4°S / 0.9°S，与“二分日直射赤道”的课堂结论对不上）
    return 23.44 * Math.sin(Math.PI * (doy - 80) / 186);
  };
  /** 纬度+日序 → 正午太阳高度角（°） */
  U.solarAltitude = (lat, doy) => {
    return 90 - Math.abs(lat - U.declination(doy));
  };
  /** 纬度+日序 → 昼长（小时） */
  U.dayLength = (lat, doy) => {
    const dec = U.rad(U.declination(doy));
    const la = U.rad(Math.max(-89.5, Math.min(89.5, lat)));
    const cosH = -Math.tan(la) * Math.tan(dec);
    if (cosH >= 1) return 0;
    if (cosH <= -1) return 24;
    return (2 * Math.acos(cosH) * 180) / Math.PI / 15;
  };
  /** 日序 → 日期文字 */
  U.doyToDate = (doy) => {
    const d = new Date(2027, 0, 1);
    d.setDate(d.getDate() + Math.round(doy) - 1);
    return `${d.getMonth() + 1}月${d.getDate()}日`;
  };
  /** 节气/关键日期 */
  U.keyDates = [
    { doy: 80, name: '春分', short: '春分' },
    { doy: 172, name: '夏至', short: '夏至' },
    { doy: 266, name: '秋分', short: '秋分' },
    { doy: 355, name: '冬至', short: '冬至' }
  ];

  /* ---------------- UI 组件（DOM） ---------------- */
  U.el = (tag, cls, html) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  };

  /**
   * 滑块控件
   * @returns {{el:HTMLElement, set:(v)=>void, get:()=>number}}
   */
  U.slider = function (cfg) {
    const {
      label = '', min = 0, max = 100, step = 1, value = 50,
      format = (v) => v, hint = '', accent = null, onInput = null
    } = cfg;
    const el = U.el('div', 'ctrl');
    if (accent) el.style.setProperty('--accent', accent);
    const lab = U.el('div', 'ctrl-label');
    const l = U.el('span', null, label);
    const b = U.el('b');
    lab.append(l, b);
    const input = U.el('input');
    input.type = 'range';
    input.min = min; input.max = max; input.step = step; input.value = value;
    if (label) input.setAttribute('aria-label', label);
    const hintEl = hint ? U.el('div', 'ctrl-hint', hint) : null;

    const sync = () => {
      b.textContent = format(Number(input.value));
      const pct = ((Number(input.value) - min) / (max - min)) * 100;
      input.style.setProperty('--fill', pct + '%');
    };
    input.addEventListener('input', () => { sync(); onInput?.(Number(input.value)); });
    sync();

    // 精细调节：− / + 按钮（按住 Shift 时为 1/10 步长）
    let row = null;
    if (cfg.fine !== false) {
      row = U.el('div', 'fine-row');
      const mkBtn = (txt, dir) => {
        const btn = U.el('button', 'fine-btn', txt);
        btn.type = 'button';
        let timer = 0;
        const nudge = (e) => {
          const d = (e && e.shiftKey ? step / 10 : step) * dir;
          const nv = U.clamp(Number(input.value) + d, min, max);
          input.value = nv;
          sync();
          onInput?.(nv);
        };
        const start = (e) => {
          e.preventDefault();
          nudge(e);
          timer = setInterval(() => nudge(e), 90);
        };
        const stop = () => clearInterval(timer);
        btn.addEventListener('pointerdown', start);
        btn.addEventListener('pointerup', stop);
        btn.addEventListener('pointerleave', stop);
        btn.addEventListener('pointercancel', stop);
        return btn;
      };
      row.append(mkBtn('−', -1), input, mkBtn('+', 1));
      el.append(lab, row);
    } else {
      el.append(lab, input);
    }
    if (hintEl) el.append(hintEl);

    return {
      el,
      input,
      set(v) { input.value = v; sync(); },
      get() { return Number(input.value); }
    };
  };

  /** 分段按钮组 */
  U.segmented = function (cfg) {
    const { label = '', options = [], value = 0, onChange = null, accent = null, hint = '' } = cfg;
    const el = U.el('div', 'ctrl');
    if (accent) el.style.setProperty('--accent', accent);
    if (label) el.append(U.el('div', 'ctrl-label', `<span>${label}</span>`));
    const seg = U.el('div', 'seg');
    if (label) seg.setAttribute('role', 'group');
    if (label) seg.setAttribute('aria-label', label);
    const setOn = (i) => btns.forEach((x, k) => {
      x.classList.toggle('on', k === i);
      x.setAttribute('aria-pressed', String(k === i));
    });
    const btns = options.map((o, i) => {
      const btn = U.el('button', i === value ? 'on' : '', o.label);
      btn.type = 'button';
      btn.setAttribute('aria-pressed', String(i === value));
      btn.addEventListener('click', () => {
        setOn(i);
        onChange?.(i, o.value);
      });
      seg.append(btn);
      return btn;
    });
    el.append(seg);
    if (hint) el.append(U.el('div', 'ctrl-hint', hint));

    return {
      el,
      select(i) {
        setOn(i);
      },
      get() { return btns.findIndex((b) => b.classList.contains('on')); }
    };
  };

  /** 开关 */
  U.toggle = function (cfg) {
    const { label = '', value = false, onChange = null, accent = null } = cfg;
    const el = U.el('div', 'switch-row');
    if (accent) el.style.setProperty('--accent', accent);
    const txt = U.el('span', null, label);
    const sw = U.el('div', 'switch' + (value ? ' on' : ''));
    sw.setAttribute('role', 'switch');
    sw.setAttribute('aria-checked', String(value));
    if (label) sw.setAttribute('aria-label', label);
    sw.tabIndex = 0;
    const flip = () => {
      const on = !sw.classList.contains('on');
      sw.classList.toggle('on', on);
      sw.setAttribute('aria-checked', String(on));
      onChange?.(on);
    };
    sw.addEventListener('click', flip);
    sw.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); flip(); }
    });
    el.append(txt, sw);
    return { el, set(on) { sw.classList.toggle('on', on); sw.setAttribute('aria-checked', String(on)); } };
  };

  /** 数据读出块 */
  U.readouts = function (items) {
    const el = U.el('div', 'readouts');
    const map = {};
    items.forEach((it) => {
      const r = U.el('div', 'readout');
      const s = U.el('span', null, it.label);
      const b = U.el('b', null, it.value ?? '—');
      r.append(s, b);
      el.append(r);
      map[it.key] = b;
    });
    return {
      el,
      set(key, value, unit) {
        const b = map[key];
        if (!b) return;
        b.innerHTML = unit ? `${value}<small>${unit}</small>` : String(value);
      }
    };
  };

  U.legend = function (items) {
    const el = U.el('div', 'legend');
    items.forEach((it) => {
      const s = U.el('span', null, `<i style="background:${it.color}"></i>${it.label}`);
      el.append(s);
    });
    return el;
  };

  /* ---------------- 模型外壳 ---------------- */
  /**
   * 在容器里创建标准交互舞台
   * @param {HTMLElement} root 模型挂载根节点
   * @param {Object} cfg { hint, aspect, pointer, draw, accent }
   * @returns {{stage, canvasBox, headEl, ctrlEl, accent}}
   */
  U.stageShell = function (root, cfg) {
    const accent = cfg.accent || '#22d3ee';
    const shell = U.el('div', 'stage');
    shell.style.setProperty('--accent', accent);

    const head = U.el('div', 'stage-head');
    const hl = U.el('div', 'sh-l');
    hl.innerHTML = `<span class="dot"></span><span>${cfg.hint || '可交互 · 拖动或调节参数'}</span>`;
    const hint = U.el('div', 'hint', cfg.hintRight || '');
    head.append(hl, hint);
    shell.append(head);

    const box = U.el('div', 'canvas-box');
    if (cfg.aspect) box.style.aspectRatio = cfg.aspect;
    // HUD 边框（四角括号 + 扫描线）
    const hud = U.el('div', 'hud-frame');
    hud.innerHTML = '<i class="hc tl"></i><i class="hc tr"></i><i class="hc bl"></i><i class="hc br"></i><span class="hud-scan"></span>';
    box.append(hud);
    shell.append(box);

    root.append(shell);
        // 首次操作提示：第一次按下后自动淡出
    if (cfg.dragHint) {
      const badge = U.el('div', 'first-hint', cfg.dragHint);
      box.appendChild(badge);
      const hide = () => {
        badge.classList.add('hide');
        setTimeout(() => badge.remove(), 700);
      };
      box.addEventListener('pointerdown', hide, { once: true });
      box.addEventListener('touchstart', hide, { once: true });
    }

return { shell, head, box, accent, hintEl: hint };
  };

  G.util = U;
})(window.GEO);





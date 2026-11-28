/* =========================================================
   模型 09 · 喀斯特地貌演化（美术重制版）
   地质剖面风格：分层石灰岩 / 溶蚀漏斗 / 落水洞 / 地下溶洞暗河
   ========================================================= */
(function (G) {
  'use strict';
  const U = G.util;

  const STAGES = [
    { t: 0.00, name: '初期 · 溶沟石芽', desc: '地表水沿石灰岩裂隙下渗，溶蚀出细小的溶沟与石芽。' },
    { t: 0.22, name: '发育 · 溶蚀漏斗', desc: '裂隙扩大形成漏斗状洼地，地表水开始集中下渗。' },
    { t: 0.45, name: '成熟 · 落水洞与溶洞', desc: '漏斗底部出现落水洞，地下水沿层面溶蚀形成地下溶洞。' },
    { t: 0.72, name: '鼎盛 · 峰丛峰林', desc: '溶洞坍塌、地表被分割，残留的石峰连成峰丛或孤立成峰林。' },
    { t: 0.95, name: '晚期 · 残丘与溶蚀平原', desc: '石峰被进一步溶蚀降低，形成残丘与宽广的溶蚀平原。' }
  ];

  // 漏斗位置（相对 x）
  const FUNNELS = [
    { c: 0.27, born: 0.16, w: 0.030, d: 0.20 },
    { c: 0.52, born: 0.26, w: 0.038, d: 0.26 },
    { c: 0.76, born: 0.38, w: 0.032, d: 0.22 }
  ];

  G.models_impl = G.models_impl || {};

  G.models_impl['karst'] = function (root, ctxInfo) {
    const accent = ctxInfo.accent;
    const { box, shell, hintEl } = U.stageShell(root, {
      accent,
      hint: '拖动时间轴，观察地表与地下的同步演化',
      hintRight: '地质剖面 · 时间压缩百万倍'
    });

    let prog = 0.45;
    let playing = false;
    let rain = 0.6;
    let showCave = true;
    let showRain = true;
    let showLabels = true;
    let drops = [];
    let ripples = [];
    let lastT = 0;
    let playBtn = null;

    const stageName = (p) => {
      let best = STAGES[0];
      for (const s of STAGES) if (p >= s.t - 0.02) best = s;
      return best;
    };

    /* ---- 地表高程（含漏斗凹陷） ---- */
    const surfaceY = (x, p) => {
      // x: 0..1；返回值 0..1（越小越高）

      // ① 基准面：高原 → 溶蚀平原（幅度大，肉眼明显）
      const plain = U.smooth(p);
      let y = U.lerp(0.50, 0.76, plain);

      // ② 早期：细密的溶沟石芽
      const groove = Math.exp(-Math.pow((p - 0.07) / 0.13, 2));
      y += (Math.sin(x * 96) * 0.010 + Math.sin(x * 173 + 1.3) * 0.005) * groove;

      // ③ 峰丛：中期强烈抬升，晚期大幅降低
      const grow = U.smooth(U.clamp((p - 0.16) / 0.42, 0, 1));
      const decay = U.smooth(U.clamp((p - 0.70) / 0.30, 0, 1));
      const peaks = [
        { c: 0.08, h: 0.30, w: 0.052 }, { c: 0.19, h: 0.40, w: 0.040 },
        { c: 0.35, h: 0.26, w: 0.050 }, { c: 0.47, h: 0.36, w: 0.043 },
        { c: 0.62, h: 0.24, w: 0.052 }, { c: 0.72, h: 0.42, w: 0.040 },
        { c: 0.86, h: 0.30, w: 0.048 }, { c: 0.95, h: 0.34, w: 0.042 }
      ];
      for (const pk of peaks) {
        const dx = (x - pk.c) / pk.w;
        y -= Math.exp(-dx * dx * 1.45) * pk.h * 1.35 * grow * (1 - decay * 0.80);
      }

      // ④ 溶蚀漏斗：随时间加深、加宽
      for (const f of FUNNELS) {
        const a = U.clamp((p - f.born) / 0.26, 0, 1);
        if (a <= 0) continue;
        const dx = (x - f.c) / (f.w * (0.55 + a * 0.9));
        y += Math.exp(-dx * dx * 1.15) * f.d * a * 1.05;
      }

      // ⑤ 细碎起伏
      y += U.fbm(x * 9, 3.1, 2) * 0.008;
      return U.clamp(y, 0.06, 0.94);
    };

    const draw = (c, w, h, t) => {
      const dt = lastT ? Math.min(0.05, t - lastT) : 0.016;
      lastT = t;
      if (playing) {
        prog += dt * 0.085;
        if (prog >= 1) {
          prog = 1; playing = false;
          playBtn.classList.remove('active');
          playBtn.textContent = '▶ 播放';
        }
        sProg.set(prog);
      }

      const st = stageName(prog);
      c.clearRect(0, 0, w, h);

      const groundTop = h * 0.10;
      const surfaceBase = h * 0.52;
      const bottom = h - 52;

      /* ================= 天空 ================= */
      const sky = c.createLinearGradient(0, 0, 0, surfaceBase);
      sky.addColorStop(0, '#060d1a');
      sky.addColorStop(0.45, '#0c1e33');
      sky.addColorStop(0.78, '#15304f');
      sky.addColorStop(1, '#22456b');
      c.fillStyle = sky;
      c.fillRect(0, 0, w, surfaceBase);

      // 远处山影：底边逐点贴合地表，形成"山后之山"的层次
      for (let layer = 0; layer < 2; layer++) {
        const amp = layer === 0 ? 26 : 16;
        const shift = layer === 0 ? 46 : 20;
        c.beginPath();
        c.moveTo(0, surfaceY(0, prog) * h);
        for (let x = 0; x <= w; x += 10) {
          const n = U.fbm(x * 0.0026 + layer * 7, layer * 3.3, 3);
          const top = surfaceY(x / w, prog) * h - shift + n * amp;
          c.lineTo(x, top);
        }
        // 沿地表回描，闭合
        for (let x = w; x >= 0; x -= 10) {
          c.lineTo(x, surfaceY(x / w, prog) * h + 1);
        }
        c.closePath();
        c.fillStyle = layer === 0 ? 'rgba(14,34,56,.45)' : 'rgba(24,50,76,.38)';
        c.fill();
      }

      // 地平线雾
      const haze = c.createLinearGradient(0, surfaceBase - 70, 0, surfaceBase + 6);
      haze.addColorStop(0, 'rgba(90,150,200,0)');
      haze.addColorStop(1, 'rgba(120,175,215,.22)');
      c.fillStyle = haze;
      c.fillRect(0, surfaceBase - 70, w, 76);

      /* ================= 岩体 ================= */
      const pts = [];
      const N = 260;
      for (let i = 0; i <= N; i++) {
        const x = i / N;
        pts.push({ x: x * w, y: surfaceY(x, prog) * h });
      }

      const rockGrad = c.createLinearGradient(0, surfaceBase * 0.55, 0, bottom);
      rockGrad.addColorStop(0, '#e6dcc4');
      rockGrad.addColorStop(0.18, '#cfc3a8');
      rockGrad.addColorStop(0.48, '#a89c83');
      rockGrad.addColorStop(0.78, '#6f6757');
      rockGrad.addColorStop(1, '#4a4539');

      c.save();
      c.beginPath();
      c.moveTo(0, bottom);
      c.lineTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) c.lineTo(pts[i].x, pts[i].y);
      c.lineTo(w, bottom);
      c.closePath();
      c.fillStyle = rockGrad;
      c.fill();
      c.restore();

      // 岩层层理
      c.save();
      c.beginPath();
      c.moveTo(0, bottom);
      c.lineTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) c.lineTo(pts[i].x, pts[i].y);
      c.lineTo(w, bottom);
      c.closePath();
      c.clip();
      for (let i = 1; i < 16; i++) {
        const yy = surfaceBase * 0.62 + i * (bottom - surfaceBase * 0.62) / 16;
        const wob = (i % 3) * 4;
        c.beginPath();
        c.moveTo(0, yy + wob);
        for (let x = 0; x <= w; x += 26) {
          c.lineTo(x, yy + wob + Math.sin(x * 0.006 + i) * 5 + U.fbm(x * 0.004, i, 2) * 8);
        }
        c.strokeStyle = i % 4 === 0 ? 'rgba(70,60,45,.30)' : 'rgba(90,80,62,.16)';
        c.lineWidth = i % 4 === 0 ? 1.6 : 0.8;
        c.stroke();
      }
      // 岩体暗角
      const vig = c.createLinearGradient(w * 0.5, surfaceBase, w * 0.5, bottom);
      vig.addColorStop(0, 'rgba(0,0,0,0)');
      vig.addColorStop(1, 'rgba(10,8,4,.20)');
      c.fillStyle = vig;
      c.fillRect(0, surfaceBase, w, bottom - surfaceBase);
      c.restore();

      /* ================= 地表轮廓高光 ================= */
      c.save();
      c.beginPath();
      c.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) c.lineTo(pts[i].x, pts[i].y);
      c.strokeStyle = 'rgba(255,250,235,.85)';
      c.lineWidth = 2;
      c.stroke();
      c.strokeStyle = 'rgba(255,240,200,.18)';
      c.lineWidth = 6;
      c.stroke();
      c.restore();

      /* ================= 漏斗阴影 ================= */
      for (const f of FUNNELS) {
        const a = U.clamp((prog - f.born) / 0.30, 0, 1);
        if (a <= 0.02) continue;
        const cx = f.c * w;
        const cy = surfaceY(f.c, prog) * h + f.d * h * a * 0.55;
        const rr = f.w * w * (1.4 + a * 1.6);
        const g = c.createRadialGradient(cx, cy - rr * 0.25, rr * 0.05, cx, cy, rr * 1.35);
        g.addColorStop(0, `rgba(26,22,14,${0.55 * a})`);
        g.addColorStop(0.5, `rgba(60,52,38,${0.28 * a})`);
        g.addColorStop(1, 'rgba(70,62,45,0)');
        c.fillStyle = g;
        c.beginPath();
        c.ellipse(cx, cy - rr * 0.18, rr * 1.25, rr * 0.72, 0, 0, U.TAU);
        c.fill();
      }

      /* ================= 落水洞 ================= */
      for (const f of FUNNELS) {
        const a = U.clamp((prog - f.born - 0.10) / 0.24, 0, 1);
        if (a <= 0.02) continue;
        const cx = f.c * w;
        const top = surfaceY(f.c, prog) * h + f.d * h * 0.30 * a;
        const shaftW = f.w * w * 0.34 * (0.7 + a * 0.5);
        const shaftH = f.d * h * 1.5 * a;

        // 洞身：上宽下窄，带渐变的深色
        const g = c.createLinearGradient(cx, top, cx, top + shaftH);
        g.addColorStop(0, 'rgba(18,16,12,.95)');
        g.addColorStop(0.55, 'rgba(10,10,9,.92)');
        g.addColorStop(1, 'rgba(18,26,32,.85)');
        c.beginPath();
        c.moveTo(cx - shaftW, top);
        c.bezierCurveTo(cx - shaftW * 0.75, top + shaftH * 0.45, cx - shaftW * 0.5, top + shaftH * 0.75, cx - shaftW * 0.42, top + shaftH);
        c.lineTo(cx + shaftW * 0.42, top + shaftH);
        c.bezierCurveTo(cx + shaftW * 0.5, top + shaftH * 0.75, cx + shaftW * 0.75, top + shaftH * 0.45, cx + shaftW, top);
        c.closePath();
        c.fillStyle = g;
        c.fill();

        // 洞口边缘的石牙
        c.save();
        c.beginPath();
        c.moveTo(cx - shaftW, top);
        c.bezierCurveTo(cx - shaftW * 0.7, top + shaftH * 0.4, cx - shaftW * 0.45, top + shaftH * 0.7, cx - shaftW * 0.42, top + shaftH);
        c.strokeStyle = 'rgba(240,232,210,.30)';
        c.lineWidth = 1.2;
        c.stroke();
        c.restore();

        // 洞底微光（地下水面）
        if (a > 0.5) {
          const gg = c.createRadialGradient(cx, top + shaftH * 0.96, 0, cx, top + shaftH * 0.96, shaftW * 1.4);
          gg.addColorStop(0, 'rgba(80,190,235,.45)');
          gg.addColorStop(1, 'rgba(80,190,235,0)');
          c.fillStyle = gg;
          c.beginPath();
          c.ellipse(cx, top + shaftH * 0.96, shaftW * 1.4, shaftW * 0.4, 0, 0, U.TAU);
          c.fill();
        }
      }

      /* ================= 地下溶洞 ================= */
      if (showCave) {
        const caveA = U.smooth(U.clamp((prog - 0.26) / 0.24, 0, 1));
        if (caveA > 0.02) {
          const rockTop = surfaceBase;
          const rockH = Math.max(40, bottom - rockTop);
          const chambers = [
            { cx: 0.315, cy: 0.56, rw: 0.088, rh: 0.17, seed: 1.7 },
            { cx: 0.655, cy: 0.62, rw: 0.080, rh: 0.15, seed: 4.2 }
          ];

          // 不规则腔室轮廓
          const blob = (ch) => {
            const cx = ch.cx * w;
            // 相对"当地地表"定位，避免地表下降后溶洞浮出地面
            const topY = surfaceY(ch.cx, prog) * h;
            const cy = topY + ch.cy * Math.max(60, bottom - topY);
            const rw = ch.rw * w * caveA;
            const rh = ch.rh * Math.max(60, bottom - topY) * caveA;
            const pts = [];
            const M = 64;
            for (let i = 0; i <= M; i++) {
              const th = (i / M) * U.TAU;
              const k = 1 + 0.16 * Math.sin(3 * th + ch.seed) + 0.09 * Math.sin(5 * th + ch.seed * 2);
              pts.push({
                x: cx + Math.cos(th) * rw * k,
                y: cy + Math.sin(th) * rh * k
              });
            }
            return { pts, cx, cy, rw, rh, seed: ch.seed };
          };

          // 连接通道
          const c1 = blob(chambers[0]);
          const c2 = blob(chambers[1]);
          if (caveA > 0.35) {
            c.save();
            c.beginPath();
            c.moveTo(c1.cx + c1.rw * 0.6, c1.cy + c1.rh * 0.1);
            c.quadraticCurveTo((c1.cx + c2.cx) / 2, c1.cy + c1.rh * 0.9,
                               c2.cx - c2.rw * 0.7, c2.cy + c2.rh * 0.05);
            c.strokeStyle = `rgba(10,10,10,${0.96 * caveA})`;
            c.lineWidth = Math.max(10, rockH * 0.10);
            c.lineCap = 'round';
            c.stroke();
            c.restore();
          }

          for (const ch of [c1, c2]) {
            c.save();
            c.beginPath();
            c.moveTo(ch.pts[0].x, ch.pts[0].y);
            for (let i = 1; i < ch.pts.length; i++) c.lineTo(ch.pts[i].x, ch.pts[i].y);
            c.closePath();

            const cg = c.createRadialGradient(
              ch.cx, ch.cy - ch.rh * 0.35, ch.rw * 0.08,
              ch.cx, ch.cy, ch.rw * 1.25
            );
            cg.addColorStop(0, `rgba(6,7,8,${0.98 * caveA})`);
            cg.addColorStop(0.6, `rgba(12,14,16,${0.96 * caveA})`);
            cg.addColorStop(1, `rgba(30,34,40,${0.86 * caveA})`);
            c.fillStyle = cg;
            c.fill();

            // 洞顶轮廓光
            c.strokeStyle = `rgba(205,215,228,${0.30 * caveA})`;
            c.lineWidth = 1.3;
            c.stroke();
            c.restore();

            // 钟乳石 / 石笋
            const n = 7;
            for (let i = 0; i < n; i++) {
              const th = Math.PI * (0.15 + (i / n) * 0.7);
              const bx = ch.cx + Math.cos(th) * ch.rw * 0.92;
              const by = ch.cy + Math.sin(th) * ch.rh * 0.92;
              const lh = ch.rh * (0.35 + Math.abs(U.noise2(i * 2.7, ch.seed)) * 0.45);
              const wd = 2.2 + Math.abs(U.noise2(i, 3)) * 2;

              const sg = c.createLinearGradient(bx, by, bx, by + lh);
              sg.addColorStop(0, `rgba(200,210,220,${0.85 * caveA})`);
              sg.addColorStop(1, `rgba(150,162,175,${0.30 * caveA})`);
              c.fillStyle = sg;
              c.beginPath();
              c.moveTo(bx - wd, by);
              c.lineTo(bx + wd, by);
              c.lineTo(bx + 0.4, by + lh);
              c.closePath();
              c.fill();

              // 石笋
              const gy = ch.cy + ch.rh * 0.86;
              const sg2 = c.createLinearGradient(bx, gy, bx, gy - lh * 0.62);
              sg2.addColorStop(0, `rgba(176,188,200,${0.72 * caveA})`);
              sg2.addColorStop(1, `rgba(140,152,164,${0.28 * caveA})`);
              c.fillStyle = sg2;
              c.beginPath();
              c.moveTo(bx - wd * 1.1, gy);
              c.lineTo(bx + wd * 1.1, gy);
              c.lineTo(bx, gy - lh * 0.62);
              c.closePath();
              c.fill();
            }

            // 洞内暗河（裁剪在洞体内）
            if (caveA > 0.55) {
              const ry = ch.cy + ch.rh * 0.72;
              c.save();
              c.beginPath();
              c.moveTo(ch.pts[0].x, ch.pts[0].y);
              for (let i = 1; i < ch.pts.length; i++) c.lineTo(ch.pts[i].x, ch.pts[i].y);
              c.closePath();
              c.clip();

              c.beginPath();
              c.ellipse(ch.cx, ry, ch.rw * 1.1, ch.rh * 0.30, 0, 0, U.TAU);
              const wg = c.createLinearGradient(ch.cx, ry - 6, ch.cx, ry + 8);
              wg.addColorStop(0, `rgba(130,220,248,${0.85 * caveA})`);
              wg.addColorStop(1, `rgba(24,80,120,${0.7 * caveA})`);
              c.fillStyle = wg;
              c.fill();

              // 水面反光
              const flow = (t * 0.8) % 1;
              for (let k = 0; k < 4; k++) {
                const fx = ch.cx - ch.rw + ((flow + k / 4) % 1) * ch.rw * 2;
                c.strokeStyle = `rgba(215,248,255,${0.55 * caveA})`;
                c.lineWidth = 1.3;
                c.beginPath();
                c.moveTo(fx - 9, ry - 0.5);
                c.lineTo(fx + 9, ry + 1.5);
                c.stroke();
              }
              c.restore();
            }
          }
        }
      }

      /* ================= 降雨 ================= */
      if (showRain) {
        const target = Math.round(16 + rain * 150);
        // 动态数量
        if (drops.length < target) {
          for (let i = drops.length; i < target; i++) {
            drops.push({ x: Math.random(), y: -Math.random() * 0.7, sp: 0.5 + Math.random() * 0.9 });
          }
        } else if (drops.length > target) {
          drops.length = target;
        }

        const speed = 0.55 + rain * 1.7;
        const len = 6 + rain * 20;
        const alpha = 0.10 + rain * 0.55;

        for (const d of drops) {
          d.y += dt * d.sp * speed * 1.3;
          if (d.y > 1) { d.y = -0.06; d.x = Math.random(); }
          const px = d.x * w;
          const py = d.y * h;
          const gy = surfaceY(d.x, prog) * h;
          if (py > gy - 2) {
            // 落地：生成溅射
            if (d.y < 1 && Math.random() < 0.5) {
              ripples.push({ x: px, y: gy, t: 0, s: 0.6 + Math.random() * 0.8 });
              if (ripples.length > 90) ripples.shift();
            }
            d.x = Math.random();
            d.y = -0.06;
            continue;
          }
          c.save();
          c.strokeStyle = `rgba(150,205,255,${alpha})`;
          c.lineWidth = 0.8 + rain * 0.8;
          c.beginPath();
          c.moveTo(px, py);
          c.lineTo(px - len * 0.12, py + len);
          c.stroke();
          c.restore();
        }

        // 溅射涟漪
        for (let i = ripples.length - 1; i >= 0; i--) {
          const rp = ripples[i];
          rp.t += dt * 2.4;
          if (rp.t >= 1) { ripples.splice(i, 1); continue; }
          const rr = (2 + rp.t * 10) * rp.s;
          c.save();
          c.strokeStyle = `rgba(170,225,255,${(1 - rp.t) * 0.5 * (0.3 + rain)})`;
          c.lineWidth = 1;
          c.beginPath();
          c.ellipse(rp.x, rp.y, rr, rr * 0.32, 0, Math.PI, 0);
          c.stroke();
          c.restore();
        }
      }
      /* ================= 标注 ================= */
      if (showLabels) {
        const lab = (x, y, tx, ty, text, color, alpha = 1) => {
          c.save();
          c.globalAlpha = alpha;
          c.strokeStyle = color;
          c.lineWidth = 1;
          c.setLineDash([3, 3]);
          c.beginPath();
          c.moveTo(x, y);
          c.lineTo(tx, ty);
          c.stroke();
          c.setLineDash([]);
          c.restore();
          U.text(c, text, tx + (tx > x ? 6 : -6), ty, {
            size: 9.5, align: tx > x ? 'left' : 'right', color, weight: 600, shadow: 5, alpha
          });
        };

        const f1 = FUNNELS[1];
        if (prog > f1.born + 0.05) {
          const fx = f1.c * w, fy = surfaceY(f1.c, prog) * h;
          lab(fx, fy + 10, fx + 52, fy - 40, '溶蚀漏斗', 'rgba(255,225,160,.95)', U.clamp((prog - f1.born) / 0.2, 0, 1));
        }
        if (prog > 0.42) {
          const fx = FUNNELS[0].c * w, fy = surfaceY(FUNNELS[0].c, prog) * h;
          lab(fx - 6, fy + 46, fx - 62, fy + 60, '落水洞', 'rgba(160,225,255,.95)', U.clamp((prog - 0.42) / 0.2, 0, 1));
        }
        if (prog > 0.5 && showCave) {
          const cx = w * 0.5, cy = surfaceBase + (bottom - surfaceBase) * 0.52;
          lab(cx + 30, cy + 4, cx + 96, cy - 26, '地下溶洞', 'rgba(190,220,255,.95)', U.clamp((prog - 0.5) / 0.2, 0, 1));
          lab(cx - 20, cy + 26, cx - 92, cy + 46, '地下暗河', 'rgba(140,220,255,.95)', U.clamp((prog - 0.56) / 0.2, 0, 1));
        }
        if (prog > 0.72) {
          const px = 0.70 * w, py = surfaceY(0.70, prog) * h;
          lab(px, py, px + 30, py - 30, '峰丛 / 峰林', 'rgba(255,240,200,.95)', U.clamp((prog - 0.72) / 0.15, 0, 1));
        }
      }

      /* ================= HUD ================= */
      U.text(c, '喀斯特地貌发育过程', 18, 22, { size: 12.5, weight: 700, color: '#e8f0ff' });
      U.text(c, st.name, 18, 40, { size: 10.5, color: U.rgba(accent, 0.95), weight: 600 });

      // 阶段进度条
      const barY = h - 20;
      const barX0 = 18, barX1 = w - 18;
      c.save();
      c.beginPath();
      c.moveTo(barX0, barY);
      c.lineTo(barX1, barY);
      c.strokeStyle = 'rgba(140,170,220,.18)';
      c.lineWidth = 3;
      c.stroke();
      c.beginPath();
      c.moveTo(barX0, barY);
      c.lineTo(barX0 + (barX1 - barX0) * prog, barY);
      c.strokeStyle = U.rgba(accent, 0.9);
      c.lineWidth = 3;
      c.lineCap = 'round';
      c.stroke();
      c.restore();

      for (const s of STAGES) {
        const x = barX0 + (barX1 - barX0) * s.t;
        c.save();
        c.fillStyle = prog >= s.t - 0.02 ? U.rgba(accent, 1) : 'rgba(140,170,220,.45)';
        c.beginPath(); c.arc(x, barY, 2.6, 0, U.TAU); c.fill();
        c.restore();
        U.text(c, s.name.split(' · ')[0], x, barY - 10, {
          size: 8.4, align: 'center', color: prog >= s.t - 0.02 ? 'rgba(200,230,255,.9)' : 'rgba(130,155,190,.6)'
        });
      }

      // 当前进度点
      const cxNow = barX0 + (barX1 - barX0) * prog;
      c.save();
      c.fillStyle = accent;
      c.shadowColor = accent;
      c.shadowBlur = 12;
      c.beginPath(); c.arc(cxNow, barY, 4.5, 0, U.TAU); c.fill();
      c.restore();

      // 岩性标签
      U.text(c, '石灰岩（可溶性岩石）', w - 18, barY - 26, {
        size: 9, align: 'right', color: 'rgba(230,222,200,.55)'
      });
      U.text(c, '拖动时间轴 · 观察地表与地下同步演化', w - 18, h - 4, {
        size: 8.6, align: 'right', color: 'rgba(140,168,210,.5)'
      });
    };

    /* ---- 交互 ---- */
    const stage = U.stage(box, draw, {
      pointer: true,
      onPointer: (type, x, y) => {
        if (type === 'down' || type === 'drag') {
          prog = U.clamp((x - 18) / (stage.width - 36), 0, 1);
          sProg.set(prog);
          playing = false;
          playBtn.classList.remove('active');
          playBtn.textContent = '▶ 播放';
        }
      }
    });

    /* ---- 控制区 ---- */
    const ctrls = U.el('div', 'controls');
    const sProg = U.slider({
      label: '演化进度', min: 0, max: 1, step: 0.002, value: prog,
      format: (v) => Math.round(v * 100) + '% ｜ ' + stageName(v).name.split(' · ')[0],
      accent,
      onInput: (v) => {
        prog = v; playing = false;
        playBtn.classList.remove('active');
        playBtn.textContent = '▶ 播放';
      }
    });
    const sRain = U.slider({
      label: '降水强度', min: 0.1, max: 1, step: 0.01, value: rain,
      format: (v) => {
        const t = v < 0.28 ? '小雨' : v < 0.55 ? '中雨' : v < 0.8 ? '大雨' : '暴雨';
        return t + ' ' + Math.round(v * 100) + '%';
      }, accent,
      onInput: (v) => { rain = v; }
    });

    const row = U.el('div', 'ctrl');
    row.append(U.el('div', 'ctrl-label', '<span>播放演化</span>'));
    const brow = U.el('div', 'btn-row');
    playBtn = U.el('button', 'filter-btn', '▶ 播放');
    playBtn.type = 'button';
    playBtn.addEventListener('click', () => {
      if (prog >= 1) prog = 0;
      playing = !playing;
      playBtn.textContent = playing ? '⏸ 暂停' : '▶ 播放';
      playBtn.classList.toggle('active', playing);
    });
    const resetBtn = U.el('button', 'filter-btn', '↺ 重置');
    resetBtn.type = 'button';
    resetBtn.addEventListener('click', () => {
      prog = 0; playing = false;
      sProg.set(0);
      playBtn.textContent = '▶ 播放';
      playBtn.classList.remove('active');
    });
    brow.append(playBtn, resetBtn);
    row.append(brow);

    const tgCave = U.toggle({ label: '显示地下溶洞', value: true, accent, onChange: (v) => { showCave = v; } });
    const tgRain = U.toggle({ label: '显示降水与下渗', value: true, accent, onChange: (v) => { showRain = v; } });
    const tgLab = U.toggle({ label: '显示地貌标注', value: true, accent, onChange: (v) => { showLabels = v; } });

    ctrls.append(sProg.el, row, sRain.el, tgCave.el, tgRain.el, tgLab.el);
    shell.append(ctrls);

    const ro = U.readouts([
      { key: 'stage', label: '当前阶段' },
      { key: 'prog', label: '演化进度' },
      { key: 'cave', label: '地下溶洞' },
      { key: 'todo', label: '主要作用' }
    ]);
    shell.append(ro.el);
    const update = () => {
      const s = stageName(prog);
      ro.set('stage', s.name.split(' · ')[1] || s.name);
      ro.set('prog', Math.round(prog * 100), '%');
      ro.set('cave', showCave && prog > 0.3 ? '发育中' : '未发育');
      ro.set('todo', prog < 0.3 ? '溶蚀（地表）' : prog < 0.6 ? '溶蚀 + 塌陷' : '剥蚀 + 残余');
    };
    update();
    const iv = setInterval(update, 320);

    shell.append(U.legend([
      { label: '石灰岩层', color: '#cfc3a8' },
      { label: '溶蚀漏斗', color: '#5c5340' },
      { label: '地下暗河', color: '#5ac8f0' },
      { label: '钟乳石 / 石笋', color: '#b8c4ce' }
    ]));

    shell.append(U.el('div', 'model-note',
      '喀斯特地貌形成的两个必要条件：① 岩石具有可溶性（石灰岩、白云岩等）② 流水具有溶蚀力且不断流动。' +
      '我国以广西、贵州、云南最为典型。注意区分地表形态（溶沟、石芽、漏斗、落水洞、峰丛、峰林、残丘）' +
      '与地下形态（溶洞、暗河、钟乳石、石笋、石柱）。'));

    if (hintEl) hintEl.textContent = '拖动时间轴 · 地质剖面';
    return { destroy() { clearInterval(iv); stage.destroy(); } };
  };
})(window.GEO);















/* =========================================================
   模型 05 · 热力环流
   三种场景：基本原理 / 海陆风 / 城市热岛
   ========================================================= */
(function (G) {
  'use strict';
  const U = G.util;

  const SCENES = [
    {
      id: 'basic', name: '基本原理',
      left: { t: '冷', color: '#38bdf8', name: '冷' },
      right: { t: '热', color: '#fb923c', name: '热' },
      ground: '均质地面',
      note: '受热处空气上升，冷却处空气下沉；同一水平面产生气压差，空气由高压流向低压。'
    },
    {
      id: 'sea', name: '海陆风',
      left: { t: '海', color: '#38bdf8', name: '海洋' },
      right: { t: '陆', color: '#f0a020', name: '陆地' },
      ground: '海陆热力差异',
      note: '白天陆地升温快，近地面风由海洋吹向陆地（海风）；夜晚陆地降温快，风由陆地吹向海洋（陆风）。'
    },
    {
      id: 'city', name: '城市热岛',
      left: { t: '郊', color: '#4ade80', name: '郊区' },
      right: { t: '城', color: '#fb7185', name: '城市' },
      ground: '城市热岛环流',
      note: '城市人工热源多、下垫面吸热快，气温高于郊区，形成热岛环流。因此有污染的工厂应布局在城市热岛环流之外。'
    }
  ];

  G.models_impl = G.models_impl || {};

  G.models_impl['thermal-circulation'] = function (root, ctxInfo) {
    const accent = ctxInfo.accent;
    const { box, shell } = U.stageShell(root, {
      accent,
      hint: '拖动左右温度滑块改变冷热差 · 观察环流方向',
      hintRight: '垂直剖面示意'
    });

    let scene = 0;
    let tLeft = 18, tRight = 30;      // 两侧地表温度
    let showParticles = true;
    let showPressure = true;
    let speed = 1;
    let particles = [];
    let lastT = 0;

    const SC = () => SCENES[scene];

    /* 冷热判定：以实际温度为准，不绑定场景的左右位置 */
    const dT = () => tRight - tLeft;
    const isCalm = () => Math.abs(dT()) < 0.5;
    const rightHot = () => dT() > 0.5;
    const leftHot = () => dT() < -0.5;
    const HOT_COL = '#fb923c', COLD_COL = '#38bdf8', CALM_COL = '#8fa3bf';
    const sideColor = (left) => isCalm() ? CALM_COL : ((left ? leftHot() : rightHot()) ? HOT_COL : COLD_COL);
    const sideName = (left) => {
      const sc = SC();
      if (sc.id === 'basic') return isCalm() ? '同温' : ((left ? leftHot() : rightHot()) ? '热' : '冷');
      return left ? sc.left.name : sc.right.name;
    };

    /* ---- 环流路径（贝塞尔闭合环路） ---- */
    // 返回路径上的点：参数 s∈[0,1) 沿环路
    const pathAt = (s, geo, rev) => {
      const { xL, xR, yTop, yBot, rx } = geo;
      s = ((s % 1) + 1) % 1;
      if (rev) s = 1 - s;            // 左侧更热时沿同一闭合路径反向走
      // 分成 4 段：右侧上升、顶部向左、左侧下沉、底部向右
      const seg = s * 4;
      const k = Math.floor(seg);
      const u = seg - k;
      const ease = U.smooth(u);
      if (k === 0) {
        // 右上升
        return { x: xR + rx * Math.sin(u * Math.PI) * (1 - u * 0.4), y: U.lerp(yBot, yTop, ease) };
      } else if (k === 1) {
        // 顶部向左
        return { x: U.lerp(xR, xL, ease), y: yTop - Math.sin(u * Math.PI) * 10 };
      } else if (k === 2) {
        // 左下沉
        return { x: xL - rx * Math.sin(u * Math.PI) * (1 - u * 0.4), y: U.lerp(yTop, yBot, ease) };
      } else {
        // 底部向右
        return { x: U.lerp(xL, xR, ease), y: yBot + Math.sin(u * Math.PI) * 8 };
      }
    };

    const draw = (c, w, h, t) => {
      const dt = lastT ? Math.min(0.05, t - lastT) : 0.016;
      lastT = t;
      c.clearRect(0, 0, w, h);

      const bg = c.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#0a1020');
      bg.addColorStop(1, '#060a14');
      c.fillStyle = bg;
      c.fillRect(0, 0, w, h);

      const narrow = w < 620;
      const padX = narrow ? 46 : 88;
      const groundY = h * 0.74;
      const xL = padX, xR = w - padX;
      const yTop = h * 0.16, yBot = groundY - 26;
      const geo = { xL, xR, yTop, yBot, rx: (xR - xL) * 0.10 };

      /* ---- 地面 ---- */
      const gg = c.createLinearGradient(0, groundY, 0, h);
      gg.addColorStop(0, 'rgba(44,58,44,.7)');
      gg.addColorStop(1, 'rgba(12,20,16,.9)');
      c.fillStyle = gg;
      c.fillRect(0, groundY, w, h - groundY);
      U.line(c, 0, groundY, w, groundY, 'rgba(150,190,160,.28)', 1.2);

      // 冷热色块
      const lg = c.createLinearGradient(0, groundY, xL, groundY);
      lg.addColorStop(0, U.rgba(SC().left.color, 0.35));
      lg.addColorStop(1, U.rgba(SC().left.color, 0.06));
      c.fillStyle = lg;
      c.fillRect(0, groundY, xL, h - groundY);

      const rg = c.createLinearGradient(xR, groundY, w, groundY);
      rg.addColorStop(0, U.rgba(SC().right.color, 0.35));
      rg.addColorStop(1, U.rgba(SC().right.color, 0.06));
      c.fillStyle = rg;
      c.fillRect(xR, groundY, w - xR, h - groundY);

      // 热源指示
      drawHeat(c, xR, groundY, SC().right.color, tRight, t);
      drawHeat(c, xL, groundY, SC().left.color, tLeft, t, true);

      // 地面标签：以气压为主，冷热／场景名 ＋ 温度 作小字
      const cal = isCalm();
      const risingN = rightHot();
      const rev = leftHot();
      const lLabel = cal ? '' : (risingN ? '高压' : '低压');
      const rLabel = cal ? '' : (risingN ? '低压' : '高压');
      const cHigh = '#f87171', cLow = '#60a5fa';
      const lx = xL * 0.5, rx = w - (w - xR) * 0.5;

      if (cal) {
        U.text(c, '同温 · 无环流', lx, groundY + 19, {
          size: narrow ? 11 : 12.5, align: 'center', weight: 800, color: '#9fb2cc'
        });
        U.text(c, `${sideName(true)} · ${tLeft.toFixed(0)} ℃`, lx, groundY + 33, {
          size: narrow ? 8.5 : 9.5, align: 'center', color: 'rgba(180,200,225,.9)'
        });
        U.text(c, '同温 · 无环流', rx, groundY + 19, {
          size: narrow ? 11 : 12.5, align: 'center', weight: 800, color: '#9fb2cc'
        });
        U.text(c, `${sideName(false)} · ${tRight.toFixed(0)} ℃`, rx, groundY + 33, {
          size: narrow ? 8.5 : 9.5, align: 'center', color: 'rgba(180,200,225,.9)'
        });
        U.text(c, '两侧地表温度相同，没有气压差，空气不产生定向环流', w * 0.5, yTop + (yBot - yTop) * 0.5, {
          size: narrow ? 10 : 12, align: 'center', weight: 600, color: 'rgba(170,190,215,.75)'
        });
      } else {
        U.text(c, lLabel, lx, groundY + 19, {
          size: narrow ? 11.5 : 13, align: 'center', weight: 800,
          color: lLabel === '高压' ? cHigh : cLow
        });
        U.text(c, `${sideName(true)} · ${tLeft.toFixed(0)} ℃`, lx, groundY + 33, {
          size: narrow ? 8.5 : 9.5, align: 'center', color: U.rgba(sideColor(true), 0.95)
        });
        U.text(c, rLabel, rx, groundY + 19, {
          size: narrow ? 11.5 : 13, align: 'center', weight: 800,
          color: rLabel === '高压' ? cHigh : cLow
        });
        U.text(c, `${sideName(false)} · ${tRight.toFixed(0)} ℃`, rx, groundY + 33, {
          size: narrow ? 8.5 : 9.5, align: 'center', color: U.rgba(sideColor(false), 0.95)
        });
      }

      /* ---- 环流 ---- */
      const strength = cal ? 0 : U.clamp(Math.abs(tRight - tLeft) / 16, 0.08, 1.4);
      const n = Math.round(14 + strength * 12);
      if (particles.length !== n) {
        particles = Array.from({ length: n }, (_, i) => ({ s: i / n, sp: 0.045 + Math.random() * 0.02 }));
      }

      if (!cal) {
      // 主环流线
      c.save();
      c.strokeStyle = U.rgba(accent, 0.30);
      c.lineWidth = 2.2;
      c.beginPath();
      for (let i = 0; i <= 120; i++) {
        const p = pathAt(i / 120, geo, rev);
        if (i === 0) c.moveTo(p.x, p.y); else c.lineTo(p.x, p.y);
      }
      c.closePath();
      c.stroke();
      c.restore();

      // 粒子
      if (showParticles) {
        for (const pt of particles) {
          pt.s += pt.sp * 60 * 0.016 * speed * (0.4 + strength);
          if (pt.s > 1) pt.s -= 1;
          const p = pathAt(pt.s, geo, rev);
          const p2 = pathAt(pt.s + 0.004, geo, rev);
          const ang = Math.atan2(p2.y - p.y, p2.x - p.x);
          const hot = p.y < (yTop + yBot) / 2 ? risingN : !risingN;
          const col = hot ? HOT_COL : COLD_COL;
          c.save();
          c.translate(p.x, p.y);
          c.rotate(ang);
          c.fillStyle = U.rgba(col, 0.85);
          c.shadowColor = col;
          c.shadowBlur = 8;
          c.beginPath();
          c.moveTo(4, 0);
          c.lineTo(-3, 2.6);
          c.lineTo(-3, -2.6);
          c.closePath();
          c.fill();
          c.restore();
        }
      }

      /* ---- 垂直运动标注 ---- */
      const upX = xR, downX = xL;
      const rising = risingN;
      drawVertical(c, rising ? upX : downX, groundY - 20, yTop + 30, true, U.rgba(sideColor(!rising), 0.9), narrow);
      drawVertical(c, rising ? downX : upX, yTop + 30, groundY - 20, false, U.rgba(sideColor(rising), 0.9), narrow);

      /* ---- 气压标注 ---- */
      if (showPressure) {
        // 高空气压与近地面相反：上升处高空为高压
        pressureLabel(c, rising ? xL : xR, yTop + 10, '低压', '#60a5fa', narrow);
        pressureLabel(c, rising ? xR : xL, yTop + 10, '高压', '#f87171', narrow);

        // 高空风：由高空高压吹向高空低压（与近地面相反）
        if (yBot > yTop + 90) {
          const yA = yTop + 46;
          const fromRight = rising;   // 右侧上升 → 高空右侧高压 → 风从右往左
          U.arrow(c, fromRight ? xR - 70 : xL + 70, yA, fromRight ? xL + 70 : xR - 70, yA,
            'rgba(200,225,255,.45)', 1.4, 6);
          U.text(c, '高空风：高压 → 低压', w * 0.5, yA + 17, {
            size: 9.5, align: 'center', color: 'rgba(190,215,250,.8)'
          });
        }
      }
      }

      /* ---- 顶部标题 ---- */
      U.text(c, SC().name, 16, 22, { size: 12, weight: 700, color: '#dbe9ff' });
      U.text(c, SC().ground + ' · ' + (cal ? '无环流' : '环流强度 ' + (strength * 100).toFixed(0) + '%'), 16, 40, {
        size: 9.8, color: 'rgba(140,168,210,.75)'
      });

      // 近地面风
      const windDir = risingN ? -1 : 1;
      if (!cal && yBot > yTop + 40) {
        // 近地面风由高压吹向低压（冷处 → 热处）
        const fromLeft = risingN;   // true = 左（高压）→ 右（低压）
        U.arrow(c, fromLeft ? xL + 60 : xR - 60, yBot + 8, fromLeft ? xR - 60 : xL + 60, yBot + 8,
          'rgba(200,225,255,.62)', 1.6, 7);
        const windTxt = SC().id === 'sea'
          ? (risingN ? '近地面风（海风）：海洋 → 陆地' : '近地面风（陆风）：陆地 → 海洋')
          : SC().id === 'city'
            ? (risingN ? '近地面风：郊区 → 城市' : '近地面风：城市 → 郊区')
            : '近地面风：高压 → 低压';
        U.text(c, windTxt, w * 0.5, yBot + 24, {
          size: 9.5, align: 'center', color: 'rgba(190,215,250,.85)', weight: 600
        });
      }
    };

    const drawHeat = (c, x, gy, color, temp, t, flip = false) => {
      const intensity = U.clamp((temp - 10) / 25, 0.15, 1);
      for (let i = 0; i < 3; i++) {
        const ph = (t * 0.8 + i * 0.33) % 1;
        const r = 8 + ph * 26;
        c.save();
        c.strokeStyle = U.rgba(color, (1 - ph) * 0.4 * intensity);
        c.lineWidth = 1.6;
        c.beginPath();
        c.arc(x, gy - 4, r, Math.PI * 1.08, Math.PI * 1.92);
        c.stroke();
        c.restore();
      }
    };

    const drawVertical = (c, x, y1, y2, up, color, narrow) => {
      const midY = (y1 + y2) / 2;
      c.save();
      c.strokeStyle = color;
      c.lineWidth = 2;
      c.setLineDash([]);
      U.arrow(c, x, y1, x, y2, color, 2, 8);
      c.restore();
      U.text(c, up ? '上升' : '下沉', x + (narrow ? 8 : 12), midY, {
        size: narrow ? 9.5 : 10.5, color, weight: 600
      });
    };

    const pressureLabel = (c, x, y, txt, color, narrow) => {
      const wdt = narrow ? 34 : 42, hgt = narrow ? 18 : 20;
      c.save();
      U.roundRect(c, x - wdt / 2, y - hgt / 2, wdt, hgt, 5);
      c.fillStyle = U.rgba(color, 0.18);
      c.fill();
      c.strokeStyle = U.rgba(color, 0.6);
      c.lineWidth = 1;
      c.stroke();
      c.restore();
      U.text(c, txt, x, y, {
        size: narrow ? 9.5 : 10.5, align: 'center', color: U.rgba(color, 1), weight: 700
      });
    };

    /* ---- 交互 ---- */
    const stage = U.stage(box, draw, {
      pointer: true,
      onPointer: (type, x, y, e, dx, dy) => {
        // 拖动左右半区调整温度
        if (type === 'drag') {
          const k = U.clamp(1 - y / stage.height, 0, 1);
          if (x < stage.width * 0.5) {
            tLeft = U.clamp(tLeft - dy * 0.25, 0, 40);
            sL.set(tLeft);
          } else {
            tRight = U.clamp(tRight - dy * 0.25, 0, 40);
            sR.set(tRight);
          }
        }
      }
    });

    /* ---- 控制区 ---- */
    const ctrls = U.el('div', 'controls');
    const seg = U.segmented({
      label: '场景', accent,
      options: SCENES.map((s) => ({ label: s.name })),
      value: 0,
      onChange: (i) => {
        scene = i;
        if (i === 1) { tLeft = 22; tRight = 30; }
        if (i === 2) { tLeft = 24; tRight = 33; }
        if (i === 0) { tLeft = 18; tRight = 30; }
        sL.set(tLeft); sR.set(tRight);
      }
    });
    const sL = U.slider({
      label: '左侧地表温度', min: 0, max: 40, step: 1, value: tLeft,
      format: (v) => v + ' ℃', accent,
      onInput: (v) => { tLeft = v; }
    });
    const sR = U.slider({
      label: '右侧地表温度', min: 0, max: 40, step: 1, value: tRight,
      format: (v) => v + ' ℃', accent,
      onInput: (v) => { tRight = v; }
    });
    const tgP = U.toggle({
      label: '显示气压高低', value: true, accent,
      onChange: (v) => { showPressure = v; }
    });
    const tgPar = U.toggle({
      label: '显示空气流动粒子', value: true, accent,
      onChange: (v) => { showParticles = v; }
    });
    ctrls.append(seg.el, sL.el, sR.el, tgP.el, tgPar.el);
    shell.append(ctrls);

    const ro = U.readouts([
      { key: 'diff', label: '温差' },
      { key: 'dir', label: '近地面风向' },
      { key: 'up', label: '上升区' },
      { key: 'down', label: '下沉区' }
    ]);
    shell.append(ro.el);

    const update = () => {
      const diff = Math.abs(tRight - tLeft);
      const calm = diff < 0.5;
      ro.set('diff', diff.toFixed(1), '℃');
      ro.set('dir', calm ? '无环流' : rightHot() ? '左 → 右' : '右 → 左');
      ro.set('up', calm ? '—' : rightHot() ? sideName(false) : sideName(true));
      ro.set('down', calm ? '—' : rightHot() ? sideName(true) : sideName(false));
      // 场景说明
      noteEl.textContent = SC().note;
    };
    const noteEl = U.el('div', 'model-note');
    update();
    const iv = setInterval(update, 320);

    shell.append(U.legend([
      { label: '上升气流（近地面低压）', color: '#fb923c' },
      { label: '下沉气流（近地面高压）', color: '#38bdf8' },
      { label: '水平气压梯度力', color: '#cfe0ff' }
    ]));
    shell.append(noteEl);

    return { destroy() { clearInterval(iv); stage.destroy(); } };
  };
})(window.GEO);



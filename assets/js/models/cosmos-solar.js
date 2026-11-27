/* =========================================================
   模型 01 · 太阳系与天体系统
   ========================================================= */
(function (G) {
  'use strict';
  const U = G.util;

  // 行星数据（半径 km，轨道半长轴 AU，公转周期 年，自转周期 天）
  const PLANETS = [
    { name: '水星', en: 'Mercury', a: 0.387, P: 0.241, r: 2440, color: '#b9b2a8', ring: false, moons: 0, temp: '167 ℃', note: '离太阳最近，昼夜温差最大' },
    { name: '金星', en: 'Venus', a: 0.723, P: 0.615, r: 6052, color: '#e8c98a', ring: false, moons: 0, temp: '464 ℃', note: '浓厚 CO₂ 大气产生强温室效应' },
    { name: '地球', en: 'Earth', a: 1.0, P: 1.0, r: 6371, color: '#4aa3e0', ring: false, moons: 1, temp: '15 ℃', note: '目前已知唯一存在生命的行星' },
    { name: '火星', en: 'Mars', a: 1.524, P: 1.881, r: 3390, color: '#d9704a', ring: false, moons: 2, temp: '-63 ℃', note: '有稀薄大气与极冠，表面多氧化铁' },
    { name: '木星', en: 'Jupiter', a: 5.203, P: 11.86, r: 69911, color: '#d9a066', ring: false, moons: 95, temp: '-110 ℃', note: '质量最大的行星，大红斑是巨型风暴' },
    { name: '土星', en: 'Saturn', a: 9.537, P: 29.46, r: 58232, color: '#e3cf9a', ring: true, moons: 146, temp: '-140 ℃', note: '光环由冰粒与岩石碎块组成' },
    { name: '天王星', en: 'Uranus', a: 19.19, P: 84.01, r: 25362, color: '#8fd8dc', ring: false, moons: 28, temp: '-195 ℃', note: '自转轴几乎躺倒，四季极端' },
    { name: '海王星', en: 'Neptune', a: 30.07, P: 164.8, r: 24622, color: '#5878d8', ring: false, moons: 16, temp: '-200 ℃', note: '风速可达 2000 km/h，太阳系最强风' }
  ];

  G.models_impl = G.models_impl || {};

  G.models_impl['solar-system'] = function (root, ctxInfo) {
    const accent = ctxInfo.accent;
    const { box, shell } = U.stageShell(root, {
      accent,
      hint: '拖动旋转视角 · 滚轮/双指缩放',
      hintRight: '天体大小与距离未按真实比例'
    });

    let rot = -0.42;        // 视角旋转
    let tilt = 0.62;        // 视角俯仰（弧度，0=俯视）
    let zoom = 1;
    let speed = 1;          // 时间倍速
    let showOrbit = true;
    let showLabel = true;
    let follow = -1;        // 跟随行星序号
    let elapsed = 0;        // 模拟时间（年）
    let selected = 2;

    /* ---- 布局：阳光在中心 ---- */
    const AU_LOG_BASE = 46; // 对数映射系数

    const orbitRadius = (a, R) => {
      // 对数映射，让内行星可见、外行星不被挤出
      const t = Math.log10(1 + a * 2.6) / Math.log10(1 + 30.07 * 2.6);
      return R * (0.16 + 0.84 * t);
    };

    const project = (x, y, z, w, h, cam) => {
      // 相机绕 z 轴旋转 rot，再绕 x 轴倾斜 tilt
      const cx = x * Math.cos(rot) - y * Math.sin(rot);
      const cy = x * Math.sin(rot) + y * Math.cos(rot);
      const sy = cy * Math.cos(tilt) - z * Math.sin(tilt);
      const depth = cy * Math.sin(tilt) + z * Math.cos(tilt);
      const fov = Math.min(w, h) * 0.95 * zoom;
      const persp = fov / (fov + depth * 0.9);
      return {
        x: w / 2 + cx * persp,
        y: h / 2 + sy * persp,
        depth,
        scale: persp
      };
    };

    /* ---- 绘制 ---- */
    const draw = (c, w, h, t) => {
      const dt = 1 / 60;
      elapsed += dt * speed * 0.12;

      c.clearRect(0, 0, w, h);
      // 深空背景
      const bg = c.createRadialGradient(w * 0.5, h * 0.5, 0, w * 0.5, h * 0.5, Math.max(w, h) * 0.8);
      bg.addColorStop(0, 'rgba(16,24,48,.95)');
      bg.addColorStop(0.55, 'rgba(9,14,29,.98)');
      bg.addColorStop(1, '#05080f');
      c.fillStyle = bg;
      c.fillRect(0, 0, w, h);

      // 背景星点（固定分布）
      if (!draw._stars) {
        const rnd = U.seedRandom(9);
        draw._stars = Array.from({ length: 160 }, () => ({ x: rnd(), y: rnd(), r: 0.3 + rnd() * 0.9, a: 0.15 + rnd() * 0.5 }));
      }
      for (const s of draw._stars) {
        c.globalAlpha = s.a;
        c.fillStyle = '#dce9ff';
        c.beginPath(); c.arc(s.x * w, s.y * h, s.r, 0, U.TAU); c.fill();
      }
      c.globalAlpha = 1;

      const R = Math.min(w, h) * 0.345;
      const camBase = { w, h };

      // 计算所有行星位置
      const pos = PLANETS.map((p, i) => {
        const ang = (elapsed / p.P) * U.TAU + i * 1.7;
        const r = orbitRadius(p.a, R);
        return { p, i, ang, r, x: Math.cos(ang) * r, y: Math.sin(ang) * r, z: 0 };
      });

      // 轨道
      if (showOrbit) {
        for (const o of pos) {
          const steps = 90;
          c.beginPath();
          for (let k = 0; k <= steps; k++) {
            const a = (k / steps) * U.TAU;
            const q = project(Math.cos(a) * o.r, Math.sin(a) * o.r, 0, w, h, camBase);
            if (k === 0) c.moveTo(q.x, q.y); else c.lineTo(q.x, q.y);
          }
          const isSel = o.i === selected;
          c.strokeStyle = isSel ? U.rgba(o.p.color, 0.6) : 'rgba(140,175,235,.16)';
          c.lineWidth = isSel ? 1.6 : 1;
          c.stroke();
        }
      }

      // 按深度排序（远的先画）
      const sorted = pos.slice().sort((a, b) => project(a.x, a.y, 0, w, h, camBase).depth - project(b.x, b.y, 0, w, h, camBase).depth);

      // 太阳
      const sun = project(0, 0, 0, w, h, camBase);
      const sunR = Math.max(9, Math.min(w, h) * 0.030) * sun.scale;
      const glow = c.createRadialGradient(sun.x, sun.y, 0, sun.x, sun.y, sunR * 6.5);
      glow.addColorStop(0, 'rgba(255,226,150,.95)');
      glow.addColorStop(0.18, 'rgba(255,180,60,.55)');
      glow.addColorStop(0.45, 'rgba(255,140,30,.16)');
      glow.addColorStop(1, 'rgba(255,120,20,0)');
      c.fillStyle = glow;
      c.beginPath(); c.arc(sun.x, sun.y, sunR * 6.5, 0, U.TAU); c.fill();

      const core = c.createRadialGradient(sun.x - sunR * 0.3, sun.y - sunR * 0.3, sunR * 0.1, sun.x, sun.y, sunR);
      core.addColorStop(0, '#fffbe8');
      core.addColorStop(0.5, '#ffd766');
      core.addColorStop(1, '#ff9f2e');
      c.fillStyle = core;
      c.beginPath(); c.arc(sun.x, sun.y, sunR, 0, U.TAU); c.fill();

      if (showLabel) {
        U.text(c, '太阳', sun.x, sun.y + sunR + 13, { size: 11.5, color: 'rgba(255,214,120,.9)', align: 'center', weight: 600, shadow: 6 });
      }

      // 行星
      const minR = 2.2;
      for (const o of sorted) {
        const pr = project(o.x, o.y, 0, w, h, camBase);
        const trueR = Math.pow(o.p.r / 6371, 0.38) * Math.min(w, h) * 0.0125;
        const rr = Math.max(minR, trueR * pr.scale);

        // 光晕
        c.save();
        c.shadowColor = U.rgba(o.p.color, 0.85);
        c.shadowBlur = rr * 3.2;
        const g = c.createRadialGradient(pr.x - rr * 0.35, pr.y - rr * 0.35, rr * 0.1, pr.x, pr.y, rr);
        g.addColorStop(0, U.mix(o.p.color, '#ffffff', 0.55));
        g.addColorStop(0.55, o.p.color);
        g.addColorStop(1, U.mix(o.p.color, '#000000', 0.55));
        c.fillStyle = g;
        c.beginPath(); c.arc(pr.x, pr.y, rr, 0, U.TAU); c.fill();
        c.restore();

        // 土星环
        if (o.p.ring && rr > 3) {
          c.save();
          c.translate(pr.x, pr.y);
          c.rotate(-0.36 + rot * 0.25);
          c.strokeStyle = U.rgba('#e8d9b0', 0.75);
          c.lineWidth = Math.max(1, rr * 0.28);
          c.beginPath(); c.ellipse(0, 0, rr * 1.95, rr * 0.52, 0, 0, U.TAU); c.stroke();
          c.strokeStyle = U.rgba('#f5e9c8', 0.4);
          c.lineWidth = Math.max(1, rr * 0.14);
          c.beginPath(); c.ellipse(0, 0, rr * 2.35, rr * 0.64, 0, 0, U.TAU); c.stroke();
          c.restore();
        }

        // 选中环
        if (o.i === selected) {
          c.strokeStyle = U.rgba(o.p.color, 0.9);
          c.lineWidth = 1.4;
          c.setLineDash([3, 4]);
          c.beginPath(); c.arc(pr.x, pr.y, rr + 6, 0, U.TAU); c.stroke();
          c.setLineDash([]);
        }

        if (showLabel) {
          const fs = w < 560 ? 10 : 11.5;
          const lx = pr.x, ly = pr.y + rr + 12;
          c.save();
          c.globalAlpha = 0.95;
          U.text(c, o.p.name, lx, ly, {
            size: fs, align: 'center', weight: o.i === selected ? 700 : 500,
            color: o.i === selected ? '#ffffff' : 'rgba(200,218,248,.78)', shadow: 6
          });
          c.restore();
        }
      }

      // 左下角信息
      const p = PLANETS[selected];
      const padX = 16, padY = 16;
      const bw = Math.min(228, w * 0.56);
      c.save();
      U.roundRect(c, padX, h - padY - 96, bw, 96, 12);
      c.fillStyle = 'rgba(10,17,34,.82)';
      c.fill();
      c.strokeStyle = U.rgba(p.color, 0.45);
      c.lineWidth = 1;
      c.stroke();
      c.restore();
      U.text(c, p.name + '  ' + p.en, padX + 14, h - padY - 96 + 22, { size: 13.5, weight: 700, color: '#fff' });
      U.text(c, `轨道半径 ${p.a} AU ｜ 公转 ${p.P < 1 ? (p.P * 365).toFixed(0) + ' 天' : p.P.toFixed(1) + ' 年'}`, padX + 14, h - padY - 96 + 44, { size: 11, color: 'rgba(190,208,238,.78)' });
      U.text(c, `赤道半径 ${p.r.toLocaleString()} km ｜ 平均温度 ${p.temp}`, padX + 14, h - padY - 96 + 63, { size: 11, color: 'rgba(190,208,238,.78)' });
      U.text(c, p.note, padX + 14, h - padY - 96 + 82, { size: 10.5, color: U.rgba(p.color, 0.95), weight: 500 });

      // 右上：年数
      U.text(c, `模拟时间 ${elapsed.toFixed(2)} 年`, w - 18, 26, { size: 12, align: 'right', color: 'rgba(160,190,230,.75)', family: 'ui-monospace, monospace' });
    };

    /* ---- 交互 ---- */
    let dragging = false;
    const stage = U.stage(box, draw, {
      pointer: true,
      onPointer: (type, x, y, e, dx, dy) => {
        if (type === 'down') {
          const hit = hitTest(x, y);
          if (hit != null) { selected = hit; }
          else dragging = true;
        } else if (type === 'drag' && dragging) {
          rot -= dx * 0.008;
          tilt = U.clamp(tilt - dy * 0.006, 0.08, 1.32);
        } else if (type === 'up') {
          dragging = false;
        } else if (type === 'move') {
          const hit = hitTest(x, y);
          box.style.cursor = hit != null ? 'pointer' : (dragging ? 'grabbing' : 'grab');
        }
      }
    });

    const hitTest = (mx, my) => {
      const w = stage.width, h = stage.height;
      const R = Math.min(w, h) * 0.345;
      const camBase = { w, h };
      for (let i = 0; i < PLANETS.length; i++) {
        const p = PLANETS[i];
        const ang = (elapsed / p.P) * U.TAU + i * 1.7;
        const r = orbitRadius(p.a, R);
        const q = project(Math.cos(ang) * r, Math.sin(ang) * r, 0, w, h, camBase);
        const rr = Math.max(2.2, Math.pow(p.r / 6371, 0.38) * Math.min(w, h) * 0.0125 * q.scale);
        if (Math.hypot(mx - q.x, my - q.y) < Math.max(14, rr + 9)) return i;
      }
      return null;
    };

    box.addEventListener('wheel', (e) => {
      e.preventDefault();
      zoom = U.clamp(zoom * (e.deltaY > 0 ? 0.92 : 1.08), 0.55, 2.4);
    }, { passive: false });

    /* ---- 控制区 ---- */
    const ctrls = U.el('div', 'controls');
    const sp = U.slider({
      label: '时间流速', min: 0, max: 4, step: 0.1, value: 1,
      format: (v) => v.toFixed(1) + ' ×', accent,
      onInput: (v) => { speed = v; }
    });
    const sel = U.segmented({
      label: '聚焦行星', accent,
      options: PLANETS.map((p) => ({ label: p.name })),
      value: selected,
      onChange: (i) => { selected = i; }
    });
    const tgOrbit = U.toggle({
      label: '显示轨道', value: true, accent,
      onChange: (v) => { showOrbit = v; }
    });
    const tgLabel = U.toggle({
      label: '显示名称', value: true, accent,
      onChange: (v) => { showLabel = v; }
    });

    ctrls.append(sp.el, sel.el, tgOrbit.el, tgLabel.el);
    shell.append(ctrls);

    const ro = U.readouts([
      { key: 'now', label: '模拟时间' },
      { key: 'p', label: '当前行星' },
      { key: 'au', label: '轨道半径' },
      { key: 'period', label: '公转周期' }
    ]);
    shell.append(ro.el);

    const refresh = () => {
      const p = PLANETS[selected];
      ro.set('now', elapsed.toFixed(2), '年');
      ro.set('p', p.name);
      ro.set('au', p.a, 'AU');
      ro.set('period', p.P < 1 ? (p.P * 365).toFixed(0) : p.P.toFixed(1), p.P < 1 ? '天' : '年');
      sel.select(selected);
    };
    refresh();
    const iv = setInterval(refresh, 400);

    shell.append(U.legend([
      { label: '行星轨道（对数压缩）', color: '#6c86b8' },
      { label: '当前选中', color: accent },
      { label: '行星大小按半径 0.38 次方缩放', color: '#d9a066' }
    ]));

    return {
      destroy() {
        clearInterval(iv);
        stage.destroy();
      }
    };
  };
})(window.GEO);

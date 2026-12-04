/* =========================================================
   模型 10 · 岩石圈物质循环
   ========================================================= */
(function (G) {
  'use strict';
  const U = G.util;

  const NODES = [
    {
      id: 'magma', name: '岩浆', en: 'Magma', x: 0.50, y: 0.90,
      color: '#ff7a45', icon: 'magma',
      desc: '地幔或地壳深处的高温熔融物质。岩浆沿裂隙上升，冷却凝固后形成岩浆岩。',
      examples: ['玄武岩浆', '花岗岩浆'],
      key: '来源：软流层'
    },
    {
      id: 'igneous', name: '岩浆岩', en: 'Igneous Rock', x: 0.50, y: 0.13,
      color: '#ff9f68', icon: 'rock',
      desc: '岩浆冷却凝固形成。喷出地表的叫喷出岩（如玄武岩），在地下缓慢冷却的叫侵入岩（如花岗岩）。',
      examples: ['花岗岩（侵入）', '玄武岩（喷出）'],
      key: '成因：冷却凝固'
    },
    {
      id: 'sedimentary', name: '沉积岩', en: 'Sedimentary Rock', x: 0.14, y: 0.60,
      color: '#e8c77a', icon: 'layers',
      desc: '地表岩石经风化、侵蚀、搬运、沉积、固结成岩作用形成，常含化石，具有层理构造。',
      examples: ['石灰岩', '砂岩', '页岩'],
      key: '成因：外力作用'
    },
    {
      id: 'metamorphic', name: '变质岩', en: 'Metamorphic Rock', x: 0.86, y: 0.60,
      color: '#a78bfa', icon: 'crystal',
      desc: '原有岩石在高温、高压或化学活动性流体作用下，矿物成分和结构发生改变而形成。',
      examples: ['大理岩', '板岩', '片麻岩'],
      key: '成因：变质作用'
    }
  ];

  // 转换关系（有向边）
  const EDGES = [
    { from: 'magma', to: 'igneous', label: '冷却凝固', sub: '外力？否 · 内力作用', dir: 1 },
    { from: 'igneous', to: 'sedimentary', label: '外力作用（风化→沉积→固结）', sub: '外力作用', dir: 1 },
    { from: 'sedimentary', to: 'metamorphic', label: '变质作用', sub: '高温高压', dir: 1 },
    { from: 'metamorphic', to: 'magma', label: '重熔再生', sub: '内力作用', dir: 1 },
    { from: 'igneous', to: 'metamorphic', label: '变质作用', sub: '', dir: -0.62, curve: true },
    { from: 'sedimentary', to: 'magma', label: '重熔再生', sub: '', dir: -0.55, curve: true },
    { from: 'metamorphic', to: 'sedimentary', label: '外力作用', sub: '', dir: -0.5, curve: true }
  ];

  G.models_impl = G.models_impl || {};

  G.models_impl['rock-cycle'] = function (root, ctxInfo) {
    const accent = ctxInfo.accent;
    const { box, shell } = U.stageShell(root, {
      accent,
      hint: '点击岩石类型查看详情 · 点击箭头追踪一条完整的循环路径',
      hintRight: '岩石圈物质循环'
    });

    let selected = 'sedimentary';
    let hover = null;
    let hoverEdge = -1;
    let trace = [];         // 追踪路径
    let traceT = 0;
    let nodeHits = [];
    let edgeHits = [];
    let particles = [];

    // 初始化边上的粒子
    EDGES.forEach((e, i) => {
      particles[i] = Array.from({ length: 4 }, (_, k) => ({ t: k / 4 }));
    });

    /* ---- 几何 ---- */
    const nodePos = (n, w, h) => {
      const padX = w > 700 ? 90 : 54;
      const padY = h * 0.14;
      return {
        x: padX + n.x * (w - padX * 2),
        y: padY + n.y * (h * 0.74)
      };
    };

    const edgeGeom = (e, w, h) => {
      const a = nodePos(NODES.find((n) => n.id === e.from), w, h);
      const b = nodePos(NODES.find((n) => n.id === e.to), w, h);
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      const dx = b.x - a.x, dy = b.y - a.y;
      const len = Math.hypot(dx, dy) || 1;
      // 垂直偏移形成曲线（curve 参数）
      const nx = -dy / len, ny = dx / len;
      const off = (e.dir || 1) * len * 0.16;
      const cx = mx + nx * off, cy = my + ny * off;
      return { a, b, cx, cy, len };
    };

    const quadPoint = (g, t) => {
      const mt = 1 - t;
      return {
        x: mt * mt * g.a.x + 2 * mt * t * g.cx + t * t * g.b.x,
        y: mt * mt * g.a.y + 2 * mt * t * g.cy + t * t * g.b.y
      };
    };

    const draw = (c, w, h, t) => {
      const dt = 1 / 60;
      c.clearRect(0, 0, w, h);
      const bg = c.createRadialGradient(w * 0.5, h * 0.45, 0, w * 0.5, h * 0.45, Math.max(w, h) * 0.7);
      bg.addColorStop(0, '#0c1426');
      bg.addColorStop(1, '#05080f');
      c.fillStyle = bg;
      c.fillRect(0, 0, w, h);

      /* ---- 岩层纹理背景（低对比，营造地质剖面感） ---- */
      c.save();
      const bandN = 9;
      for (let i = 0; i < bandN; i++) {
        const y0 = (i / bandN) * h;
        const y1 = ((i + 1) / bandN) * h;
        const tone = 0.030 + ((i * 37) % 7) * 0.007;
        c.fillStyle = `rgba(${140 + (i % 3) * 20},${120 + (i % 4) * 14},${96 + (i % 5) * 10},${tone})`;
        c.beginPath();
        c.moveTo(0, y0 + Math.sin(i * 1.7) * 6);
        for (let x = 0; x <= w; x += 24) {
          c.lineTo(x, y0 + Math.sin(i * 1.7 + x * 0.004) * 6 + Math.sin(x * 0.011 + i) * 3);
        }
        c.lineTo(w, y1);
        c.lineTo(0, y1);
        c.closePath();
        c.fill();
      }
      // 层理线
      c.strokeStyle = 'rgba(200,180,140,.05)';
      c.lineWidth = 1;
      for (let i = 1; i < bandN; i++) {
        const y0 = (i / bandN) * h;
        c.beginPath();
        for (let x = 0; x <= w; x += 24) {
          const y = y0 + Math.sin(i * 1.7 + x * 0.004) * 6 + Math.sin(x * 0.011 + i) * 3;
          if (x === 0) c.moveTo(x, y); else c.lineTo(x, y);
        }
        c.stroke();
      }
      // 暗角
      const vig = c.createRadialGradient(w * 0.5, h * 0.45, Math.min(w, h) * 0.15, w * 0.5, h * 0.45, Math.max(w, h) * 0.72);
      vig.addColorStop(0, 'rgba(0,0,0,0)');
      vig.addColorStop(1, 'rgba(2,4,8,.55)');
      c.fillStyle = vig;
      c.fillRect(0, 0, w, h);
      c.restore();

      nodeHits = []; edgeHits = [];

      /* ---- 背景：地球内部 / 地表 提示 ---- */
      const top = nodePos(NODES[1], w, h);
      const bot = nodePos(NODES[0], w, h);
      // 地表线
      const surfY = top.y + (bot.y - top.y) * 0.28;
      c.save();
      const sg = c.createLinearGradient(0, surfY, 0, h);
      sg.addColorStop(0, 'rgba(60,80,60,.18)');
      sg.addColorStop(1, 'rgba(80,50,30,.10)');
      c.fillStyle = sg;
      c.fillRect(0, surfY, w, h - surfY);
      U.line(c, 0, surfY, w, surfY, 'rgba(140,180,150,.18)', 1, [6, 6]);
      c.restore();
      U.text(c, '地表（外力作用为主）', 12, surfY - 8, { size: 9, color: 'rgba(150,180,160,.6)' });
      U.text(c, '地下深处（内力作用为主）', 12, h - 8, { size: 9, color: 'rgba(200,150,120,.6)' });

      /* ---- 边 ---- */
      EDGES.forEach((e, i) => {
        const g = edgeGeom(e, w, h);
        const isHov = hoverEdge === i;
        const inTrace = trace.includes(i);
        const fromNode = NODES.find((n) => n.id === e.from);
        const toNode = NODES.find((n) => n.id === e.to);
        const col = U.mix(fromNode.color, toNode.color, 0.5);

        c.save();
        c.strokeStyle = inTrace ? U.rgba(accent, 0.95) : isHov ? U.rgba(col, 0.8) : U.rgba(col, 0.42);
        c.lineWidth = inTrace ? 2.6 : isHov ? 2.2 : 1.5;
        if (inTrace) { c.shadowColor = accent; c.shadowBlur = 12; }
        c.beginPath();
        c.moveTo(g.a.x, g.a.y);
        c.quadraticCurveTo(g.cx, g.cy, g.b.x, g.b.y);
        c.stroke();
        c.restore();

        // 箭头（沿曲线 80% 处）
        const p85 = quadPoint(g, 0.82);
        const p88 = quadPoint(g, 0.88);
        U.arrow(c, quadPoint(g, 0.76).x, quadPoint(g, 0.76).y, p85.x, p85.y,
          inTrace ? accent : U.rgba(col, 0.75), 1.6, 7);

        // 粒子
        for (const pt of particles[i]) {
          pt.t = (pt.t + dt * 0.16) % 1;
          const p = quadPoint(g, pt.t);
          c.save();
          c.fillStyle = U.rgba(col, inTrace ? 0.95 : 0.6);
          c.beginPath(); c.arc(p.x, p.y, inTrace ? 2.4 : 1.8, 0, U.TAU); c.fill();
          c.restore();
        }

        // 标签
        const mid = quadPoint(g, 0.5);
        const vertical = Math.abs(mid.y - (g.a.y + g.b.y) / 2) > 8;
        if (e.label && e.label.length > 0 && !e.curve) {
          const tx = mid.x, ty = mid.y - (vertical ? 10 : -14);
          c.save();
          c.font = '9.5px "PingFang SC","Microsoft YaHei",system-ui,sans-serif';
          const tw = c.measureText(e.label).width;
          U.roundRect(c, tx - tw / 2 - 5, ty - 8, tw + 10, 16, 4);
          c.fillStyle = 'rgba(8,14,26,.82)';
          c.fill();
          c.restore();
          U.text(c, e.label, tx, ty, {
            size: 9.5, align: 'center', color: inTrace ? '#bff4ff' : 'rgba(200,218,242,.85)',
            weight: inTrace ? 700 : 500
          });
        }

        // 命中区域（采样曲线）
        const samples = [];
        for (let k = 0; k <= 12; k++) samples.push(quadPoint(g, k / 12));
        edgeHits.push({ pts: samples, i });
      });

      /* ---- 节点 ---- */
      NODES.forEach((n) => {
        const p = nodePos(n, w, h);
        const isSel = selected === n.id;
        const isHov = hover === n.id;
        const R = w > 700 ? 42 : 34;

        // 外发光
        if (isSel) {
          const gl = c.createRadialGradient(p.x, p.y, R * 0.5, p.x, p.y, R * 2.2);
          gl.addColorStop(0, U.rgba(n.color, 0.28));
          gl.addColorStop(1, U.rgba(n.color, 0));
          c.fillStyle = gl;
          c.beginPath(); c.arc(p.x, p.y, R * 2.2, 0, U.TAU); c.fill();
        }

        // 主体
        c.save();
        const g = c.createLinearGradient(p.x - R, p.y - R, p.x + R, p.y + R);
        g.addColorStop(0, U.mix(n.color, '#ffffff', 0.18));
        g.addColorStop(1, U.mix(n.color, '#000000', 0.42));
        c.fillStyle = g;
        c.beginPath(); c.arc(p.x, p.y, R, 0, U.TAU); c.fill();
        c.strokeStyle = isSel ? '#ffffff' : isHov ? U.rgba(n.color, 1) : 'rgba(255,255,255,.2)';
        c.lineWidth = isSel ? 2.6 : 1.4;
        c.stroke();
        c.restore();

        // 图标
        drawRockIcon(c, n.icon, p.x, p.y - 2, R * 0.5, 'rgba(10,14,24,.72)');

        // 名称
        U.text(c, n.name, p.x, p.y + R + 17, {
          size: w > 700 ? 13 : 11.5, align: 'center', weight: isSel ? 700 : 600,
          color: isSel ? '#fff' : 'rgba(220,232,250,.9)', shadow: 5
        });
        U.text(c, n.en, p.x, p.y + R + 31, {
          size: 8.5, align: 'center', color: 'rgba(150,172,210,.6)'
        });

        nodeHits.push({ x: p.x - R, y: p.y - R, r: R * 1.15, id: n.id, cx: p.x, cy: p.y });
      });

      /* ---- 选中信息 ---- */
      const sel = NODES.find((n) => n.id === selected) || NODES[2];
      if (w > 700) {
        drawInfo(c, w, h, sel);
      } else {
        U.text(c, sel.name + '：' + sel.key, 12, h - 10, {
          size: 10, color: U.rgba(sel.color, 0.95), weight: 600
        });
      }

      // 追踪路径提示
      if (trace.length > 0) {
        const names = trace.map((i) => NODES.find((n) => n.id === EDGES[i].from).name);
        names.push(NODES.find((n) => n.id === EDGES[trace[trace.length - 1]].to).name);
        U.text(c, '当前路径：' + names.join(' → '), w * 0.5, 18, {
          size: 10, align: 'center', color: U.rgba(accent, 0.95), weight: 600
        });
      }
    };

    const drawRockIcon = (c, kind, x, y, r, col) => {
      c.save();
      c.fillStyle = col;
      c.strokeStyle = col;
      c.lineWidth = 2;
      if (kind === 'magma') {
        c.beginPath();
        c.arc(x, y + r * 0.15, r * 0.5, 0, U.TAU);
        c.fill();
        c.beginPath();
        c.moveTo(x - r * 0.5, y + r * 0.15);
        c.quadraticCurveTo(x - r * 0.8, y - r * 0.5, x, y - r * 0.9);
        c.quadraticCurveTo(x + r * 0.8, y - r * 0.5, x + r * 0.5, y + r * 0.15);
        c.fill();
      } else if (kind === 'rock') {
        c.beginPath();
        c.moveTo(x - r * 0.8, y + r * 0.4);
        c.lineTo(x - r * 0.5, y - r * 0.4);
        c.lineTo(x + r * 0.1, y - r * 0.7);
        c.lineTo(x + r * 0.75, y - r * 0.1);
        c.lineTo(x + r * 0.6, y + r * 0.5);
        c.closePath();
        c.fill();
      } else if (kind === 'layers') {
        for (let i = 0; i < 3; i++) {
          c.beginPath();
          c.moveTo(x - r * 0.8 + i * r * 0.1, y - r * 0.5 + i * r * 0.5);
          c.lineTo(x + r * 0.8, y - r * 0.5 + i * r * 0.5);
          c.lineTo(x + r * 0.9, y - r * 0.2 + i * r * 0.5);
          c.lineTo(x - r * 0.7 + i * r * 0.1, y - r * 0.2 + i * r * 0.5);
          c.closePath();
          c.fill();
        }
      } else {
        // crystal
        c.beginPath();
        c.moveTo(x, y - r * 0.9);
        c.lineTo(x + r * 0.65, y - r * 0.1);
        c.lineTo(x + r * 0.3, y + r * 0.85);
        c.lineTo(x - r * 0.3, y + r * 0.85);
        c.lineTo(x - r * 0.65, y - r * 0.1);
        c.closePath();
        c.fill();
      }
      c.restore();
    };

    const drawInfo = (c, w, h, n) => {
      const cw = Math.min(320, w * 0.30);
      const x0 = w - cw - 16;
      const y0 = 40;
      c.save();
      U.roundRect(c, x0, y0, cw, 190, 13);
      c.fillStyle = 'rgba(10,17,33,.92)';
      c.fill();
      c.strokeStyle = U.rgba(n.color, 0.5);
      c.lineWidth = 1.2;
      c.stroke();
      c.restore();

      U.text(c, n.name, x0 + 16, y0 + 24, { size: 16, weight: 800, color: '#fff' });
      U.text(c, n.en, x0 + 16, y0 + 42, { size: 9.5, color: 'rgba(150,172,210,.65)' });
      c.save();
      U.roundRect(c, x0 + 16, y0 + 54, cw - 32, 1, 0.5);
      c.fillStyle = U.rgba(n.color, 0.3);
      c.fill();
      c.restore();

      // 描述换行
      c.font = '11px "PingFang SC","Microsoft YaHei",system-ui,sans-serif';
      let line = '', yy = y0 + 74;
      const maxW = cw - 32;
      for (const ch of n.desc) {
        if (c.measureText(line + ch).width > maxW) {
          U.text(c, line, x0 + 16, yy, { size: 11, color: 'rgba(175,195,225,.92)' });
          yy += 16; line = ch;
        } else line += ch;
      }
      if (line) { U.text(c, line, x0 + 16, yy, { size: 11, color: 'rgba(175,195,225,.92)' }); yy += 16; }

      U.text(c, n.key, x0 + 16, yy + 8, { size: 10, color: U.rgba(n.color, 0.95), weight: 600 });
      yy += 28;
      U.text(c, '代表岩石', x0 + 16, yy, { size: 9.5, color: 'rgba(140,165,205,.7)' });
      U.text(c, n.examples.join(' · '), x0 + 16, yy + 16, { size: 10.5, color: 'rgba(210,226,248,.9)' });
    };

    /* ---- 交互 ---- */
    const stage = U.stage(box, draw, {
      pointer: true,
      onPointer: (type, x, y) => {
        if (type === 'move') {
          const nh = nodeHits.find((q) => Math.hypot(x - q.cx, y - q.cy) < q.r);
          hover = nh ? nh.id : null;
          let eh = -1;
          for (const e of edgeHits) {
            for (const p of e.pts) {
              if (Math.hypot(x - p.x, y - p.y) < 12) { eh = e.i; break; }
            }
            if (eh >= 0) break;
          }
          hoverEdge = eh;
          box.style.cursor = (nh || eh >= 0) ? 'pointer' : 'default';
        } else if (type === 'down') {
          const nh = nodeHits.find((q) => Math.hypot(x - q.cx, y - q.cy) < q.r);
          if (nh) {
            selected = nh.id;
            nodeSeg.select(NODES.findIndex((q) => q.id === nh.id));
            return;
          }
          let eh = -1;
          for (const e of edgeHits) {
            for (const p of e.pts) {
              if (Math.hypot(x - p.x, y - p.y) < 14) { eh = e.i; break; }
            }
            if (eh >= 0) break;
          }
          if (eh >= 0) {
            // 追加到追踪路径（要求首尾相接）
            if (trace.length === 0) { trace = [eh]; }
            else {
              const last = EDGES[trace[trace.length - 1]].to;
              if (EDGES[eh].from === last) trace.push(eh);
              else { trace = [eh]; }
            }
            if (window.GEO.toast) window.GEO.toast('路径：' + EDGES.map((e, i) => i).length + ' 条可选，已选 ' + trace.length + ' 步');
          } else {
            trace = [];
          }
        }
      }
    });

    /* ---- 控制区 ---- */
    const ctrls = U.el('div', 'controls');
    const nodeSeg = U.segmented({
      label: '岩石类型', accent,
      options: NODES.map((n) => ({ label: n.name })),
      value: 2,
      onChange: (i) => { selected = NODES[i].id; }
    });
    const row = U.el('div', 'ctrl');
    row.append(U.el('div', 'ctrl-label', '<span>路径追踪</span>'));
    const brow = U.el('div', 'btn-row');
    const autoBtn = U.el('button', 'filter-btn', '▶ 演示完整循环');
    autoBtn.type = 'button';
    autoBtn.addEventListener('click', () => {
      // 岩浆 → 岩浆岩 → 沉积岩 → 变质岩 → 岩浆
      trace = [0, 1, 2, 3];
      if (window.GEO.toast) window.GEO.toast('一条完整的岩石循环路径');
    });
    const clearBtn = U.el('button', 'filter-btn', '✕ 清除路径');
    clearBtn.type = 'button';
    clearBtn.addEventListener('click', () => { trace = []; });
    brow.append(autoBtn, clearBtn);
    row.append(brow);

    ctrls.append(nodeSeg.el, row);
    shell.append(ctrls);

    shell.append(U.legend([
      { label: '岩浆 → 岩浆岩（冷却凝固）', color: '#ff9f68' },
      { label: '→ 沉积岩（外力作用）', color: '#e8c77a' },
      { label: '→ 变质岩（变质作用）', color: '#a78bfa' },
      { label: '→ 岩浆（重熔再生）', color: '#ff7a45' }
    ]));

    shell.append(U.el('div', 'model-note',
      '三大类岩石可以相互转化，但不会有"岩浆岩→岩浆岩"这样的直接循环。' +
      '注意：岩浆只能变成岩浆岩（冷却凝固），而沉积岩和变质岩都可以重熔再生为岩浆。' +
      '循环的动力：内力作用（地壳运动、岩浆活动、变质作用）与外力作用（风化、侵蚀、搬运、沉积、固结成岩）。'));

    return { destroy() { stage.destroy(); } };
  };
})(window.GEO);


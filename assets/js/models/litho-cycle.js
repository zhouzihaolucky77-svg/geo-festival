/* =========================================================
   模型 10 · 岩石圈物质循环
   极简版：四个节点 + 四条主循环，一眼看懂
   ========================================================= */
(function (G) {
  'use strict';
  const U = G.util;

  const NODES = [
    {
      id: 'magma', name: '岩浆', en: 'Magma', ang: -Math.PI / 2,
      color: '#ff7a45', icon: 'magma',
      desc: '地下的高温熔融物质，来自软流层。',
      examples: ['（源头，不是岩石）'],
      key: '来源：软流层'
    },
    {
      id: 'igneous', name: '岩浆岩', en: 'Igneous Rock', ang: 0,
      color: '#f2703f', icon: 'rock',
      desc: '岩浆冷却凝固形成。',
      examples: ['花岗岩', '玄武岩'],
      key: '成因：冷却凝固'
    },
    {
      id: 'sedimentary', name: '沉积岩', en: 'Sedimentary Rock', ang: Math.PI / 2,
      color: '#e3c26b', icon: 'layers',
      desc: '地表岩石被风化、搬运、沉积、固结形成，常有化石和层理。',
      examples: ['石灰岩', '砂岩', '页岩'],
      key: '成因：外力作用'
    },
    {
      id: 'metamorphic', name: '变质岩', en: 'Metamorphic Rock', ang: Math.PI,
      color: '#9d8bf5', icon: 'crystal',
      desc: '原有岩石在高温高压下，成分和结构发生改变。',
      examples: ['大理岩', '板岩', '片麻岩'],
      key: '成因：变质作用'
    }
  ];

  // 主循环：岩浆 → 岩浆岩 → 沉积岩 → 变质岩 → 岩浆
  const EDGES = [
    { from: 'magma', to: 'igneous', label: '冷却凝固' },
    { from: 'igneous', to: 'sedimentary', label: '外力作用' },
    { from: 'sedimentary', to: 'metamorphic', label: '变质作用' },
    { from: 'metamorphic', to: 'magma', label: '重熔再生' }
  ];

  G.models_impl = G.models_impl || {};

  G.models_impl['rock-cycle'] = function (root, ctxInfo) {
    const accent = ctxInfo.accent;
    const { box, shell } = U.stageShell(root, {
      accent,
      hint: '点岩石看说明 · 点箭头看这一步在做什么',
      hintRight: '岩石圈物质循环'
    });

    let selected = 'igneous';
    let hover = null;
    let hoverEdge = -1;
    let trace = [];
    let nodeHits = [];
    let edgeHits = [];
    let compact = box.clientWidth < 620;

    /* 窄屏（手机/小窗）：说明卡移到画布外的 DOM 区，不遮挡地画节点、箭头和文字 */
    const detail = U.el('div', 'rock-detail');
    detail.style.cssText = [
      'display:none', 'padding:14px 16px 16px',
      'background:rgba(8,14,28,.96)',
      'border-top:1px solid rgba(148,180,255,.12)',
      'border-left:3px solid #f2703f',
      'color:#dbe9ff', 'font-size:13px', 'line-height:1.65',
      'overflow-wrap:anywhere', 'word-break:break-word'
    ].join(';');
    box.insertAdjacentElement('afterend', detail);
    const syncDetail = () => {
      const show = compact;
      detail.style.display = show ? 'block' : 'none';
      if (!show) return;
      const n = NODES.find((x) => x.id === selected);
      if (!n) return;
      detail.style.borderLeftColor = n.color;
      detail.innerHTML =
        '<div style="display:flex;align-items:baseline;gap:8px;flex-wrap:wrap;margin-bottom:4px">' +
          '<b style="font-size:15px;color:#fff">' + n.name + '</b>' +
          '<span style="font-size:12px;color:' + n.color + ';font-weight:600">' + n.key + '</span>' +
          '<span style="font-size:11px;color:rgba(160,182,215,.82)">' + n.en + '</span>' +
        '</div>' +
        '<div style="font-size:12.5px;color:#cfe0f5;margin-bottom:3px">代表：' + n.examples.join(' · ') + '</div>' +
        '<div style="font-size:12.5px;color:rgba(175,198,230,.92)">' + n.desc + '</div>';
    };

    /* ---------- 几何 ---------- */
    const layout = (w, h) => {
      const cx = w * 0.5;
      const cy = h * 0.5;
      const R = Math.min(w * 0.245, h * 0.30, 226);
      const rn = Math.min(44, Math.max(28, R * 0.40));
      return { cx, cy, R, rn };
    };

    const nodeAt = (n, L) => ({
      x: L.cx + Math.cos(n.ang) * L.R,
      y: L.cy + Math.sin(n.ang) * L.R
    });

    // 相邻两点之间的向外弧
    const edgeGeom = (e, L) => {
      const A = NODES.find((n) => n.id === e.from);
      const B = NODES.find((n) => n.id === e.to);
      const d = 0.40;                       // 两端收进来一点，别压在节点上
      // 角度要顺着同一个方向解开，否则「变质岩→岩浆」会从另一半弧绕过去
      let a2raw = B.ang;
      while (a2raw <= A.ang) a2raw += Math.PI * 2;
      const a1 = A.ang + d, a2 = a2raw - d;
      const rad = L.R + L.rn * 0.30;
      const p0 = { x: L.cx + Math.cos(a1) * rad, y: L.cy + Math.sin(a1) * rad };
      const p1 = { x: L.cx + Math.cos(a2) * rad, y: L.cy + Math.sin(a2) * rad };
      const am = (A.ang + a2raw) / 2;
      const bul = L.R * 1.20;
      const cp = { x: L.cx + Math.cos(am) * bul, y: L.cy + Math.sin(am) * bul };
      return { p0, p1, cp, am };
    };

    const quad = (g, t) => {
      const mt = 1 - t;
      return {
        x: mt * mt * g.p0.x + 2 * mt * t * g.cp.x + t * t * g.p1.x,
        y: mt * mt * g.p0.y + 2 * mt * t * g.cp.y + t * t * g.p1.y
      };
    };

    /* ---------- 图标 ---------- */
    const drawIcon = (c, kind, x, y, r, color) => {
      c.save();
      c.fillStyle = 'rgba(6,12,24,.30)';
      c.beginPath();
      c.arc(x, y, r, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = 'rgba(255,255,255,.92)';
      if (kind === 'magma') {
        c.beginPath();
        c.arc(x, y + r * 0.16, r * 0.62, Math.PI, 0);
        c.closePath();
        c.fill();
        c.beginPath();
        c.moveTo(x - r * 0.30, y + r * 0.18);
        c.quadraticCurveTo(x - r * 0.05, y - r * 0.55, x + r * 0.26, y - r * 0.02);
        c.lineTo(x + r * 0.10, y + r * 0.18);
        c.closePath();
        c.fill();
      } else if (kind === 'rock') {
        c.beginPath();
        c.moveTo(x - r * 0.66, y + r * 0.30);
        c.lineTo(x - r * 0.30, y - r * 0.60);
        c.lineTo(x + r * 0.42, y - r * 0.46);
        c.lineTo(x + r * 0.68, y + r * 0.18);
        c.lineTo(x + r * 0.10, y + r * 0.62);
        c.closePath();
        c.fill();
      } else if (kind === 'layers') {
        for (let i = 0; i < 3; i++) {
          c.beginPath();
          c.moveTo(x - r * 0.66 + i * r * 0.10, y - r * 0.44 + i * r * 0.42);
          c.lineTo(x + r * 0.66 - i * r * 0.06, y - r * 0.44 + i * r * 0.42);
          c.lineTo(x + r * 0.58 - i * r * 0.06, y - r * 0.18 + i * r * 0.42);
          c.lineTo(x - r * 0.58 + i * r * 0.10, y - r * 0.18 + i * r * 0.42);
          c.closePath();
          c.fill();
        }
      } else {
        c.beginPath();
        c.moveTo(x, y - r * 0.72);
        c.lineTo(x + r * 0.58, y - r * 0.06);
        c.lineTo(x + r * 0.26, y + r * 0.70);
        c.lineTo(x - r * 0.26, y + r * 0.70);
        c.lineTo(x - r * 0.58, y - r * 0.06);
        c.closePath();
        c.fill();
      }
      c.restore();
    };

    /* ---------- 主绘制 ---------- */
    const draw = (c, w, h, t) => {
      c.clearRect(0, 0, w, h);

      // 背景
      const bg = c.createRadialGradient(w * 0.5, h * 0.46, 0, w * 0.5, h * 0.46, Math.max(w, h) * 0.75);
      bg.addColorStop(0, '#0d1830');
      bg.addColorStop(1, '#05080f');
      c.fillStyle = bg;
      c.fillRect(0, 0, w, h);

      const L = layout(w, h);
      const selNode = NODES.find((n) => n.id === selected);

      nodeHits = NODES.map((n) => {
        const p = nodeAt(n, L);
        return { id: n.id, cx: p.x, cy: p.y, r: L.rn + 14 };
      });

      /* 中心虚线环 */
      c.save();
      c.setLineDash([3, 9]);
      c.lineDashOffset = -t * 12;
      c.strokeStyle = 'rgba(120,160,215,.16)';
      c.lineWidth = 1;
      c.beginPath();
      c.arc(L.cx, L.cy, L.R * 0.60, 0, Math.PI * 2);
      c.stroke();
      c.restore();

      // 中心标题
      U.text(c, '岩石圈', L.cx, L.cy - 10, {
        size: Math.max(13, L.R * 0.115), align: 'center', weight: 800,
        color: 'rgba(200,220,250,.30)'
      });
      U.text(c, '物质循环', L.cx, L.cy + 10, {
        size: Math.max(13, L.R * 0.115), align: 'center', weight: 800,
        color: 'rgba(200,220,250,.30)'
      });

      /* ---- 循环箭头 ---- */
      edgeHits = [];
      const midPts = [];

      EDGES.forEach((e, i) => {
        const g = edgeGeom(e, L);
        const fromSel = selected === e.from;
        const onTrace = trace.includes(i);
        const act = fromSel || hoverEdge === i || onTrace;
        const col = NODES.find((n) => n.id === e.to).color;

        // 采样点（用于命中 + 命中判定）
        const pts = [];
        for (let k = 0; k <= 18; k++) pts.push(quad(g, k / 18));
        edgeHits.push({ i, pts });

        // 外发光
        if (act) {
          c.save();
          c.strokeStyle = U.rgba(col, 0.22);
          c.lineWidth = 9;
          c.lineCap = 'round';
          c.beginPath();
          c.moveTo(g.p0.x, g.p0.y);
          c.quadraticCurveTo(g.cp.x, g.cp.y, g.p1.x, g.p1.y);
          c.stroke();
          c.restore();
        }

        // 主弧
        c.save();
        c.strokeStyle = U.rgba(col, act ? 0.95 : 0.46);
        c.lineWidth = act ? 3 : 2;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(g.p0.x, g.p0.y);
        c.quadraticCurveTo(g.cp.x, g.cp.y, g.p1.x, g.p1.y);
        c.stroke();

        // 箭头（末端切线方向）
        const pEnd = quad(g, 1);
        const pPre = quad(g, 0.94);
        const ang = Math.atan2(pEnd.y - pPre.y, pEnd.x - pPre.x);
        c.save();
        c.translate(pEnd.x, pEnd.y);
        c.rotate(ang);
        c.fillStyle = U.rgba(col, act ? 1 : 0.55);
        c.beginPath();
        c.moveTo(0, 0);
        c.lineTo(-11, 5.4);
        c.lineTo(-8.4, 0);
        c.lineTo(-11, -5.4);
        c.closePath();
        c.fill();
        c.restore();
        c.restore();

        // 流动光点
        for (let k = 0; k < 3; k++) {
          const ph = ((t * 0.22) + i * 0.17 + k / 3) % 1;
          const p = quad(g, ph);
          c.save();
          c.fillStyle = U.rgba(col, act ? 0.95 : 0.62);
          c.shadowColor = col;
          c.shadowBlur = 8;
          c.beginPath();
          c.arc(p.x, p.y, act ? 3.1 : 2.4, 0, Math.PI * 2);
          c.fill();
          c.restore();
        }

        // 步骤标签：沿半径再往外放一截，彻底离开弧线和节点
        const tw = e.label.length * 11 + 22;
        const lr = L.R * 1.44;
        const lp = {
          x: U.clamp(L.cx + Math.cos(g.am) * lr, tw / 2 + 10, w - tw / 2 - 10),
          y: U.clamp(L.cy + Math.sin(g.am) * lr, 30, h - 30)
        };
        c.save();
        U.roundRect(c, lp.x - tw / 2, lp.y - 12, tw, 24, 12);
        c.fillStyle = act ? U.rgba(col, 0.20) : 'rgba(9,16,30,.72)';
        c.fill();
        c.strokeStyle = U.rgba(col, act ? 0.85 : 0.34);
        c.lineWidth = 1;
        c.stroke();
        c.restore();
        U.text(c, e.label, lp.x, lp.y + 0.5, {
          size: 11.5, align: 'center', weight: 700,
          color: U.rgba(col, act ? 1 : 0.80)
        });
        midPts.push(lp);
      });

      /* ---- 节点 ---- */
      NODES.forEach((n) => {
        const p = nodeAt(n, L);
        const isSel = selected === n.id;
        const isHov = hover === n.id;
        const r = L.rn * (isSel ? 1.06 : isHov ? 1.03 : 1);

        // 光晕
        if (isSel || isHov) {
          const gl = c.createRadialGradient(p.x, p.y, r * 0.6, p.x, p.y, r * 2.1);
          gl.addColorStop(0, U.rgba(n.color, isSel ? 0.32 : 0.20));
          gl.addColorStop(1, U.rgba(n.color, 0));
          c.fillStyle = gl;
          c.beginPath();
          c.arc(p.x, p.y, r * 2.1, 0, Math.PI * 2);
          c.fill();
        }

        // 圆体
        const gd = c.createRadialGradient(p.x - r * 0.3, p.y - r * 0.4, r * 0.1, p.x, p.y, r);
        gd.addColorStop(0, U.rgba(n.color, 0.95));
        gd.addColorStop(1, U.rgba(n.color, 0.52));
        c.beginPath();
        c.arc(p.x, p.y, r, 0, Math.PI * 2);
        c.fillStyle = gd;
        c.fill();
        c.lineWidth = isSel ? 2.4 : 1.3;
        c.strokeStyle = U.rgba(n.color, isSel ? 1 : 0.6);
        c.stroke();

        drawIcon(c, n.icon, p.x, p.y, r * 0.46, n.color);

        // 名称
        U.text(c, n.name, p.x, p.y + r + 17, {
          size: 13, align: 'center', weight: 800,
          color: isSel ? '#ffffff' : 'rgba(226,236,250,.88)'
        });
        U.text(c, n.en, p.x, p.y + r + 31, {
          size: 8.5, align: 'center',
          color: 'rgba(150,172,210,.55)'
        });
      });

      /* ---- 说明卡（仅桌面画在右下；窄屏由画布外 DOM 承担，避免压住节点与箭头） ---- */
      const narrow = w < 620;
      if (selNode && !narrow) {
        const cw = Math.min(268, w * 0.42);
        const x0 = w - cw - 16;
        const y0 = h - 116;
        c.save();
        U.roundRect(c, x0, y0, cw, 100, 12);
        c.fillStyle = 'rgba(9,16,30,.86)';
        c.fill();
        c.strokeStyle = U.rgba(selNode.color, 0.42);
        c.lineWidth = 1.1;
        c.stroke();
        c.restore();

        c.save();
        c.fillStyle = selNode.color;
        U.roundRect(c, x0, y0 + 14, 3, 26, 1.5);
        c.fill();
        c.restore();

        U.text(c, selNode.name, x0 + 14, y0 + 22, { size: 14, weight: 800, color: '#fff' });
        U.text(c, selNode.key, x0 + 14, y0 + 40, { size: 10, color: U.rgba(selNode.color, 0.95) });
        U.text(c, '代表：' + selNode.examples.join(' · '), x0 + 14, y0 + 58, {
          size: 10, color: 'rgba(205,222,246,.86)'
        });
        U.text(c, selNode.desc.slice(0, 26), x0 + 14, y0 + 78, {
          size: 9.5, color: 'rgba(160,182,215,.78)'
        });
      }
    };

    /* ---------- 交互 ---------- */
    const stage = U.stage(box, draw, {
      pointer: true,
      onResize: (w) => {
        compact = w < 620;
        syncDetail();
      },
      onPointer: (type, x, y) => {
        const nh = nodeHits.find((q) => Math.hypot(x - q.cx, y - q.cy) < q.r);
        if (type === 'move') {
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
          return;
        }
        if (type === 'down') {
          if (nh) {
            selected = nh.id;
            nodeSeg.select(NODES.findIndex((q) => q.id === nh.id));
            syncDetail();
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
            selected = EDGES[eh].from;
            nodeSeg.select(NODES.findIndex((q) => q.id === EDGES[eh].from));
            syncDetail();
            const TIP = {
              '冷却凝固': '岩浆降温结晶，变成岩浆岩',
              '外力作用': '风化 → 侵蚀 → 搬运 → 沉积 → 固结成岩',
              '变质作用': '高温高压下矿物重新结晶',
              '重熔再生': '岩石被熔化，回到岩浆'
            };
            if (window.GEO.toast) window.GEO.toast(EDGES[eh].label + ' · ' + (TIP[EDGES[eh].label] || ''));
          }
        }
      }
    });
    syncDetail();

    /* ---------- 控制区 ---------- */
    const ctrls = U.el('div', 'controls');
    const nodeSeg = U.segmented({
      label: '岩石类型', accent,
      options: NODES.map((n) => ({ label: n.name })),
      value: 1,
      onChange: (i) => { selected = NODES[i].id; syncDetail(); }
    });
    const row = U.el('div', 'ctrl');
    row.append(U.el('div', 'ctrl-label', '<span>循环路径</span>'));
    const brow = U.el('div', 'btn-row');
    const autoBtn = U.el('button', 'filter-btn', '✦ 高亮全部路径');
    autoBtn.type = 'button';
    autoBtn.addEventListener('click', () => {
      trace = [0, 1, 2, 3];
      if (window.GEO.toast) window.GEO.toast('已高亮全部路径：岩浆 → 岩浆岩 → 沉积岩 → 变质岩 → 岩浆');
    });
    const clearBtn = U.el('button', 'filter-btn', '✕ 清除高亮');
    clearBtn.type = 'button';
    clearBtn.addEventListener('click', () => { trace = []; });
    brow.append(autoBtn, clearBtn);
    row.append(brow);

    ctrls.append(nodeSeg.el, row);
    shell.append(ctrls);

    shell.append(U.legend([
      { label: '循环方向：岩浆 → 岩浆岩 → 沉积岩 → 变质岩 → 岩浆', color: '#ff9f68' }
    ]));

    shell.append(U.el('div', 'model-note',
      '记法：一条主线四步走——冷却凝固、外力作用、变质作用、重熔再生。' +
      '现实里三大类岩石两两之间都能转化（比如岩浆岩也能直接变质、沉积岩也能直接重熔），' +
      '图上只画最典型的这一圈，考试问到别的组合按同样的思路套。' +
      '动力：内力作用（岩浆活动、地壳运动、变质作用）＋外力作用（风化、侵蚀、搬运、沉积、固结成岩）。'));

    return { destroy() { stage.destroy(); } };
  };
})(window.GEO);

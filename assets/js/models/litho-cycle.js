/* =========================================================
   模型 10 · 岩石圈物质循环（多路径交互图谱）
   4 种物质 · 7 条真实可点的转化箭头 · 4 种循环路径
   平面嵌入：岩浆 / 岩浆岩 / 沉积岩 在外，变质岩居中，
   七条弧线两两不交叉；文字底衬与桌面档案卡分栏排布。
   ========================================================= */
(function (G) {
  'use strict';
  const U = G.util;
  if (!U) return;
  const TAU = Math.PI * 2;
  const FONT = '"PingFang SC","Microsoft YaHei","Noto Sans SC",system-ui,sans-serif';
  const MONO = '"Cascadia Code","SFMono-Regular",Consolas,"Liberation Mono",monospace';

  /* ---------------- 配色 ---------------- */
  const C_INT = '#ffad5a';        // 内力作用：暖橙实线
  const C_EXT = '#59d8f0';        // 外力作用：青色虚线
  const C_MAGMA = '#ff8a3d';
  const C_IGN = '#f47c72';
  const C_SED = '#e9c46a';
  const C_META = '#a59bff';

  const KIND = {
    internal: { name: '内力作用', color: C_INT, text: '#ffe2c0', energy: '地球内部热能' },
    external: { name: '外力作用', color: C_EXT, text: '#cdf7ff', energy: '太阳能、重力等' }
  };

  /* ---------------- 四种物质 ---------------- */
  const NODES = [
    {
      id: 'magma', name: '岩浆', en: 'Magma', icon: 'magma', color: C_MAGMA,
      kicker: '物质档案 01 · 熔融体（非岩石）', power: '内力作用',
      genesis: '主要来自上地幔软流层的高温熔融物质，能沿岩石圈裂隙向上运移，是岩浆岩的“母体”。',
      examples: ['熔融体（不是岩石）'],
      examplesNote: '岩浆尚未凝固成岩，不属于三大类岩石。',
      features: '炽热、呈熔融状态，能够流动，常含气体和气泡；喷出地表或侵入地壳后冷却凝固。'
    },
    {
      id: 'igneous', name: '岩浆岩', en: 'Igneous Rock', icon: 'igneous', color: C_IGN,
      kicker: '物质档案 02 · 岩浆岩', power: '内力作用',
      genesis: '岩浆在地下或地表冷却凝固形成。侵入地下缓慢冷却的多为侵入岩；喷出地表迅速冷却的多为喷出岩。',
      examples: ['花岗岩', '玄武岩'],
      examplesNote: '花岗岩是典型侵入岩，玄武岩是典型喷出岩。',
      features: '侵入岩矿物结晶较粗、致密坚硬（如花岗岩）；喷出岩常具气孔构造或流纹构造（如玄武岩）。'
    },
    {
      id: 'sedimentary', name: '沉积岩', en: 'Sedimentary Rock', icon: 'sedimentary', color: C_SED,
      kicker: '物质档案 03 · 沉积岩', power: '外力作用',
      genesis: '地表岩石经风化、侵蚀、搬运、堆积，再固结成岩形成；部分沉积岩还与生物遗体堆积或化学沉积有关。',
      examples: ['砾岩', '砂岩', '页岩', '石灰岩'],
      examplesNote: '砾岩、砂岩、页岩按沉积物粒径由粗到细排列；石灰岩可由生物遗体堆积形成。',
      features: '具有层理构造，常含化石；颗粒大小、分选和磨圆程度记录了搬运与沉积环境。'
    },
    {
      id: 'metamorphic', name: '变质岩', en: 'Metamorphic Rock', icon: 'metamorphic', color: C_META,
      kicker: '物质档案 04 · 变质岩', power: '内力作用',
      genesis: '岩浆岩或沉积岩在地下深处受高温、高压作用，矿物成分、结构构造发生改变而形成。',
      examples: ['大理岩', '板岩', '石英岩', '片麻岩'],
      examplesNote: '石灰岩→大理岩；页岩→板岩；石英砂岩→石英岩；花岗岩→片麻岩。',
      features: '常具片理构造或片麻状构造，矿物重结晶、颗粒较粗，片状矿物常定向排列。'
    }
  ];
  const NODE_BY_ID = {};
  NODES.forEach((n) => { NODE_BY_ID[n.id] = n; });
  const NODE_INDEX = {};
  NODES.forEach((n, i) => { NODE_INDEX[n.id] = i; });

  /* ---------------- 七条转化箭头 ---------------- */
  const EDGES = [
    {
      from: 'magma', to: 'igneous', label: '冷却凝固', kind: 'internal',
      sub: '岩浆 → 岩浆岩 · 冷却凝固（侵入 / 喷出）',
      process: '岩浆喷出地表或侵入地下，温度降低、矿物结晶，凝固形成岩浆岩。喷出地表迅速冷却形成喷出岩（如玄武岩）；侵入地下缓慢冷却形成侵入岩（如花岗岩）。',
      energy: '内力作用 · 地球内部热能（岩浆活动）。',
      key: '侵入地下缓慢冷却 → 侵入岩（花岗岩）；喷出地表迅速冷却 → 喷出岩（玄武岩）。'
    },
    {
      from: 'igneous', to: 'sedimentary', label: '外力作用', kind: 'external',
      sub: '岩浆岩 → 沉积岩 · 外力作用',
      process: '岩浆岩出露地表后，在太阳辐射、重力、流水、风等作用下，经历风化、侵蚀、搬运、堆积，再经固结成岩形成沉积岩。',
      energy: '外力作用 · 太阳能、重力等。',
      key: '关键词：风化 → 侵蚀 → 搬运 → 堆积 → 固结成岩。'
    },
    {
      from: 'sedimentary', to: 'metamorphic', label: '变质作用', kind: 'internal',
      sub: '沉积岩 → 变质岩 · 变质作用',
      process: '沉积岩随构造运动进入地下深处，在高温、高压条件下，矿物成分、结构构造发生改变，形成变质岩。',
      energy: '内力作用 · 地球内部热能（高温、高压）。',
      key: '典型例：石灰岩 → 大理岩；页岩 → 板岩。'
    },
    {
      from: 'metamorphic', to: 'magma', label: '重熔再生', kind: 'internal',
      sub: '变质岩 → 岩浆 · 重熔再生',
      process: '变质岩随板块俯冲或地壳下沉进入更深的高温环境，温度超过熔点后重熔为岩浆，回到软流层。',
      energy: '内力作用 · 地球内部热能。',
      key: '重熔再生只是回到岩浆；要成为岩浆岩，还要再经历冷却凝固。'
    },
    {
      from: 'igneous', to: 'metamorphic', label: '变质作用', kind: 'internal',
      sub: '岩浆岩 → 变质岩 · 变质作用',
      process: '岩浆岩在地下深处受高温、高压作用，矿物重新结晶、定向排列，结构和成分发生改变，形成变质岩。',
      energy: '内力作用 · 地球内部热能（高温、高压）。',
      key: '典型例：花岗岩 → 片麻岩。'
    },
    {
      from: 'metamorphic', to: 'sedimentary', label: '外力作用', kind: 'external',
      sub: '变质岩 → 沉积岩 · 外力作用',
      process: '变质岩经地壳抬升出露地表后，在风化、侵蚀、搬运、堆积和固结成岩等外力作用下，形成新的沉积岩。',
      energy: '外力作用 · 太阳能、重力等。',
      key: '先抬升出露地表，外力作用才能接手。'
    },
    {
      from: 'sedimentary', to: 'magma', label: '重熔再生', kind: 'internal',
      sub: '沉积岩 → 岩浆 · 重熔再生',
      process: '沉积岩随板块俯冲或地壳下沉进入地下深处，在高温条件下重熔为岩浆，回到软流层。',
      energy: '内力作用 · 地球内部热能。',
      key: '重熔再生回到岩浆，之后才能再冷却凝固成岩浆岩。'
    }
  ];

  /* ---------------- 循环路径 ---------------- */
  const MODES = [
    {
      id: 'all', title: '全部路径', badge: '7 条箭头', color: '#b8a8ff',
      edges: [0, 1, 2, 3, 4, 5, 6], autoSeq: [0, 1, 2, 3],
      desc: '完整呈现 7 条转化箭头：岩浆、岩浆岩、沉积岩、变质岩之间，通过冷却凝固、变质作用、重熔再生和地表外力作用相互转化。'
    },
    {
      id: 'magma', title: '岩浆—岩浆岩循环', badge: '岩浆岩支路', color: C_INT,
      edges: [0, 4, 3], autoSeq: [0, 4, 3],
      desc: '岩浆冷却凝固成岩浆岩；岩浆岩经变质作用形成变质岩，再重熔再生回到岩浆。'
    },
    {
      id: 'sedimentary', title: '沉积岩循环', badge: '外力主导', color: C_EXT,
      edges: [1, 5, 6], autoSeq: [1, 5, 6],
      desc: '岩浆岩、变质岩出露地表后，经风化、侵蚀、搬运、堆积、固结成岩形成沉积岩；沉积岩继续下沉可重熔再生回到岩浆。'
    },
    {
      id: 'metamorphic', title: '变质循环', badge: '高温高压', color: '#bbaaff',
      edges: [4, 2, 3], autoSeq: [4, 2, 3],
      desc: '岩浆岩或沉积岩在地下深处经高温、高压变质作用形成变质岩；变质岩继续深埋，可重熔再生回到岩浆。'
    }
  ];

  /* ---------------- 弧线参数 ----------------
     bulge：以弦的方向向量 S→T 为基准，沿 (dy,-dx) 方向的弧顶外移量；
     lt：文字锚点在原二次曲线上的参数；off：文字沿弦法线再偏移的距离。
     两组参数分别按桌面 / 窄屏的节点坐标实测微调，避免文字压节点。 */
  const GEOM_DESKTOP = [
    { bulge: -18, lt: 0.50, off: -32 },  // 0 岩浆→岩浆岩（外左）
    { bulge: -10, lt: 0.50, off: 0 },    // 1 岩浆岩→沉积岩（底边）
    { bulge: -24, lt: 0.49, off: -6 },   // 2 沉积岩→变质岩（右内上弧）
    { bulge: 10,  lt: 0.38, off: 0 },    // 3 变质岩→岩浆（内竖）
    { bulge: -24, lt: 0.52, off: 1 },    // 4 岩浆岩→变质岩（左内下弧）
    { bulge: -26, lt: 0.49, off: -6 },   // 5 变质岩→沉积岩（右内下弧）
    { bulge: -26, lt: 0.50, off: -18 }   // 6 沉积岩→岩浆（外右）
  ];
  const GEOM_COMPACT = [
    { bulge: -18, lt: 0.50, off: -18 },  // 0 岩浆→岩浆岩（外左）
    { bulge: -6,  lt: 0.50, off: 0 },    // 1 岩浆岩→沉积岩（底边）
    { bulge: -28, lt: 0.67, off: -11 },  // 2 沉积岩→变质岩（右内上弧）
    { bulge: 10,  lt: 0.47, off: -11 },  // 3 变质岩→岩浆（内竖）
    { bulge: -8,  lt: 0.38, off: -9 },   // 4 岩浆岩→变质岩（左内）
    { bulge: -29, lt: 0.62, off: -7 },   // 5 变质岩→沉积岩（右内下弧）
    { bulge: -34, lt: 0.50, off: -18 }   // 6 沉积岩→岩浆（外右）
  ];

  /* ---------------- 固定随机纹理素材 ---------------- */
  const sr = U.seedRandom(20261017);
  const STARS = Array.from({ length: 84 }, () => ({
    x: sr(), y: sr(), r: 0.45 + sr() * 1.25, a: 0.15 + sr() * 0.46,
    ph: sr() * TAU, sp: 0.35 + sr() * 1.15, warm: sr() > 0.84
  }));
  const sr2 = U.seedRandom(73195);
  const IGN_SPECK = Array.from({ length: 36 }, () => ({
    x: (sr2() * 2 - 1) * 33, y: (sr2() * 2 - 1) * 33, r: 0.65 + sr2() * 1.7,
    rot: sr2() * Math.PI, aspect: 0.65 + sr2() * 0.45,
    kind: sr2() > 0.44 ? 1 : 0, a: 0.4 + sr2() * 0.48
  }));

  const STYLE = `
.rc2-controls{display:grid;grid-template-columns:minmax(0,1.32fr) minmax(0,1fr) minmax(174px,.56fr);grid-template-areas:"path path auto" "rock toggles auto";gap:14px 20px;padding:18px 22px 18px;align-items:start}
.rc2-path{grid-area:path;min-width:0}
.rc2-rock{grid-area:rock;min-width:0}
.rc2-switches{grid-area:toggles;min-width:0}
.rc2-auto-box{grid-area:auto;min-width:0;display:flex;flex-direction:column;justify-content:center;align-items:stretch;gap:8px;align-self:stretch}
.rc2-path .seg{display:flex;width:100%;flex-wrap:nowrap}
.rc2-path .seg button{flex:1 1 auto;padding:8px 10px;white-space:nowrap}
.rc2-rock .seg{display:flex;width:100%;flex-wrap:nowrap}
.rc2-rock .seg button{flex:1 1 0;padding:7px 8px;white-space:nowrap}
.rc2-switch-stack{display:flex;flex-direction:column;gap:0}
.rc2-switch-stack .switch-row{padding:3px 0;font-size:13px}
.rc2-auto-btn{width:100%;font-family:inherit;cursor:pointer;color:#ece9ff;font-weight:700;font-size:13.5px;line-height:1.3;padding:12px 12px;border-radius:12px;border:1px solid rgba(167,139,250,.44);background:linear-gradient(135deg,rgba(167,139,250,.24),rgba(92,194,255,.11));box-shadow:inset 0 1px 0 rgba(255,255,255,.09),0 6px 18px rgba(0,0,0,.16);transition:transform .18s,border-color .18s,background .18s,color .18s}
.rc2-auto-btn:hover{border-color:rgba(199,182,255,.8);background:linear-gradient(135deg,rgba(167,139,250,.34),rgba(92,194,255,.17))}
.rc2-auto-btn:active{transform:translateY(1px)}
.rc2-auto-btn.on{color:#071221;border-color:transparent;background:linear-gradient(135deg,#d2c5ff,#8ee2ff);box-shadow:0 0 0 3px rgba(167,139,250,.16),0 8px 20px rgba(0,0,0,.22)}
.rc2-auto-hint{font-size:11px;line-height:1.55;color:rgba(156,176,214,.78);text-align:center;min-height:2.2em}
.rc2-route-bar{margin:0 22px 16px;padding:11px 14px 12px 15px;border-radius:12px;border:1px solid rgba(167,139,250,.24);display:flex;align-items:flex-start;gap:11px;font-size:13px;line-height:1.66;color:#c9d8ef;transition:border-color .25s,background .25s}
.rc2-route-dot{width:8px;height:8px;border-radius:50%;margin-top:7px;flex:0 0 auto;display:block;background:currentColor;box-shadow:0 0 12px currentColor}
.rc2-route-copy{min-width:0;flex:1 1 auto}
.rc2-route-copy b{color:#f3f0ff;font-size:13.5px;font-weight:700;margin-right:7px}
.rc2-route-badge{display:inline-block;font-size:10.5px;line-height:1.5;padding:1px 7px;margin-right:7px;border-radius:99px;border:1px solid currentColor;opacity:.9;white-space:nowrap;vertical-align:1px}
.rc2-readouts{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:10px;padding:0 22px 16px}
.rc2-readouts .readout{min-width:0;padding:10px 12px 11px;border-radius:11px;background:linear-gradient(160deg,rgba(148,180,255,.068),rgba(148,180,255,.024))}
.rc2-readouts .readout span{font-size:11px;letter-spacing:.03em;margin-bottom:4px}
.rc2-readouts .readout b{display:block;font-family:${FONT};font-size:13px;line-height:1.55;font-weight:600;color:#dce8fb;letter-spacing:0;white-space:normal;overflow-wrap:anywhere}
.rc2-nowrap,.rc2-readouts .readout b .rc2-nowrap{display:inline;white-space:nowrap;font-size:inherit;line-height:inherit;color:inherit;font-family:inherit;letter-spacing:inherit;margin:0}
.rc2-legend{padding-bottom:10px}
.rc2-note{padding-top:12px}
.rc2-note p{margin:0 0 8px}
.rc2-note p:last-child{margin-bottom:0}
.rc2-note b{color:#dbe8ff;font-weight:700}
.rc2-detail{z-index:4;box-sizing:border-box;color:#dbe7fb;font-family:${FONT};text-align:left}
.rc2-detail.rc2-float{position:absolute;top:18px;right:16px;bottom:16px;left:auto;display:flex;flex-direction:column;padding:15px 18px 12px;border-radius:16px;background:linear-gradient(155deg,rgba(16,28,54,.955),rgba(7,13,28,.95));border:1px solid rgba(167,139,250,.24);box-shadow:0 18px 44px rgba(0,0,0,.4),inset 0 1px 0 rgba(255,255,255,.07);backdrop-filter:blur(9px);overflow:auto;scrollbar-width:thin;scrollbar-color:rgba(167,139,250,.38) transparent}
.rc2-detail.rc2-below{position:relative;display:block;padding:15px 16px 16px;background:linear-gradient(160deg,rgba(11,21,42,.97),rgba(7,13,28,.985));border-top:1px solid rgba(167,139,250,.22);border-left:3px solid var(--rc-accent,#a78bfa);box-shadow:inset 0 1px 0 rgba(255,255,255,.035);overflow-wrap:anywhere}
.rc2-kicker{display:flex;align-items:center;gap:7px;font-family:${MONO};font-size:9.8px;line-height:1.4;letter-spacing:.09em;color:rgba(167,189,226,.8);margin-bottom:7px}
.rc2-kicker-dot{width:6px;height:6px;border-radius:50%;flex:0 0 auto;background:var(--rc-accent,#a78bfa);box-shadow:0 0 10px var(--rc-accent,#a78bfa)}
.rc2-head{display:flex;align-items:flex-start;justify-content:space-between;gap:8px;flex-wrap:wrap}
.rc2-title{font-size:24px;line-height:1.2;font-weight:800;letter-spacing:-.02em;color:#f7f9ff;margin:0}
.rc2-en{font-size:11px;line-height:1.5;letter-spacing:.035em;color:rgba(164,186,222,.82);margin-top:4px}
.rc2-badge{display:inline-flex;align-items:center;gap:5px;font-size:10.8px;line-height:1.45;font-weight:600;padding:4px 9px;border-radius:99px;white-space:nowrap;color:color-mix(in srgb,var(--rc-accent,#a78bfa) 68%,white);border:1px solid color-mix(in srgb,var(--rc-accent,#a78bfa) 36%,transparent);background:color-mix(in srgb,var(--rc-accent,#a78bfa) 11%,transparent)}
.rc2-lead{font-size:12.6px;line-height:1.72;color:#cbdaf1;margin:9px 0 0}
.rc2-block{margin-top:10px;padding-top:9px;border-top:1px solid rgba(148,180,255,.11)}
.rc2-block-title{display:flex;align-items:center;gap:6px;font-size:10.4px;line-height:1.4;letter-spacing:.085em;font-weight:700;color:rgba(164,189,230,.86);margin-bottom:5px}
.rc2-block-title::before{content:"";width:4px;height:4px;border-radius:50%;background:var(--rc-accent,#a78bfa);box-shadow:0 0 8px var(--rc-accent,#a78bfa);flex:0 0 auto}
.rc2-block p{margin:0;font-size:12.6px;line-height:1.7;color:#c9d8ee}
.rc2-chips{display:flex;flex-wrap:wrap;gap:6px}
.rc2-chip{display:inline-flex;align-items:center;padding:4px 9px;border-radius:7px;font-size:12px;line-height:1.45;font-weight:600;color:color-mix(in srgb,var(--rc-accent,#a78bfa) 64%,white);border:1px solid color-mix(in srgb,var(--rc-accent,#a78bfa) 30%,transparent);background:color-mix(in srgb,var(--rc-accent,#a78bfa) 10%,transparent)}
.rc2-mini{font-size:11.4px!important;line-height:1.62!important;color:rgba(165,188,224,.82)!important;margin-top:6px!important}
.rc2-flowline{display:flex;align-items:center;flex-wrap:wrap;gap:7px;margin-top:9px;padding:7px 10px;border-radius:9px;background:rgba(148,180,255,.055);border:1px solid rgba(148,180,255,.115);font-size:12.4px;line-height:1.5;font-weight:600;color:#e1ebfb}
.rc2-flow-arrow{color:var(--rc-accent,#a78bfa);font-weight:800;font-size:13.5px;line-height:1}
.rc2-flowline .rc2-flow-route{margin-left:auto;font-family:${MONO};font-size:9.6px;font-weight:500;letter-spacing:.03em;color:rgba(159,185,226,.66);white-space:nowrap}
.rc2-node-dot{display:inline-block;width:7px;height:7px;border-radius:50%;background:var(--c,#fff);box-shadow:0 0 8px var(--c,#fff);margin-right:5px;vertical-align:0}
.rc2-tip{position:absolute;z-index:6;left:0;top:0;pointer-events:none;padding:6px 10px;border-radius:8px;font-family:${FONT};font-size:11.5px;line-height:1.35;white-space:nowrap;color:#eef6ff;background:rgba(7,14,29,.97);border:1px solid rgba(148,190,255,.34);box-shadow:0 10px 26px rgba(0,0,0,.42);opacity:0;transition:opacity .12s}
.rc2-tip.on{opacity:1}
.rc2-compact .rc2-controls{grid-template-columns:minmax(0,1fr);grid-template-areas:"path" "rock" "toggles" "auto";gap:13px;padding:15px 14px 16px}
.rc2-compact .rc2-path .seg{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px;width:100%}
.rc2-compact .rc2-path .seg button{padding:8px 4px;font-size:12px;line-height:1.3;white-space:normal}
.rc2-compact .rc2-rock .seg{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));width:100%}
.rc2-compact .rc2-rock .seg button{padding:7px 2px;font-size:12px}
.rc2-compact .rc2-switch-stack{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 10px}
.rc2-compact .rc2-switch-stack .switch-row{padding:4px 0;font-size:12.5px;gap:6px}
.rc2-compact .rc2-auto-box{gap:7px}
.rc2-compact .rc2-auto-btn{padding:11px 12px}
.rc2-compact .rc2-auto-hint{min-height:0}
.rc2-compact .rc2-route-bar{margin:0 14px 14px;padding:10px 12px;font-size:12.5px;line-height:1.68;gap:9px}
.rc2-compact .rc2-route-copy b{font-size:13px}
.rc2-compact .rc2-readouts{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;padding:0 14px 14px}
.rc2-compact .rc2-readouts .readout{padding:9px 10px 10px}
.rc2-compact .rc2-readouts .readout:last-child{grid-column:1 / -1}
.rc2-compact .rc2-readouts .readout b{font-size:12.5px}
.rc2-compact .rc2-legend{padding:0 14px 12px;gap:6px 12px;font-size:12px}
.rc2-compact .rc2-note{padding:10px 15px 18px;font-size:12.6px;line-height:1.72}
.rc2-compact .rc2-detail .rc2-title{font-size:23px}
.rc2-compact .rc2-detail .rc2-lead,.rc2-compact .rc2-detail .rc2-block p{font-size:13px}
.rc2-compact .rc2-flowline .rc2-flow-route{display:none}
.rc2-compact .rc2-detail .rc2-chip{font-size:12.5px}
`;

  /* =========================================================
     手绘标本图标（本地 100×100 坐标，居中于 0,0）
     ========================================================= */
  const polyPath = (c, pts) => {
    c.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      if (i === 0) c.moveTo(p[0], p[1]); else c.lineTo(p[0], p[1]);
    }
    c.closePath();
  };
  const smoothClosedPath = (c, pts) => {
    const n = pts.length;
    const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
    const m0 = mid(pts[n - 1], pts[0]);
    c.beginPath();
    c.moveTo(m0.x, m0.y);
    for (let i = 0; i < n; i++) {
      const p = pts[i], q = pts[(i + 1) % n], m = mid(p, q);
      c.quadraticCurveTo(p.x, p.y, m.x, m.y);
    }
    c.closePath();
  };

  const drawMagmaArt = (c, t) => {
    const halo = c.createRadialGradient(0, 0, 3, 0, 0, 46);
    halo.addColorStop(0, 'rgba(255,148,72,.34)');
    halo.addColorStop(1, 'rgba(255,110,50,0)');
    c.fillStyle = halo;
    c.beginPath(); c.arc(0, 0, 46, 0, TAU); c.fill();

    const pts = [];
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * TAU;
      const rad = 35.2 + Math.sin(a * 3 + 0.55) * 2.2 + Math.cos(a * 5 - 0.35) * 1.25 + Math.sin(t * 0.8 + a * 2) * 0.45;
      pts.push({ x: Math.cos(a) * rad, y: 2 + Math.sin(a) * rad * 0.94 });
    }
    smoothClosedPath(c, pts);
    const g = c.createRadialGradient(-10, -13, 2, 2, 2, 44);
    g.addColorStop(0, '#fff9c4');
    g.addColorStop(0.2, '#ffe583');
    g.addColorStop(0.46, '#ffb347');
    g.addColorStop(0.73, '#ff6b35');
    g.addColorStop(1, '#a4243c');
    c.fillStyle = g;
    c.fill();
    c.strokeStyle = 'rgba(101,22,36,.72)';
    c.lineWidth = 2;
    c.stroke();

    c.save();
    smoothClosedPath(c, pts);
    c.clip();
    const shade = c.createLinearGradient(0, -34, 12, 42);
    shade.addColorStop(0, 'rgba(255,247,190,.18)');
    shade.addColorStop(0.5, 'rgba(255,120,45,0)');
    shade.addColorStop(1, 'rgba(83,10,35,.48)');
    c.fillStyle = shade;
    c.fillRect(-50, -50, 100, 100);

    // 熔融流纹
    c.lineCap = 'round';
    const flows = [
      [-27, -5, -15, -20, 3, -22, 13, -10, 0.2],
      [-20, 13, -5, -3, 9, 9, 22, -5, 1.1],
      [-9, 23, 6, 9, 14, 16, 25, 13, 2.3]
    ];
    flows.forEach((f) => {
      const wob = Math.sin(t * 0.9 + f[8]) * 2.0;
      c.beginPath();
      c.moveTo(f[0], f[1]);
      c.bezierCurveTo(f[2], f[3] + wob, f[4], f[5] - wob, f[6], f[7]);
      c.strokeStyle = 'rgba(255,248,194,.44)';
      c.lineWidth = 2.1;
      c.stroke();
    });

    // 气泡：轻轻上下浮动
    const bubbles = [
      [-16, 5, 5.7, 0.05], [10, -13, 4.7, 0.36], [20, 10, 3.3, 0.72],
      [-4, -22, 3.0, 0.55], [-2, 17, 4.1, 0.88], [23, -4, 2.3, 0.2], [-23, -10, 2.2, 0.64]
    ];
    bubbles.forEach((b) => {
      const bx = b[0] + Math.sin(t * 0.7 + b[3] * 8) * 1.1;
      const by = b[1] + Math.sin(t * 1.15 + b[3] * TAU) * 2.1;
      const br = b[2];
      c.beginPath(); c.arc(bx, by, br, 0, TAU);
      c.fillStyle = 'rgba(255,243,187,.17)';
      c.fill();
      c.strokeStyle = 'rgba(255,250,222,.82)';
      c.lineWidth = 1.35;
      c.stroke();
      c.beginPath(); c.arc(bx - br * 0.34, by - br * 0.36, Math.max(0.8, br * 0.22), 0, TAU);
      c.fillStyle = 'rgba(255,255,246,.9)';
      c.fill();
    });
    c.restore();

    // 飞溅的火星
    const sparks = [[-32, -28, 1.6, 0.2], [30, -30, 1.35, 1.3], [35, 12, 1.15, 2.4], [-31, 24, 1.25, 3.1], [11, -39, 1.05, 4.2]];
    sparks.forEach((s) => {
      const a = 0.5 + 0.35 * Math.sin(t * 1.8 + s[3]);
      c.beginPath(); c.arc(s[0], s[1], s[2], 0, TAU);
      c.fillStyle = `rgba(255,224,145,${a})`;
      c.fill();
    });
  };

  const drawIgneousArt = (c, t) => {
    void t;
    const sil = [[-37, 10], [-32, -11], [-16, -31], [7, -36], [29, -24], [39, -4], [36, 20], [21, 34], [-4, 37], [-25, 31]];
    c.save();
    c.translate(2.2, 3.8);
    polyPath(c, sil);
    c.fillStyle = 'rgba(0,0,0,.38)';
    c.fill();
    c.restore();

    const rock = c.createLinearGradient(-26, -34, 27, 34);
    rock.addColorStop(0, '#929eaf');
    rock.addColorStop(0.34, '#657283');
    rock.addColorStop(0.68, '#3e495c');
    rock.addColorStop(1, '#1c2433');
    polyPath(c, sil);
    c.fillStyle = rock;
    c.fill();

    c.save();
    polyPath(c, sil);
    c.clip();

    // 左上受光面：凿出的斜切岩面
    c.beginPath();
    c.moveTo(-35, -8); c.lineTo(-20, -31); c.lineTo(3, -37); c.lineTo(29, -23);
    c.lineTo(13, -11); c.lineTo(-7, -8); c.lineTo(-25, 3); c.closePath();
    const top = c.createLinearGradient(-27, -32, 9, 1);
    top.addColorStop(0, 'rgba(214,225,239,.4)');
    top.addColorStop(0.62, 'rgba(164,179,199,.14)');
    top.addColorStop(1, 'rgba(130,146,169,.03)');
    c.fillStyle = top;
    c.fill();

    // 右下背光
    const low = c.createLinearGradient(-2, -5, 28, 39);
    low.addColorStop(0, 'rgba(5,9,18,0)');
    low.addColorStop(1, 'rgba(5,9,18,.48)');
    c.fillStyle = low;
    c.fillRect(-45, -45, 90, 90);

    // 花岗质 / 玄武质斑点
    IGN_SPECK.forEach((sp) => {
      c.beginPath();
      c.ellipse(sp.x, sp.y, sp.r, sp.r * sp.aspect, sp.rot, 0, TAU);
      c.fillStyle = sp.kind === 1 ? `rgba(219,228,241,${sp.a})` : `rgba(10,15,25,${sp.a})`;
      c.fill();
    });

    // 三粒较粗的斑晶
    const crystal = (x, y, s, rot, col) => {
      c.save();
      c.translate(x, y); c.rotate(rot);
      c.beginPath(); c.moveTo(0, -s * 1.15); c.lineTo(s * 0.82, -s * 0.1); c.lineTo(s * 0.34, s); c.lineTo(-s * 0.62, s * 0.5); c.lineTo(-s * 0.9, -s * 0.34); c.closePath();
      c.fillStyle = col; c.fill();
      c.restore();
    };
    crystal(-16, -13, 3.5, 0.38, 'rgba(228,237,247,.8)');
    crystal(9, 10, 3.0, -0.32, 'rgba(185,201,222,.62)');
    crystal(18, -15, 2.6, 0.68, 'rgba(238,199,187,.64)');
    crystal(-13, 19, 2.1, -0.5, 'rgba(198,214,234,.48)');

    // 裂隙：先暗槽，再在受光侧点一丝亮边
    const crack = (pts, col, lw) => {
      c.beginPath();
      pts.forEach((p, i) => { if (i === 0) c.moveTo(p[0], p[1]); else c.lineTo(p[0], p[1]); });
      c.lineJoin = 'round'; c.lineCap = 'round';
      c.strokeStyle = col; c.lineWidth = lw; c.stroke();
    };
    crack([[-23, 26], [-12, 17], [-8, 9], [-13, -1], [-3, -10], [3, -23]], 'rgba(7,12,21,.8)', 2.1);
    crack([[-21.7, 25], [-10.7, 16], [-6.7, 8.4], [-11.6, -1.6], [-1.6, -10.4], [4.4, -23.4]], 'rgba(202,220,241,.21)', 0.8);
    crack([[12, 32], [17, 22], [11, 14], [21, 8], [24, 0], [30, -5]], 'rgba(7,12,21,.78)', 1.9);
    crack([[13.2, 32.6], [18.2, 22.5], [12.4, 14.6], [22.3, 8.6], [25.3, 1]], 'rgba(201,217,238,.17)', 0.75);
    crack([[-29, -3], [-21, 3], [-18, 10], [-14, 13]], 'rgba(8,13,22,.6)', 1.4);
    c.restore();

    polyPath(c, sil);
    c.strokeStyle = 'rgba(8,13,23,.92)';
    c.lineWidth = 2.2;
    c.lineJoin = 'round';
    c.stroke();

    // 上缘矿石高光
    c.beginPath();
    c.moveTo(-31, -11); c.lineTo(-16, -29); c.lineTo(6, -34); c.lineTo(23, -26);
    c.strokeStyle = 'rgba(235,243,252,.5)';
    c.lineWidth = 1.35;
    c.lineCap = 'round'; c.lineJoin = 'round';
    c.stroke();
  };

  const drawSedimentaryArt = (c, t) => {
    void t;
    const sil = [[-39, -23], [-30, -33], [-10, -31], [9, -35], [30, -31], [39, -24], [41, 18], [33, 29], [13, 32], [-9, 35], [-31, 31], [-41, 19]];
    c.save();
    c.translate(2.2, 4);
    polyPath(c, sil);
    c.fillStyle = 'rgba(0,0,0,.38)';
    c.fill();
    c.restore();

    polyPath(c, sil);
    c.fillStyle = '#8f5c43';
    c.fill();

    c.save();
    polyPath(c, sil);
    c.clip();

    const bounds = [-50, -29, -16, -4, 9, 22, 35, 50];
    const cols = ['#8f5c43', '#e8bf80', '#c48656', '#f0d59b', '#a86649', '#dfae72', '#8f5c43'];
    const bandY = (x, m) => bounds[m] - 0.055 * x + Math.sin(x * 0.105 + m * 0.85) * 1.8 + Math.sin(x * 0.047 + m * 0.45) * 1.05;
    for (let j = 0; j < 7; j++) {
      c.beginPath();
      for (let k = 0; k <= 26; k++) {
        const x = -50 + k * 4;
        const y = bandY(x, j);
        if (k === 0) c.moveTo(x, y); else c.lineTo(x, y);
      }
      for (let k = 26; k >= 0; k--) {
        const x = -50 + k * 4;
        c.lineTo(x, bandY(x, j + 1));
      }
      c.closePath();
      c.fillStyle = cols[j];
      c.fill();
    }

    // 细薄层理：深浅相伴的波状纹
    for (let m = 1; m < 7; m++) {
      c.beginPath();
      for (let k = 0; k <= 26; k++) {
        const x = -50 + k * 4, y = bandY(x, m);
        if (k === 0) c.moveTo(x, y); else c.lineTo(x, y);
      }
      c.strokeStyle = 'rgba(62,30,19,.56)';
      c.lineWidth = 1.15;
      c.stroke();
      c.beginPath();
      for (let k = 0; k <= 26; k++) {
        const x = -50 + k * 4, y = bandY(x, m) - 1.1;
        if (k === 0) c.moveTo(x, y); else c.lineTo(x, y);
      }
      c.strokeStyle = 'rgba(255,240,203,.2)';
      c.lineWidth = 0.7;
      c.stroke();
    }

    // 层内透镜状细纹
    const lenses = [
      [-27, -23, 7, 1.4, -0.1, 'rgba(255,240,204,.3)'], [-6, -21, 6, 1.2, 0.06, 'rgba(122,78,46,.26)'],
      [17, -24, 8, 1.5, 0.05, 'rgba(255,242,208,.28)'], [30, -9, 5, 1.0, 0.1, 'rgba(94,46,29,.28)'],
      [-16, -11, 6, 1.2, -0.04, 'rgba(255,224,169,.25)'], [10, 1, 8, 1.5, 0.08, 'rgba(255,244,214,.3)'],
      [-28, 4, 4, 1.1, 0.1, 'rgba(106,64,42,.25)'], [-8, 15, 5, 1.2, 0.04, 'rgba(255,231,185,.2)'],
      [18, 15, 6, 1.2, -0.06, 'rgba(95,45,28,.26)'], [-22, 27, 6, 1.2, 0.08, 'rgba(255,237,194,.22)'],
      [4, 28, 6, 1.3, 0.02, 'rgba(96,48,30,.24)'], [26, 27, 3.5, 1.0, -0.05, 'rgba(255,238,200,.2)']
    ];
    lenses.forEach((l) => {
      c.save(); c.translate(l[0], l[1]); c.rotate(l[4]);
      c.beginPath(); c.ellipse(0, 0, l[2], l[3], 0, 0, TAU); c.fillStyle = l[5]; c.fill();
      c.restore();
    });

    // 磨圆的小砾石 / 砂粒
    const pebbles = [
      [-25, -21, 2.2, 1.1, -0.15], [13, -22, 1.7, 0.9, 0.2], [-8, -10, 2.5, 1.2, 0.1],
      [27, -9, 1.8, 0.9, -0.2], [-23, 3, 1.6, 0.8, 0], [18, 3, 2.0, 0.95, 0.15],
      [23, 15, 1.45, 0.75, -0.1], [-12, 15, 2.0, 1.0, 0.2], [4, 26, 1.7, 0.8, 0],
      [-26, 23, 1.35, 0.7, 0.1], [12, -8, 1.15, 0.65, -0.2], [-2, 2, 1.25, 0.7, 0.1]
    ];
    pebbles.forEach((p, i) => {
      c.save(); c.translate(p[0], p[1]); c.rotate(p[4]);
      c.beginPath(); c.ellipse(0, 0, p[2], p[3], 0, 0, TAU);
      c.fillStyle = i % 2 === 0 ? 'rgba(255,240,205,.55)' : 'rgba(94,50,33,.46)';
      c.fill();
      c.restore();
    });

    // 一枚小小的菊石纹：沉积岩的化石印记
    c.save();
    c.translate(8, -8.5);
    c.beginPath();
    for (let k = 0; k <= 78; k++) {
      const a = k / 78 * Math.PI * 5.2;
      const r = 0.7 + a * 0.39;
      const x = Math.cos(a) * r * 0.96, y = Math.sin(a) * r * 0.76;
      if (k === 0) c.moveTo(x, y); else c.lineTo(x, y);
    }
    c.strokeStyle = 'rgba(94,52,32,.66)';
    c.lineWidth = 1.22;
    c.lineCap = 'round';
    c.stroke();
    c.beginPath(); c.arc(0.4, 0.2, 1.05, 0, TAU); c.stroke();
    c.restore();

    // 顶部受光、底部压暗
    const sheen = c.createLinearGradient(-36, -35, 12, 8);
    sheen.addColorStop(0, 'rgba(255,247,221,.25)');
    sheen.addColorStop(0.55, 'rgba(255,240,204,0)');
    c.fillStyle = sheen;
    c.fillRect(-48, -48, 96, 96);
    const shade = c.createLinearGradient(0, 5, 10, 38);
    shade.addColorStop(0, 'rgba(58,27,18,0)');
    shade.addColorStop(1, 'rgba(58,27,18,.36)');
    c.fillStyle = shade;
    c.fillRect(-48, -48, 96, 96);
    c.restore();

    polyPath(c, sil);
    c.strokeStyle = 'rgba(63,34,23,.94)';
    c.lineWidth = 2.1;
    c.lineJoin = 'round';
    c.stroke();

    c.beginPath();
    c.moveTo(-38, -23); c.lineTo(-29, -31); c.lineTo(-10, -29); c.lineTo(9, -33); c.lineTo(27, -30);
    c.strokeStyle = 'rgba(255,239,205,.48)';
    c.lineWidth = 1.3;
    c.lineCap = 'round'; c.lineJoin = 'round';
    c.stroke();
  };

  const META_BANDS = ['#282d52', '#7b78b7', '#ead9f2', '#454a7e', '#b9a6e6', '#f0d2e3', '#343967', '#9289cf', '#212645'];
  const drawMetamorphicArt = (c, t) => {
    void t;
    const sil = [[-36, 9], [-31, -13], [-18, -30], [3, -36], [25, -28], [37, -10], [36, 14], [23, 30], [2, 36], [-19, 33], [-32, 24]];
    c.save();
    c.translate(2.2, 3.8);
    polyPath(c, sil);
    c.fillStyle = 'rgba(0,0,0,.38)';
    c.fill();
    c.restore();

    const base = c.createLinearGradient(-27, -32, 26, 34);
    base.addColorStop(0, '#676a9e');
    base.addColorStop(0.48, '#404573');
    base.addColorStop(1, '#222744');
    polyPath(c, sil);
    c.fillStyle = base;
    c.fill();

    c.save();
    polyPath(c, sil);
    c.clip();

    // 片麻状条带：从左下斜向右上的揉皱薄层
    const step = 8.2, bw = 8.85;
    for (let j = 0; j < 20; j++) {
      const c0 = -80 + j * step;
      c.beginPath();
      for (let k = 0; k <= 30; k++) {
        const x = -47 + k * 3.14;
        const y = c0 - 0.55 * x + Math.sin(x * 0.095 + c0 * 0.06) * 4.6 + Math.sin(x * 0.19 + 0.8) * 1.8;
        if (k === 0) c.moveTo(x, y); else c.lineTo(x, y);
      }
      c.strokeStyle = META_BANDS[j % META_BANDS.length];
      c.lineWidth = bw;
      c.lineCap = 'butt';
      c.lineJoin = 'round';
      c.stroke();
    }

    // 粗粒变晶：石榴子石、石英、长石的晶面
    const grains = [
      [-15, -13, 3.3, 0.25, 'rgba(250,231,247,.9)'], [10, 10, 3.7, -0.35, 'rgba(250,190,216,.88)'],
      [-2, -25, 2.25, 0.5, 'rgba(213,226,255,.82)'], [20, -6, 3.0, -0.15, 'rgba(249,208,228,.86)'],
      [-22, 14, 2.6, 0.3, 'rgba(219,235,255,.78)'], [17, 22, 2.45, 0.15, 'rgba(249,222,239,.82)'],
      [1, 0, 2.15, 0.6, 'rgba(255,241,250,.72)'], [-25, -4, 1.8, -0.2, 'rgba(255,223,236,.62)']
    ];
    grains.forEach((g) => {
      c.save();
      c.translate(g[0], g[1]); c.rotate(g[3]);
      c.beginPath();
      c.moveTo(0, -g[2] * 1.25); c.lineTo(g[2], -g[2] * 0.06); c.lineTo(g[2] * 0.32, g[2]); c.lineTo(-g[2] * 0.78, g[2] * 0.58); c.lineTo(-g[2] * 0.96, -g[2] * 0.38);
      c.closePath();
      c.fillStyle = g[4]; c.fill();
      c.beginPath();
      c.moveTo(0, -g[2] * 1.25); c.lineTo(g[2], -g[2] * 0.06); c.lineTo(0, g[2] * 0.12); c.lineTo(-g[2] * 0.65, -g[2] * 0.2); c.closePath();
      c.fillStyle = 'rgba(255,255,255,.22)'; c.fill();
      c.restore();
    });

    // 细小的暗色云母片
    const mica = [[-15, 5], [4, -12], [23, 4], [-7, 20], [12, 25], [-25, 22], [22, -20]];
    mica.forEach((m, i) => {
      c.save(); c.translate(m[0], m[1]); c.rotate(0.5 + i * 0.4);
      c.beginPath(); c.ellipse(0, 0, 1.55, 0.65, 0, 0, TAU);
      c.fillStyle = 'rgba(15,18,40,.62)'; c.fill();
      c.restore();
    });

    const light = c.createLinearGradient(-34, -34, 11, 12);
    light.addColorStop(0, 'rgba(242,228,255,.23)');
    light.addColorStop(0.58, 'rgba(242,228,255,0)');
    c.fillStyle = light;
    c.fillRect(-48, -48, 96, 96);
    const dark = c.createLinearGradient(0, 0, 28, 38);
    dark.addColorStop(0, 'rgba(6,8,24,0)');
    dark.addColorStop(1, 'rgba(6,8,24,.4)');
    c.fillStyle = dark;
    c.fillRect(-48, -48, 96, 96);
    c.restore();

    polyPath(c, sil);
    c.strokeStyle = 'rgba(14,17,41,.94)';
    c.lineWidth = 2.1;
    c.lineJoin = 'round';
    c.stroke();

    c.beginPath();
    c.moveTo(-29, -11); c.lineTo(-17, -28); c.lineTo(3, -33); c.lineTo(23, -26);
    c.strokeStyle = 'rgba(236,226,255,.5)';
    c.lineWidth = 1.35;
    c.lineCap = 'round'; c.lineJoin = 'round';
    c.stroke();
  };

  const drawRockArt = (c, kind, t) => {
    if (kind === 'magma') drawMagmaArt(c, t);
    else if (kind === 'igneous') drawIgneousArt(c, t);
    else if (kind === 'sedimentary') drawSedimentaryArt(c, t);
    else drawMetamorphicArt(c, t);
  };

  /* =========================================================
     几何 / 路径工具
     ========================================================= */
  const panelWidthFor = (w) => Math.round(Math.min(304, Math.max(284, w * 0.276)));

  const makeLayout = (w, h, compact) => {
    if (!compact) {
      const panelW = panelWidthFor(w);
      const G = w - panelW - 34;
      const s = Math.min(G / 761, h / 486);
      const cx = G / 2, cy = h / 2;
      const base = {
        magma: [29.5, -127], igneous: [-155.5, 143],
        sedimentary: [219.5, 143], metamorphic: [-15.5, 48]
      };
      const nodes = {};
      NODES.forEach((n) => {
        const b = base[n.id];
        nodes[n.id] = { x: cx + b[0] * s, y: cy + b[1] * s };
      });
      return {
        compact: false, w, h, G, panelW, s, fs: U.clamp(s, 0.86, 1.1), bs: s,
        cx, cy, rn: 43 * s, nodes, specs: GEOM_DESKTOP,
        outerCx: cx + 29.5 * s, outerCy: cy + 53 * s
      };
    }
    const sx = U.clamp(w / 356, 0.78, 1.8);
    const sy = h / 560;
    const cx = w / 2, cy = h / 2;
    const base = { magma: [0, -148], igneous: [-112, 176], sedimentary: [112, 176], metamorphic: [-10, 12] };
    const nodes = {};
    NODES.forEach((n) => {
      const b = base[n.id];
      nodes[n.id] = { x: cx + b[0] * sx, y: cy + b[1] * sy };
    });
    const rs = U.clamp(sx, 0.9, 1.12);
    return {
      compact: true, w, h, G: w, panelW: 0, s: rs, fs: 1, bs: Math.max(1, Math.min(1.42, sx)) * Math.min(1, sy),
      sx, sy, cx, cy, rn: 32 * rs, nodes, specs: GEOM_COMPACT,
      outerCx: cx, outerCy: cy + 80.67 * sy
    };
  };

  const buildScene = (L) => {
    const rn = L.rn;
    const gapStart = L.compact ? 4.2 : 5.2;
    const gapEnd = L.compact ? 5.2 : 6.4;
    const edges = EDGES.map((e, i) => {
      const S = L.nodes[e.from], T = L.nodes[e.to];
      const sx = T.x - S.x, sy = T.y - S.y;
      const len = Math.hypot(sx, sy) || 1;
      const n = { x: sy / len, y: -sx / len };
      const spec = L.specs[i];
      const bulge = spec.bulge * L.bs;
      const cp = { x: (S.x + T.x) / 2 + n.x * bulge, y: (S.y + T.y) / 2 + n.y * bulge };
      const P = (t) => {
        const u = 1 - t;
        return {
          x: u * u * S.x + 2 * u * t * cp.x + t * t * T.x,
          y: u * u * S.y + 2 * u * t * cp.y + t * t * T.y
        };
      };
      let lo = 0, hi = 0.5;
      for (let k = 0; k < 22; k++) {
        const m = (lo + hi) / 2, p = P(m);
        if (Math.hypot(p.x - S.x, p.y - S.y) < rn + gapStart) lo = m; else hi = m;
      }
      const t0 = (lo + hi) / 2;
      lo = 0.5; hi = 1;
      for (let k = 0; k < 22; k++) {
        const m = (lo + hi) / 2, p = P(m);
        if (Math.hypot(p.x - T.x, p.y - T.y) > rn + gapEnd) lo = m; else hi = m;
      }
      const t1 = (lo + hi) / 2;
      const at = (s) => P(t0 + (t1 - t0) * U.clamp(s, 0, 1));
      const anchor = P(spec.lt);
      const label = { x: anchor.x + n.x * spec.off * L.bs, y: anchor.y + n.y * spec.off * L.bs };
      // 超窄屏（约 320px 设备）再让内上弧的铭牌贴近弧心一点，给外侧弧留出呼吸缝。
      if (L.compact && L.sx < 0.88 && i === 2) { label.x -= 3.5; label.y += 2; }
      const pts = [];
      for (let k = 0; k <= 30; k++) pts.push(at(k / 30));
      const pre = P(Math.max(t0, t1 - 0.045));
      const end = P(t1);
      const angle = Math.atan2(end.y - pre.y, end.x - pre.x);
      return { i, S, T, cp, P, t0, t1, at, pts, p0: at(0), p1: end, angle, label, n };
    });
    return { L, edges };
  };

  const traceCurve = (c, g, n) => {
    c.beginPath();
    const p = g.at(0);
    c.moveTo(p.x, p.y);
    for (let k = 1; k <= n; k++) {
      const q = g.at(k / n);
      c.lineTo(q.x, q.y);
    }
  };

  /* =========================================================
     诊断 / 可访问性：最近一次绘制结果（供测试读取）
     ========================================================= */
  // 不写入任何全局业务变量；测试通过 canvas-box 上的只读快照核对几何。

  G.models_impl = G.models_impl || {};

  G.models_impl['rock-cycle'] = function (root, ctxInfo) {
    const accent = ctxInfo && ctxInfo.accent ? ctxInfo.accent : '#a78bfa';
    const styleEl = document.createElement('style');
    styleEl.textContent = STYLE;
    root.appendChild(styleEl);

    const { box, shell } = U.stageShell(root, {
      accent,
      hint: '点岩石看档案 · 点箭头看转化过程 · 切换路径追踪循环',
      hintRight: '多路径图谱 · 7 条转化'
    });
    box.dataset.rcBox = 'rock-cycle';

    /* ---------- 状态 ---------- */
    let selected = 'igneous';
    let focus = 'node';            // 'node' | 'edge'
    let edgeSelected = -1;
    let mode = 0;
    let hoverNode = null;
    let hoverEdge = -1;
    let showLabels = true;
    let showFlow = true;
    let autoPlaying = false;
    let autoStart = 0;
    let autoStep = 0;
    let autoEdge = -1;
    let compact = false;
    let ready = false;
    let rockSeg = null;
    const AUTO_STEP = 1.65;

    let nodeHits = [];
    let edgeHits = [];

    /* ---------- 画布外的说明卡与悬停提示 ---------- */
    const detail = U.el('div', 'rc2-detail rc2-below');
    detail.dataset.rcDetail = '1';
    box.insertAdjacentElement('afterend', detail);
    const tip = U.el('div', 'rc2-tip');
    box.appendChild(tip);

    const hideTip = () => tip.classList.remove('on');

    /* ---------- 绘制辅助 ---------- */
    const nodeFontSizes = (L) => {
      if (L.compact) return { cn: 15.5, en: 8.8 };
      return { cn: Math.max(15.2, 17 * L.fs), en: Math.max(9.0, 10 * L.fs) };
    };

    const drawBackground = (c, w, h, t, L) => {
      const bg = c.createLinearGradient(0, 0, w * 0.75, h);
      bg.addColorStop(0, '#09152d');
      bg.addColorStop(0.48, '#081225');
      bg.addColorStop(1, '#050912');
      c.fillStyle = bg;
      c.fillRect(0, 0, w, h);

      const rg = c.createRadialGradient(L.cx, L.cy, 8, L.cx, L.cy, Math.max(w, h) * 0.72);
      rg.addColorStop(0, 'rgba(54,86,165,.23)');
      rg.addColorStop(0.5, 'rgba(34,55,120,.09)');
      rg.addColorStop(1, 'rgba(5,9,18,0)');
      c.fillStyle = rg;
      c.fillRect(0, 0, w, h);

      const vg = c.createRadialGradient(L.cx, L.cy, Math.min(L.G || w, h) * 0.3, L.cx, L.cy, Math.max(w, h) * 0.74);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, 'rgba(1,4,12,.46)');
      c.fillStyle = vg;
      c.fillRect(0, 0, w, h);

      c.save();
      // 细微网格
      const step = L.compact ? 44 : 62;
      c.strokeStyle = 'rgba(118,158,232,.045)';
      c.lineWidth = 1;
      for (let x = (L.cx % step); x < w; x += step) {
        c.beginPath(); c.moveTo(Math.round(x) + 0.5, 0); c.lineTo(Math.round(x) + 0.5, h); c.stroke();
      }
      for (let y = (L.cy % step); y < h; y += step) {
        c.beginPath(); c.moveTo(0, Math.round(y) + 0.5); c.lineTo(w, Math.round(y) + 0.5); c.stroke();
      }

      // 轨道虚线：只作背景刻度
      const orbitR = L.compact ? Math.min(155 * L.sx, 200) : Math.min(226 * L.s, 290);
      c.save();
      c.translate(L.outerCx, L.outerCy);
      c.rotate(-0.22);
      c.strokeStyle = 'rgba(165,180,255,.065)';
      c.lineWidth = 1;
      c.setLineDash([2, 9]);
      c.beginPath(); c.ellipse(0, 0, orbitR * 1.16, orbitR * 0.94, 0, 0, TAU); c.stroke();
      c.setLineDash([1, 15]);
      c.beginPath(); c.ellipse(0, 0, orbitR * 0.92, orbitR * 0.74, 0, 0, TAU); c.stroke();
      c.restore();

      // 星点
      for (const st of STARS) {
        const x = st.x * w, y = st.y * h;
        const tw = 0.66 + 0.34 * Math.sin(t * st.sp + st.ph);
        const a = st.a * tw * (L.compact ? 0.8 : 1);
        c.beginPath(); c.arc(x, y, st.r, 0, TAU);
        c.fillStyle = st.warm ? `rgba(255,224,178,${a})` : `rgba(185,218,255,${a})`;
        c.fill();
        if (st.r > 1.35) {
          c.strokeStyle = `rgba(190,220,255,${a * 0.38})`;
          c.lineWidth = 0.7;
          c.beginPath(); c.moveTo(x - 3.2, y); c.lineTo(x + 3.2, y); c.moveTo(x, y - 3.2); c.lineTo(x, y + 3.2); c.stroke();
        }
      }
      c.restore();
    };

    const legendData = () => [
      { type: 'solid', color: C_INT, label: '内力作用' },
      { type: 'dashed', color: C_EXT, label: '外力作用' },
      { type: 'dot', color: C_MAGMA, label: '岩浆' }
    ];

    const drawLegend = (c, x, y, L, rightAlign) => {
      const fs = L.compact ? 10.4 : 11.4;
      const gapX = L.compact ? 15 : 20;
      c.save();
      c.font = `600 ${fs}px ${FONT}`;
      const items = legendData();
      const widths = items.map((it) => (it.type === 'dot' ? 12 : 24) + 6 + c.measureText(it.label).width);
      const total = widths.reduce((a, b) => a + b, 0) + gapX * (items.length - 1);
      let cx = rightAlign ? x - total : x;
      items.forEach((it, i) => {
        const cy = y;
        if (it.type === 'dot') {
          c.save();
          c.shadowColor = it.color; c.shadowBlur = 8;
          c.fillStyle = it.color;
          c.beginPath(); c.arc(cx + 5, cy, 3.7, 0, TAU); c.fill();
          c.restore();
          c.strokeStyle = 'rgba(255,244,224,.72)'; c.lineWidth = 1;
          c.beginPath(); c.arc(cx + 5, cy, 3.7, 0, TAU); c.stroke();
        } else {
          c.save();
          c.strokeStyle = it.color; c.lineWidth = 2.35; c.lineCap = 'round';
          if (it.type === 'dashed') c.setLineDash([5, 4]);
          c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + 22, cy); c.stroke();
          c.restore();
        }
        U.text(c, it.label, cx + widths[i] - c.measureText(it.label).width, cy + 0.2, {
          size: fs, weight: 600, color: 'rgba(204,220,244,.9)'
        });
        cx += widths[i] + gapX;
      });
      c.restore();
    };

    const drawHeader = (c, w, h, L) => {
      const compact = L.compact;
      const x = compact ? 16 : 28;
      const eyeY = compact ? 17 : 22;
      c.save();
      c.font = `600 ${compact ? 8.5 : 9.5}px ${MONO}`;
      c.fillStyle = 'rgba(178,162,255,.84)';
      if ('letterSpacing' in c) c.letterSpacing = compact ? '1.15px' : '1.65px';
      c.fillText(compact ? 'LITHOSPHERE · ROCK CYCLE' : 'LITHOSPHERE / ROCK CYCLE · INTERACTIVE ATLAS', x, eyeY);
      c.restore();

      U.text(c, '岩石圈物质循环', x, compact ? 39 : 47, {
        size: compact ? 20.5 : 25.5, weight: 800, color: '#f3f7ff', shadow: 12
      });
      U.text(c, compact ? '多路径 · 7 条箭头 · 内外力共驱' : '多路径 · 7 条转化箭头 · 内力与外力共同驱动', x, compact ? 58 : 69, {
        size: compact ? 10.2 : 11.8, weight: 500, color: 'rgba(164,187,224,.86)'
      });

      if (compact) drawLegend(c, 16, 77.5, L, false);
      else drawLegend(c, L.G - 8, 30, L, true);
    };

    const drawEdgeLabel = (c, e, i, g, st, L) => {
      const ks = KIND[e.kind];
      const emph = st.emph;
      if (!showLabels && !emph) return null;
      const tiny = L.compact && L.sx < 0.96;
      const fs = L.compact ? (tiny ? 10.1 : 10.5) : Math.max(11.0, 12.0 * L.fs);
      const padX = L.compact ? (tiny ? 6.5 : 8) : 11;
      const hgt = L.compact ? 21 : 25;
      c.save();
      c.font = `700 ${fs}px ${FONT}`;
      const tw = c.measureText(e.label).width;
      const bw = tw + padX * 2;
      const left = g.label.x - bw / 2, top = g.label.y - hgt / 2;
      let la = 1;
      if (!st.inMode && !emph) la = 0.2;
      if (emph) la = 1;
      else if (autoPlaying && st.inMode) la = 0.78;
      else if (focus === 'edge' && edgeSelected >= 0 && st.inMode) la = 0.48;
      if (!showLabels && !emph) la = 0;
      if (la <= 0.01) { c.restore(); return null; }

      c.globalAlpha *= la;
      c.save();
      c.shadowColor = emph ? U.rgba(ks.color, 0.62) : 'rgba(0,0,0,.42)';
      c.shadowBlur = emph ? 15 : 6;
      c.shadowOffsetY = emph ? 0 : 2;
      U.roundRect(c, left, top, bw, hgt, hgt / 2);
      if (emph) {
        const fillG = c.createLinearGradient(left, top, left, top + hgt);
        fillG.addColorStop(0, U.rgba(ks.color, 0.32));
        fillG.addColorStop(1, U.rgba(ks.color, 0.14));
        c.fillStyle = fillG;
      } else {
        c.fillStyle = 'rgba(7,15,31,.93)';
      }
      c.fill();
      c.restore();

      c.save();
      U.roundRect(c, left, top, bw, hgt, hgt / 2);
      c.strokeStyle = U.rgba(ks.color, emph ? 1 : (st.inMode ? 0.7 : 0.36));
      c.lineWidth = emph ? 1.65 : 1.05;
      if (e.kind === 'external') c.setLineDash([4, 3]);
      c.stroke();
      c.restore();

      U.text(c, e.label, g.label.x, g.label.y + 0.4, {
        size: fs, weight: 700, align: 'center', color: emph ? '#ffffff' : ks.text
      });
      c.restore();
      return { x: left, y: top, w: bw, h: hgt, alpha: la };
    };

    /* ---------- 主绘制 ---------- */
    const draw = (c, w, h, t) => {
      if (w < 2 || h < 2) return;
      c.clearRect(0, 0, w, h);
      const L = makeLayout(w, h, compact);
      const scene = buildScene(L);
      const modeObj = MODES[mode];
      const compactNow = L.compact;

      if (autoPlaying) {
        const seq = modeObj.autoSeq;
        const stp = Math.floor(Math.max(0, t - autoStart) / AUTO_STEP) % seq.length;
        if (stp !== autoStep) {
          autoStep = stp;
          autoEdge = seq[stp];
          if (ready) { syncDetail(); updateAutoUI(); }
        }
      }

      drawBackground(c, w, h, t, L);
      drawHeader(c, w, h, L);

      const activeNodes = new Set();
      if (mode !== 0) {
        modeObj.edges.forEach((i) => {
          activeNodes.add(EDGES[i].from);
          activeNodes.add(EDGES[i].to);
        });
      }

      /* ---- 箭头 ---- */
      const labelRects = [];
      const edgeStates = [];
      const drawOrder = scene.edges.map((g) => g.i).sort((a, b) => {
        const ea = (hoverEdge === a || (focus === 'edge' && edgeSelected === a) || (autoPlaying && autoEdge === a)) ? 1 : 0;
        const eb = (hoverEdge === b || (focus === 'edge' && edgeSelected === b) || (autoPlaying && autoEdge === b)) ? 1 : 0;
        return ea - eb;
      });

      drawOrder.forEach((i) => {
        const e = EDGES[i], g = scene.edges[i], ks = KIND[e.kind];
        const inMode = mode === 0 || modeObj.edges.includes(i);
        const isHover = hoverEdge === i;
        const isSel = focus === 'edge' && edgeSelected === i;
        const isAuto = autoPlaying && autoEdge === i;
        const emph = isHover || isSel || isAuto;
        const incident = focus === 'node' && !autoPlaying && (selected === e.from || selected === e.to);
        let strength = 1;
        if (!inMode && !emph) strength = 0.17;
        if (autoPlaying) strength = isAuto ? 1 : (inMode ? 0.62 : 0.1);
        else if (focus === 'edge' && edgeSelected >= 0) strength = isSel ? 1 : (inMode ? 0.5 : 0.1);
        if (isHover) strength = 1;
        const st = { inMode, isHover, isSel, isAuto, emph, incident, strength };
        edgeStates[i] = st;
        const col = ks.color;
        const lwBase = compactNow ? 2.35 * Math.min(1.08, L.s) : 2.55 * L.fs;
        const lw = (emph ? lwBase + 1.15 : (incident ? lwBase + 0.5 : lwBase));

        c.save();
        c.globalAlpha = strength;
        // 强调光晕
        if (emph) {
          c.save();
          c.strokeStyle = U.rgba(col, 0.2);
          c.lineWidth = lw + 7;
          c.lineCap = 'round';
          c.lineJoin = 'round';
          c.shadowColor = col;
          c.shadowBlur = 15;
          traceCurve(c, g, 34);
          c.stroke();
          c.restore();
        }
        // 主线
        c.save();
        c.strokeStyle = U.rgba(col, emph ? 1 : 0.9);
        c.lineWidth = lw;
        c.lineCap = 'round';
        c.lineJoin = 'round';
        if (e.kind === 'external') {
          c.setLineDash(compactNow ? [5.2, 4.1] : [7.3, 5.2]);
          c.lineDashOffset = -t * (compactNow ? 19 : 25);
        }
        traceCurve(c, g, 34);
        c.stroke();
        c.restore();

        // 箭头
        const hs = (compactNow ? 8.3 : 10.3) * (emph ? 1.1 : 1);
        c.save();
        c.translate(g.p1.x, g.p1.y);
        c.rotate(g.angle);
        c.fillStyle = U.rgba(col, 1);
        if (emph) { c.shadowColor = col; c.shadowBlur = 10; }
        c.beginPath();
        c.moveTo(1.2, 0);
        c.lineTo(-hs, hs * 0.52);
        c.lineTo(-hs * 0.74, 0);
        c.lineTo(-hs, -hs * 0.52);
        c.closePath();
        c.fill();
        c.restore();
        c.restore();

        // 流动光点
        if (showFlow && strength > 0.32) {
          const cnt = compactNow ? 2 : 3;
          const speed = (e.kind === 'external' ? 0.2 : 0.172) * (emph ? 1.12 : 1);
          const coreR = (compactNow ? 2.25 : 2.7) * (emph ? 1.24 : 1);
          const tailCol = col;
          const coreCol = e.kind === 'external' ? '#e9fdff' : '#fff1dd';
          for (let k = 0; k < cnt; k++) {
            const s0 = ((t * speed + i * 0.173 + k / cnt) % 1 + 1) % 1;
            for (let j = 2; j >= 0; j--) {
              const sj = s0 - j * 0.021;
              if (sj < 0.015 || sj > 0.985) continue;
              const q = g.at(sj);
              c.save();
              c.globalAlpha = strength * (j === 0 ? 1 : (j === 1 ? 0.36 : 0.14));
              if (j === 0) {
                c.fillStyle = coreCol;
                c.shadowColor = tailCol;
                c.shadowBlur = emph ? 15 : 9;
                c.beginPath(); c.arc(q.x, q.y, coreR, 0, TAU); c.fill();
              } else {
                c.fillStyle = tailCol;
                c.beginPath(); c.arc(q.x, q.y, coreR * (j === 1 ? 0.76 : 0.5), 0, TAU); c.fill();
              }
              c.restore();
            }
          }
        }
      });

      /* ---- 过程标签 ---- */
      drawOrder.forEach((i) => {
        const st = edgeStates[i];
        if (!st) return;
        const boxRect = drawEdgeLabel(c, EDGES[i], i, scene.edges[i], st, L);
        if (boxRect) labelRects.push(Object.assign({ i, text: EDGES[i].label, kind: EDGES[i].kind }, boxRect));
      });
      edgeHits = scene.edges.map((g) => {
        const lr = labelRects.find((r) => r.i === g.i);
        return {
          i: g.i, pts: g.pts,
          labelRect: lr ? { x: lr.x, y: lr.y, w: lr.w, h: lr.h } : null
        };
      });

      /* ---- 节点 ---- */
      nodeHits = [];
      const nodeDebug = [];
      const nf = nodeFontSizes(L);
      const rn = L.rn;
      NODES.forEach((n) => {
        const p = L.nodes[n.id];
        const isSel = focus === 'node' && selected === n.id && !autoPlaying;
        const isHov = hoverNode === n.id;
        const activePath = mode !== 0 && activeNodes.has(n.id);
        const dimmed = mode !== 0 && !activeNodes.has(n.id) && !isSel && !isHov;

        c.save();
        if (isSel || isHov || activePath) {
          const gr = rn * (isSel ? 2.25 : 1.9);
          const gl = c.createRadialGradient(p.x, p.y, rn * 0.55, p.x, p.y, gr);
          gl.addColorStop(0, U.rgba(n.color, isSel ? 0.3 : (isHov ? 0.25 : 0.14)));
          gl.addColorStop(0.56, U.rgba(n.color, isSel ? 0.11 : 0.06));
          gl.addColorStop(1, U.rgba(n.color, 0));
          c.fillStyle = gl;
          c.beginPath(); c.arc(p.x, p.y, gr, 0, TAU); c.fill();
        }

        c.translate(p.x, p.y);
        const sc = isSel ? 1.055 : (isHov ? 1.035 : 1);
        c.scale(sc, sc);
        if (dimmed) c.globalAlpha *= 0.76;

        // 底座投影
        c.save();
        c.shadowColor = 'rgba(0,0,0,.52)';
        c.shadowBlur = 14;
        c.shadowOffsetY = 6;
        c.fillStyle = 'rgba(7,13,28,.88)';
        c.beginPath(); c.arc(0, 0, rn, 0, TAU); c.fill();
        c.restore();

        // 标本底盘
        const bg = c.createRadialGradient(-rn * 0.3, -rn * 0.36, rn * 0.08, 0, 0, rn * 1.04);
        bg.addColorStop(0, U.rgba(n.color, 0.28));
        bg.addColorStop(0.55, 'rgba(14,27,53,.975)');
        bg.addColorStop(1, 'rgba(5,10,21,.995)');
        c.fillStyle = bg;
        c.beginPath(); c.arc(0, 0, rn - 0.8, 0, TAU); c.fill();

        c.save();
        c.beginPath(); c.arc(0, 0, rn - 1.7, 0, TAU); c.clip();
        const ig = c.createRadialGradient(0, 0, rn * 0.05, 0, 0, rn);
        ig.addColorStop(0, U.rgba(n.color, 0.22));
        ig.addColorStop(0.62, U.rgba(n.color, 0.065));
        ig.addColorStop(1, U.rgba(n.color, 0));
        c.fillStyle = ig;
        c.fillRect(-rn, -rn, rn * 2, rn * 2);
        c.save();
        c.scale(rn / 50, rn / 50);
        drawRockArt(c, n.icon, t);
        c.restore();
        c.restore();

        // 双圈描边
        c.lineWidth = isSel ? 2.65 : (isHov ? 2.15 : 1.45);
        c.strokeStyle = U.rgba(n.color, isSel ? 1 : (dimmed ? 0.48 : 0.72));
        c.beginPath(); c.arc(0, 0, rn - 0.8, 0, TAU); c.stroke();
        c.lineWidth = 1;
        c.strokeStyle = U.rgba(n.color, dimmed ? 0.12 : 0.24);
        c.beginPath(); c.arc(0, 0, rn - 4.6, 0, TAU); c.stroke();

        // 选中 / 悬停：外圈刻度弧
        if (isSel || isHov) {
          c.save();
          c.rotate(t * (isSel ? 0.28 : 0.14));
          c.strokeStyle = U.rgba(n.color, isSel ? 0.94 : 0.6);
          c.lineWidth = isSel ? 1.8 : 1.35;
          c.lineCap = 'round';
          c.setLineDash(isSel ? [8, 8] : [3, 7]);
          c.beginPath(); c.arc(0, 0, rn + 4.8, 0, TAU); c.stroke();
          c.restore();
        }
        c.restore();

        // 名称 + 英文名：岩浆的入流来自正下方，因此把它的铭牌放在左侧，
        // 避免“重熔再生”的箭头与文字相压；其余三类岩石的铭牌放在下方。
        const cnCol = isSel ? '#ffffff' : (isHov ? '#f7fbff' : 'rgba(230,240,255,.92)');
        const enCol = isSel ? U.rgba(n.color, 0.92) : 'rgba(157,181,220,.7)';
        const dFunnel = compactNow && n.id === 'metamorphic';
        const narrowD = dFunnel && L.sx < 0.96;
        const micro = narrowD && L.sx < 0.88;
        const fCn = narrowD ? (micro ? 14.4 : 14.8) : nf.cn;
        const fEn = dFunnel ? (micro ? 7.6 : (narrowD ? 8.0 : 8.3)) : nf.en;
        c.save();
        c.font = `800 ${fCn}px ${FONT}`;
        const cw = c.measureText(n.name).width;
        c.font = `500 ${fEn}px ${FONT}`;
        const ew = c.measureText(n.en).width;
        c.restore();
        let labelRect, titleBox, enBox;
        if (n.id === 'magma') {
          const anchorX = p.x - rn - (compactNow ? 12 : 14);
          const cnY = p.y - 6;
          const enY = p.y + 12;
          U.text(c, n.name, anchorX, cnY, {
            size: nf.cn, weight: 800, align: 'right', color: cnCol, alpha: dimmed ? 0.68 : 1
          });
          U.text(c, n.en, anchorX, enY, {
            size: nf.en, weight: 500, align: 'right', color: enCol, alpha: dimmed ? 0.55 : 1
          });
          const maxW = Math.max(cw, ew);
          labelRect = {
            x: anchorX - maxW - 8, y: cnY - nf.cn * 0.65,
            w: maxW + 16, h: (enY + nf.en * 0.65) - (cnY - nf.cn * 0.65)
          };
          titleBox = { x: anchorX - cw, y: cnY - nf.cn * 0.58, w: cw, h: nf.cn * 1.16 };
          enBox = { x: anchorX - ew, y: enY - nf.en * 0.6, w: ew, h: nf.en * 1.2 };
        } else if (dFunnel) {
          // 窄屏的变质岩位于三角形内部：把铭牌放进下方两条内弧自然张开的“漏斗”里，
          // 再用一小段竖向引线扣回标本底盘，避免弧线从文字底下穿过。
          const cnY = p.y + (micro ? 74 : 66);
          const enY = p.y + (micro ? 95 : 85);
          const labelX = p.x - (narrowD ? (micro ? Math.min(2.4, Math.max(0, (1 - L.sx) * 12)) : Math.min(4.5, Math.max(0, (1 - L.sx) * 22))) : 0);
          const tickTop = p.y + rn + 2.4;
          const tickBottom = cnY - fCn * 0.58 - 3.2;
          const tg = c.createLinearGradient(0, tickTop, 0, tickBottom);
          tg.addColorStop(0, U.rgba(n.color, 0.62));
          tg.addColorStop(1, U.rgba(n.color, 0.12));
          c.save();
          c.strokeStyle = tg;
          c.lineWidth = 1.25;
          c.lineCap = 'round';
          c.beginPath(); c.moveTo(labelX, tickTop); c.lineTo(labelX, tickBottom); c.stroke();
          c.fillStyle = U.rgba(n.color, 0.65);
          c.beginPath(); c.arc(labelX, tickBottom, 1.6, 0, TAU); c.fill();
          c.restore();
          U.text(c, n.name, labelX, cnY, {
            size: fCn, weight: 800, align: 'center', color: cnCol, alpha: dimmed ? 0.68 : 1
          });
          U.text(c, n.en, labelX, enY, {
            size: fEn, weight: 500, align: 'center', color: enCol, alpha: dimmed ? 0.55 : 1
          });
          titleBox = { x: labelX - cw / 2, y: cnY - fCn * 0.58, w: cw, h: fCn * 1.16 };
          enBox = { x: labelX - ew / 2, y: enY - fEn * 0.6, w: ew, h: fEn * 1.2 };
          const bx0 = Math.min(titleBox.x, enBox.x) - 7;
          const bx1 = Math.max(titleBox.x + titleBox.w, enBox.x + enBox.w) + 7;
          labelRect = { x: bx0, y: titleBox.y - 2, w: bx1 - bx0, h: enBox.y + enBox.h + 4 - (titleBox.y - 2) };
        } else {
          const cnY = p.y + rn + (compactNow ? 15 : 18);
          const enY = p.y + rn + (compactNow ? 27 : 32);
          U.text(c, n.name, p.x, cnY, {
            size: fCn, weight: 800, align: 'center', color: cnCol, alpha: dimmed ? 0.68 : 1
          });
          U.text(c, n.en, p.x, enY, {
            size: fEn, weight: 500, align: 'center', color: enCol, alpha: dimmed ? 0.55 : 1
          });
          const lwMax = Math.max(cw, ew) + 14;
          labelRect = {
            x: p.x - lwMax / 2, y: p.y + rn + (compactNow ? 6 : 7),
            w: lwMax, h: (compactNow ? 31 : 37)
          };
          titleBox = { x: p.x - cw / 2, y: cnY - fCn * 0.58, w: cw, h: fCn * 1.16 };
          enBox = { x: p.x - ew / 2, y: enY - fEn * 0.6, w: ew, h: fEn * 1.2 };
        }
        const hitR = rn + (compactNow ? 10 : 10);
        nodeHits.push({ id: n.id, cx: p.x, cy: p.y, r: hitR, labelBoxes: [titleBox, enBox] });
        nodeDebug.push({
          id: n.id, x: p.x, y: p.y, r: rn, title: titleBox, en: enBox
        });
      });

      box._rcDebug = {
        w, h, compact: compactNow, rn, mode: modeObj.id, focus,
        edgeSelected, autoPlaying, autoEdge, hoverEdge,
        panelW: L.panelW || 0,
        nodes: nodeDebug,
        labels: labelRects,
        curves: scene.edges.map((g) => ({ i: g.i, pts: g.pts.map((p) => [p.x, p.y]) })),
        edges: EDGES.map((e, i) => ({
          i, from: e.from, to: e.to, label: e.label, kind: e.kind,
          inMode: mode === 0 || modeObj.edges.includes(i)
        }))
      };
    };

    /* ---------- 指针 ---------- */
    const inRect = (x, y, r, pad) => !!r && x >= r.x - pad && x <= r.x + r.w + pad && y >= r.y - pad && y <= r.y + r.h + pad;

    const hitNode = (x, y) => nodeHits.find((q) =>
      Math.hypot(x - q.cx, y - q.cy) <= q.r ||
      q.labelBoxes.some((b) => inRect(x, y, b, 3))
    );

    const hitEdge = (x, y) => {
      const th = compact ? 14 : 12;
      for (const e of edgeHits) {
        if (inRect(x, y, e.labelRect, 4)) return e.i;
      }
      let best = -1, bd = th;
      for (const e of edgeHits) {
        for (const p of e.pts) {
          const d = Math.hypot(x - p.x, y - p.y);
          if (d < bd) { bd = d; best = e.i; }
        }
      }
      return best;
    };

    const showTipFor = (i, x, y) => {
      if (compact) return;
      const e = EDGES[i], ks = KIND[e.kind];
      tip.style.setProperty('--tip', ks.color);
      tip.innerHTML = `<b style="color:${ks.color}">${e.label}</b> <span style="opacity:.55">·</span> ${ks.name} <span style="opacity:.62">· ${NODE_BY_ID[e.from].name} → ${NODE_BY_ID[e.to].name}</span>`;
      tip.classList.add('on');
      const bw = box.clientWidth;
      const tw = tip.offsetWidth || 180, th = tip.offsetHeight || 28;
      const limit = bw - (box._rcDebug ? box._rcDebug.panelW : 0) - 20;
      let tx = x + 14;
      if (tx + tw > limit) tx = x - tw - 14;
      tx = Math.max(8, Math.min(tx, limit - tw));
      let ty = y - 54;
      if (ty < 8) ty = y + 22;
      tip.style.left = Math.round(tx) + 'px';
      tip.style.top = Math.round(ty) + 'px';
    };

    /* 交互函数：在控件区创建后仍然可调用（闭包） */
    function syncDetail() {
      if (!detail) return;
      let html = '', color = accent;
      if (autoPlaying && autoEdge >= 0) {
        const e = EDGES[autoEdge];
        color = KIND[e.kind].color;
        html = edgeDetailHTML(e, autoEdge);
      } else if (focus === 'edge' && edgeSelected >= 0) {
        const e = EDGES[edgeSelected];
        color = KIND[e.kind].color;
        html = edgeDetailHTML(e, edgeSelected);
      } else {
        const n = NODE_BY_ID[selected];
        color = n.color;
        html = nodeDetailHTML(n);
      }
      detail.style.setProperty('--rc-accent', color);
      detail.innerHTML = html;
    }

    function cancelAuto() {
      if (!autoPlaying) return;
      autoPlaying = false;
      autoEdge = -1;
      autoStep = 0;
      if (typeof updateAutoUI === 'function') updateAutoUI();
    }

    function selectNode(id) {
      cancelAuto();
      focus = 'node';
      selected = id;
      edgeSelected = -1;
      hideTip();
      if (rockSeg) rockSeg.select(NODE_INDEX[id]);
      if (ready) syncDetail();
    }

    function selectEdge(i) {
      cancelAuto();
      focus = 'edge';
      edgeSelected = i;
      hideTip();
      if (ready) syncDetail();
    }

    const stage = U.stage(box, draw, {
      pointer: true,
      label: '岩石圈物质循环交互图：岩浆、岩浆岩、沉积岩、变质岩四种物质，七条可点击的转化箭头，可切换循环路径并查看详情',
      onResize: (w, h) => applyResponsive(w, h),
      onPointer: (type, x, y, e, dx, dy, ev) => {
        void e; void dx; void dy;
        if (type === 'leave') {
          hoverNode = null; hoverEdge = -1; hideTip();
          box.style.cursor = 'default';
          return;
        }
        if (type === 'move') {
          if (compact) return;
          const nh = hitNode(x, y);
          hoverNode = nh ? nh.id : null;
          const eh = nh ? -1 : hitEdge(x, y);
          hoverEdge = eh;
          box.style.cursor = (nh || eh >= 0) ? 'pointer' : 'default';
          if (eh >= 0) showTipFor(eh, x, y); else hideTip();
          return;
        }
        if (type === 'down') {
          const nh = hitNode(x, y);
          if (nh) { hoverNode = null; selectNode(nh.id); return; }
          const eh = hitEdge(x, y);
          if (eh >= 0) { hoverEdge = -1; selectEdge(eh); }
        }
      }
    });
    /* ---------- 响应式 ---------- */
    function applyResponsive(w, h) {
      void h;
      const nextCompact = w < 1080;
      compact = nextCompact;
      root.classList.toggle('rc2-compact', compact);
      box.dataset.layout = compact ? 'compact' : 'wide';
      const targetH = compact ? (w < 520 ? '560px' : '540px') : '486px';
      if (box.style.height !== targetH) box.style.height = targetH;
      if (compact) {
        if (detail.parentNode !== shell || detail.previousElementSibling !== box) box.insertAdjacentElement('afterend', detail);
        detail.className = 'rc2-detail rc2-below';
        detail.removeAttribute('style');
      } else {
        if (detail.parentNode !== box) box.appendChild(detail);
        detail.className = 'rc2-detail rc2-float';
        detail.removeAttribute('style');
        detail.style.width = panelWidthFor(w) + 'px';
      }
      if (compact) { tip.classList.remove('on'); tip.style.display = 'none'; box.style.cursor = 'default'; }
      else { tip.style.display = ''; }
      if (ready) syncDetail();
    }

    /* ---------- 控件区 ---------- */
    const ctrls = U.el('div', 'controls rc2-controls');

    const pathSeg = U.segmented({
      label: '循环路径', accent,
      options: MODES.map((m) => ({ label: m.title })),
      value: 0,
      onChange: (i) => onModeChange(i)
    });
    pathSeg.el.classList.add('rc2-path');
    pathSeg.el.querySelectorAll('.seg button').forEach((b, i) => { b.dataset.rcPath = MODES[i].id; });
    ctrls.append(pathSeg.el);

    rockSeg = U.segmented({
      label: '岩石档案', accent,
      options: NODES.map((n) => ({ label: n.name })),
      value: NODE_INDEX[selected],
      onChange: (i) => selectNode(NODES[i].id)
    });
    rockSeg.el.classList.add('rc2-rock');
    rockSeg.el.querySelectorAll('.seg button').forEach((b, i) => { b.dataset.rcRock = NODES[i].id; });
    ctrls.append(rockSeg.el);

    const swWrap = U.el('div', 'rc2-switches');
    const tgLabel = U.toggle({
      label: '显示过程名称', value: showLabels, accent,
      onChange: (v) => { showLabels = v; }
    });
    tgLabel.el.querySelector('.switch').dataset.rcToggle = 'labels';
    const tgFlow = U.toggle({
      label: '显示流动光点', value: showFlow, accent,
      onChange: (v) => { showFlow = v; }
    });
    tgFlow.el.querySelector('.switch').dataset.rcToggle = 'flow';
    swWrap.append(tgLabel.el, tgFlow.el);
    ctrls.append(swWrap);

    const autoBox = U.el('div', 'rc2-auto-box');
    const autoBtn = U.el('button', 'rc2-auto-btn', '▶ 自动演示');
    autoBtn.type = 'button';
    autoBtn.dataset.rcAuto = '1';
    autoBtn.setAttribute('aria-pressed', 'false');
    const autoHint = U.el('div', 'rc2-auto-hint');
    autoBox.append(autoBtn, autoHint);
    ctrls.append(autoBox);

    autoBtn.addEventListener('click', () => {
      if (autoPlaying) {
        cancelAuto();
        hideTip();
        syncDetail();
      } else {
        autoPlaying = true;
        autoStep = 0;
        autoEdge = MODES[mode].autoSeq[0];
        autoStart = stage.time;
        hideTip();
        updateAutoUI();
        syncDetail();
      }
    });

    function onModeChange(i) {
      if (i === mode) return;
      cancelAuto();
      mode = i;
      focus = 'node';
      edgeSelected = -1;
      hideTip();
      if (ready) { updateChrome(); updateAutoUI(); syncDetail(); }
    }

    function updateAutoUI() {
      if (!autoBtn) return;
      autoBtn.classList.toggle('on', autoPlaying);
      autoBtn.textContent = autoPlaying ? '⏸ 暂停演示' : '▶ 自动演示';
      autoBtn.setAttribute('aria-pressed', String(autoPlaying));
      if (autoPlaying && autoEdge >= 0) {
        const e = EDGES[autoEdge];
        const total = MODES[mode].autoSeq.length;
        autoHint.textContent = '正在点亮 ' + (autoStep + 1) + '/' + total + ' · ' +
          NODE_BY_ID[e.from].name + ' → ' + NODE_BY_ID[e.to].name;
      } else {
        autoHint.textContent = '沿当前路径逐环点亮，观察转化顺序';
      }
    }

    shell.append(ctrls);

    /* ---------- 当前路径说明 ---------- */
    const routeBar = U.el('div', 'rc2-route-bar');
    routeBar.dataset.rcRoute = '1';
    shell.append(routeBar);

    function updateChrome() {
      const m = MODES[mode];
      routeBar.style.borderColor = U.rgba(m.color, 0.3);
      routeBar.style.background = `linear-gradient(120deg, ${U.rgba(m.color, 0.115)}, rgba(80,190,225,.035) 66%, rgba(8,14,30,0) 100%)`;
      routeBar.innerHTML = `<i class="rc2-route-dot" style="color:${m.color}"></i><div class="rc2-route-copy"><b>${m.title}</b><span class="rc2-route-badge" style="color:${m.color}">${m.badge}</span>${m.desc}</div>`;
    }

    /* ---------- 读数区：三大类岩石代表 + 内力 / 外力 ---------- */
    const ro = U.readouts([
      { key: 'igneous', label: '岩浆岩代表', value: '<span class="rc2-nowrap">花岗岩</span> · <span class="rc2-nowrap">玄武岩</span>' },
      { key: 'sedimentary', label: '沉积岩代表', value: '<span class="rc2-nowrap">砾岩</span> · <span class="rc2-nowrap">砂岩</span> · <span class="rc2-nowrap">页岩</span> · <span class="rc2-nowrap">石灰岩</span>' },
      { key: 'metamorphic', label: '变质岩代表', value: '<span class="rc2-nowrap">大理岩</span> · <span class="rc2-nowrap">板岩</span> · <span class="rc2-nowrap">石英岩</span> · <span class="rc2-nowrap">片麻岩</span>' },
      { key: 'internal', label: '内力作用', value: '<span class="rc2-nowrap">冷却凝固</span> · <span class="rc2-nowrap">变质作用</span> · <span class="rc2-nowrap">重熔再生</span>' },
      { key: 'external', label: '外力作用', value: '<span class="rc2-nowrap">风化</span> · <span class="rc2-nowrap">侵蚀</span> · <span class="rc2-nowrap">搬运</span> · <span class="rc2-nowrap">堆积</span> · <span class="rc2-nowrap">固结成岩</span>' }
    ]);
    ro.el.classList.add('rc2-readouts');
    shell.append(ro.el);

    const leg = U.legend([
      { label: '内力作用 · 橙实线', color: C_INT },
      { label: '外力作用 · 青虚线', color: C_EXT },
      { label: '岩浆 · 炽热熔融体', color: C_MAGMA }
    ]);
    leg.classList.add('rc2-legend');
    shell.append(leg);

    shell.append(U.el('div', 'model-note rc2-note',
      '<p><b>判读要点</b>　岩浆只能通过冷却凝固形成岩浆岩，不能直接变成沉积岩或变质岩；沉积岩必须由地表岩石经风化、侵蚀、搬运、堆积、固结成岩等外力作用形成；变质岩由原有岩石在地下深处经高温、高压的变质作用形成；各类岩石在地下深处经重熔再生，都能回到岩浆。</p>' +
      '<p><b>多路径循环</b>　三大类岩石之间可以相互转化，同一种岩石也能经历多次不同的循环。图中的 7 条箭头表示主要转化路径：岩浆岩既能经外力作用形成沉积岩，也能直接变质成变质岩；沉积岩既能变质，也能重熔再生；变质岩出露地表后同样能重新形成沉积岩。内力作用（岩浆活动、变质作用等，能量主要来自地球内部）与外力作用（风化、侵蚀、搬运、堆积、固结成岩，能量主要来自太阳辐射和重力等）共同驱动岩石圈物质循环。</p>'
    ));

    /* ---------- 详情卡 HTML ---------- */
    function nodeDetailHTML(n) {
      const chips = n.examples.map((x) => `<span class="rc2-chip">${x}</span>`).join('');
      return '<div class="rc2-kicker"><i class="rc2-kicker-dot"></i>' + n.kicker + '</div>' +
        '<div class="rc2-head"><div><div class="rc2-title">' + n.name + '</div><div class="rc2-en">' + n.en + '</div></div>' +
        '<span class="rc2-badge">' + n.power + '</span></div>' +
        '<p class="rc2-lead">' + n.genesis + '</p>' +
        '<div class="rc2-block"><div class="rc2-block-title">代表岩石 · REPRESENTATIVE</div>' +
        '<div class="rc2-chips">' + chips + '</div>' +
        '<p class="rc2-mini">' + n.examplesNote + '</p></div>' +
        '<div class="rc2-block"><div class="rc2-block-title">典型特征 · FEATURES</div><p>' + n.features + '</p></div>';
    }

    function edgeDetailHTML(e, idx) {
      const ks = KIND[e.kind];
      const f = NODE_BY_ID[e.from], to = NODE_BY_ID[e.to];
      return '<div class="rc2-kicker"><i class="rc2-kicker-dot"></i>转化环节 ' + U.pad2(idx + 1) + ' · ' + ks.name + '</div>' +
        '<div class="rc2-head"><div><div class="rc2-title">' + e.label + '</div><div class="rc2-en">' + e.sub + '</div></div>' +
        '<span class="rc2-badge">' + ks.name + '</span></div>' +
        '<div class="rc2-flowline"><span><i class="rc2-node-dot" style="--c:' + f.color + '"></i>' + f.name + '</span>' +
        '<span class="rc2-flow-arrow">→</span><span><i class="rc2-node-dot" style="--c:' + to.color + '"></i>' + to.name + '</span>' +
        '<span class="rc2-flow-route">' + ks.energy + '</span></div>' +
        '<div class="rc2-block"><div class="rc2-block-title">过程说明 · PROCESS</div><p>' + e.process + '</p></div>' +
        '<div class="rc2-block"><div class="rc2-block-title">能量来源 · ENERGY</div><p>' + e.energy + '</p></div>' +
        '<div class="rc2-block"><div class="rc2-block-title">判读提示 · KEY POINT</div><p>' + e.key + '</p></div>';
    }

    /* ---------- 首帧与首次响应式同步 ---------- */
    applyResponsive(stage.width || box.clientWidth || 1098, stage.height || 486);
    updateChrome();
    updateAutoUI();
    ready = true;
    syncDetail();

    return {
      destroy() {
        stage.destroy();
        if (styleEl && styleEl.parentNode) styleEl.parentNode.removeChild(styleEl);
        root.classList.remove('rc2-compact');
      }
    };
  };
})(window.GEO);

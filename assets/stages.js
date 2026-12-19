/* 「창틀」 스테이지
   좌표는 화면(가상 창 모드에서는 페이지) 크기에 대한 비율. x: 왼쪽 0 → 오른쪽 1, y: 위 0 → 아래 1.
   plat: 아래에서 통과하는 발판 (y = 윗면)
   block: 단단한 벽돌 (x, y = 왼쪽 위, w, h)
   spike: 가시 (y = 밑변, dir: 'up' 위로 솟음 / 'down' 아래로 매달림)
   key: 열쇠 (x, y = 놓인 바닥 높이)
   door: 문 (x = 가운데, y = 문턱), shy: 창이 작을 때만 열림
   spawn: 콩이 자고 있는 곳 (y = 발 높이), dir: 깨어나서 걷는 방향 */
window.CT_STAGES = [
  {
    name: '창문 너머',
    line: '콩이 화면 어딘가에서 자고 있어요. 창을 옮겨 찾아 주세요.',
    hint: '창 안에 콩이 들어오면 깨어나서 걸어요. 문 앞에 내려 주세요.',
    theme: 'morning',
    spawn: { x: 0.3, y: 0.55, dir: 1 },
    objs: [
      { t: 'plat', x1: 0.22, x2: 0.38, y: 0.55 },
      { t: 'plat', x1: 0.02, x2: 0.98, y: 0.88 },
      { t: 'door', x: 0.84, y: 0.88 }
    ]
  },
  {
    name: '들어 올리기',
    line: '문이 높은 선반 위에 있어요.',
    hint: '창을 위로 올리면 창 바닥이 콩을 들어 올려요. 나무 발판은 아래에서 통과해요.',
    theme: 'noon',
    spawn: { x: 0.18, y: 0.9, dir: 1 },
    objs: [
      { t: 'plat', x1: 0.02, x2: 0.98, y: 0.9 },
      { t: 'plat', x1: 0.36, x2: 0.5, y: 0.66 },
      { t: 'plat', x1: 0.6, x2: 0.86, y: 0.4 },
      { t: 'door', x: 0.76, y: 0.4 }
    ]
  },
  {
    name: '돌아서',
    line: '콩은 한쪽으로만 걸어요. 앞에 가시가 있어요.',
    hint: '창 벽에 부딪히면 콩이 돌아서요. 가시 앞에 창 벽을 세워 주세요.',
    theme: 'afternoon',
    spawn: { x: 0.44, y: 0.46, dir: 1 },
    objs: [
      { t: 'plat', x1: 0.1, x2: 0.76, y: 0.46 },
      { t: 'spike', x1: 0.68, x2: 0.76, y: 0.46, dir: 'up' },
      { t: 'spike', x1: 0.02, x2: 0.98, y: 0.97, dir: 'up' },
      { t: 'door', x: 0.15, y: 0.46 }
    ]
  },
  {
    name: '창 바닥 다리',
    line: '아래는 온통 가시밭이에요.',
    hint: '창 바닥은 콩에게 땅이에요. 기둥 높이에 맞춰 건너게 해 주세요.',
    theme: 'sunset',
    spawn: { x: 0.12, y: 0.6, dir: -1 },
    objs: [
      { t: 'block', x: 0.02, y: 0.48, w: 0.025, h: 0.52 },
      { t: 'block', x: 0.045, y: 0.6, w: 0.155, h: 0.4 },
      { t: 'block', x: 0.46, y: 0.74, w: 0.07, h: 0.26 },
      { t: 'block', x: 0.8, y: 0.5, w: 0.15, h: 0.5 },
      { t: 'spike', x1: 0.2, x2: 0.46, y: 0.985, dir: 'up' },
      { t: 'spike', x1: 0.53, x2: 0.8, y: 0.985, dir: 'up' },
      { t: 'door', x: 0.88, y: 0.5 }
    ]
  },
  {
    name: '열쇠 세 개',
    line: '문이 잠겼어요. 열쇠가 화면 세 군데에 흩어져 있어요.',
    hint: '콩을 창에 담은 채로 옮기면 같이 따라와요. 오른쪽 아래 지도를 보세요.',
    theme: 'dusk',
    spawn: { x: 0.48, y: 0.9, dir: 1 },
    objs: [
      { t: 'plat', x1: 0.02, x2: 0.98, y: 0.9 },
      { t: 'plat', x1: 0.05, x2: 0.22, y: 0.36 },
      { t: 'plat', x1: 0.78, x2: 0.95, y: 0.37 },
      { t: 'spike', x1: 0.6, x2: 0.7, y: 0.9, dir: 'up' },
      { t: 'key', x: 0.12, y: 0.36 },
      { t: 'key', x: 0.88, y: 0.37 },
      { t: 'key', x: 0.8, y: 0.9 },
      { t: 'door', x: 0.1, y: 0.9, keys: 3 }
    ]
  },
  {
    name: '돌담 길',
    line: '돌담은 창으로도 못 지나가요. 위로 넘거나 아래로 빠져나가요.',
    hint: '돌담 위 가시를 피해서, 넘을 땐 창을 올리고 빠질 땐 내려요.',
    theme: 'night',
    spawn: { x: 0.13, y: 0.38, dir: 1 },
    objs: [
      { t: 'plat', x1: 0.04, x2: 0.24, y: 0.38 },
      { t: 'block', x: 0.29, y: 0.44, w: 0.035, h: 0.56 },
      { t: 'block', x: 0.42, y: 0.5, w: 0.28, h: 0.035 },
      { t: 'spike', x1: 0.47, x2: 0.62, y: 0.5, dir: 'up' },
      { t: 'block', x: 0.7, y: 0.0, w: 0.035, h: 0.66 },
      { t: 'spike', x1: 0.0, x2: 0.29, y: 0.985, dir: 'up' },
      { t: 'spike', x1: 0.325, x2: 0.98, y: 0.985, dir: 'up' },
      { t: 'plat', x1: 0.79, x2: 0.96, y: 0.6 },
      { t: 'door', x: 0.88, y: 0.6 }
    ]
  },
  {
    name: '수줍은 문',
    line: '이 문은 수줍어서 방이 작을 때만 열려요.',
    hint: '열쇠를 가져온 뒤, 창을 작게 줄여서 문에 다가가세요. 발판 밑에는 가시가 매달려 있어요.',
    theme: 'moon',
    spawn: { x: 0.1, y: 0.9, dir: 1 },
    objs: [
      { t: 'plat', x1: 0.02, x2: 0.98, y: 0.9 },
      { t: 'plat', x1: 0.8, x2: 0.94, y: 0.38 },
      { t: 'key', x: 0.87, y: 0.38 },
      { t: 'plat', x1: 0.44, x2: 0.56, y: 0.52 },
      { t: 'spike', x1: 0.445, x2: 0.555, y: 0.52, dir: 'down' },
      { t: 'spike', x1: 0.3, x2: 0.38, y: 0.9, dir: 'up' },
      { t: 'door', x: 0.5, y: 0.52, keys: 1, shy: true }
    ]
  },
  {
    name: '집으로',
    line: '마지막 방이에요. 콩의 집은 오른쪽 아래에 있어요.',
    hint: '지금까지 한 걸 전부 써요. 들어 올리고, 돌려 세우고, 줄이고.',
    theme: 'dawn',
    spawn: { x: 0.1, y: 0.4, dir: 1 },
    objs: [
      { t: 'plat', x1: 0.03, x2: 0.2, y: 0.4 },
      { t: 'spike', x1: 0.0, x2: 1.0, y: 0.985, dir: 'up' },
      { t: 'block', x: 0.3, y: 0.46, w: 0.035, h: 0.54 },
      { t: 'plat', x1: 0.43, x2: 0.57, y: 0.37 },
      { t: 'key', x: 0.5, y: 0.37 },
      { t: 'spike', x1: 0.53, x2: 0.57, y: 0.37, dir: 'up' },
      { t: 'block', x: 0.65, y: 0.0, w: 0.035, h: 0.6 },
      { t: 'plat', x1: 0.76, x2: 0.96, y: 0.76 },
      { t: 'door', x: 0.87, y: 0.76, keys: 1, shy: true, home: true }
    ]
  }
];

window.CT_THEMES = {
  morning:   { sky: ['#bfe3ff', '#fff1d6'], sun: { x: 0.78, y: 0.2, r: 0.05, c: '#fff6c9' }, hills: ['#a8d5a2', '#86c08a', '#5fa46b'], stars: 0, cloud: 'rgba(255,255,255,.85)', wood: '#b9824f', stone: '#8d8a86' },
  noon:      { sky: ['#7cc4ff', '#d6f0ff'], sun: { x: 0.2, y: 0.14, r: 0.05, c: '#fffbe0' }, hills: ['#9fd88e', '#74bf6a', '#4e9e54'], stars: 0, cloud: 'rgba(255,255,255,.9)', wood: '#b47a45', stone: '#8a8782' },
  afternoon: { sky: ['#8fc7ec', '#ffe6b8'], sun: { x: 0.62, y: 0.24, r: 0.05, c: '#fff0b0' }, hills: ['#b9cf8c', '#93b06a', '#6d8f4c'], stars: 0, cloud: 'rgba(255,250,240,.85)', wood: '#a86f3c', stone: '#8c857c' },
  sunset:    { sky: ['#ff9a76', '#ffd5a0'], sun: { x: 0.35, y: 0.62, r: 0.07, c: '#ffe08a' }, hills: ['#d98a7a', '#b4676a', '#7d4a5e'], stars: 0, cloud: 'rgba(255,214,190,.8)', wood: '#8f5532', stone: '#7d6a68' },
  dusk:      { sky: ['#5b5aa8', '#f2a07b'], sun: { x: 0.55, y: 0.8, r: 0.06, c: '#ffc98a' }, hills: ['#7c6aa6', '#5c4f8a', '#3d3666'], stars: 40, cloud: 'rgba(250,200,200,.45)', wood: '#8a5a3a', stone: '#6e6880' },
  night:     { sky: ['#0f1736', '#2d3a6b'], moon: { x: 0.85, y: 0.14, r: 0.035 }, hills: ['#2c3a5e', '#22304f', '#17223b'], stars: 160, cloud: 'rgba(160,170,220,.18)', wood: '#6f4d36', stone: '#5c6275' },
  moon:      { sky: ['#0a0f26', '#1d2550'], moon: { x: 0.5, y: 0.22, r: 0.06 }, hills: ['#26305a', '#1c2547', '#121a33'], stars: 200, cloud: 'rgba(180,190,240,.14)', wood: '#6a4a35', stone: '#565c70' },
  dawn:      { sky: ['#2a3466', '#ffb58a'], sun: { x: 0.86, y: 0.86, r: 0.07, c: '#ffd59a' }, hills: ['#5f6aa0', '#47507f', '#2f365a'], stars: 70, cloud: 'rgba(255,200,180,.4)', wood: '#7e5236', stone: '#68667a' }
};

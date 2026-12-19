'use strict';
const Art = (() => {
  const make = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
  function pixels(lines, palette) {
    const c = make(Math.max(...lines.map((row) => row.length)), lines.length),
      g = c.getContext('2d');
    lines.forEach((line, y) =>
      [...line].forEach((v, x) => {
        if (palette[v]) {
          g.fillStyle = palette[v];
          g.fillRect(x, y, 1, 1);
        }
      }),
    );
    return c;
  }
  function rng(seed) {
    return () => {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
  }
  function dot(g, x, y, w, h, color) {
    g.fillStyle = color;
    g.fillRect(Math.round(x), Math.round(y), w, h);
  }
  const palette = {
    K: '#20152f',
    D: '#4f2348',
    R: '#ad334d',
    r: '#ed514e',
    O: '#ff8a62',
    H: '#ffe2b5',
    W: '#fff6df',
    N: '#33335c',
    B: '#4c5b90',
    b: '#849aca',
    C: '#92f2fb',
    P: '#a878d1',
    p: '#633c8c',
    G: '#b6ef87',
    g: '#529b73',
    d: '#274d51',
    Y: '#ffcc63',
    y: '#c88349',
  };
  const player = pixels(
    [
      '............K............',
      '...........KHK...........',
      '...........HOW...........',
      '..........KOOOK..........',
      '..........OrWrR..........',
      '......K...OrWrR...K......',
      '.....KHK..RrHrR..KHK.....',
      '.....OrR.KNNNNNK.OrR.....',
      '.....rrRKBBbbbBBKRrR.....',
      '....KrrRKBCCCCCBKRrrK....',
      '....OrrRKNCNNNCNKRrrO....',
      '...HOrrRKNNCCCNNKRrrOH...',
      '..HOrrRrRKNNNNNKRrRrrOH..',
      '.HOrrRDrOOWWWWOOOrDRrrOH.',
      'KOrRRD.KOrrHHHrrOK.DRRrOK',
      'KRRDD..KrrrOHOrRrK..DDRRK',
      'KDD....KRrRrWrRrRK....DDK',
      '.......KRRDDHDDRRK.......',
      '.......KBDK...KDBK.......',
    ],
    palette,
  );
  const grunt = pixels(
    [
      '.....KKKKKKK.....',
      '...KKyyOOOyyKK...',
      '..KyOOOHHHOOOyK..',
      '.KyOKDDDDDDDKOyK.',
      'KyOOKNNNNNNNKOyyK',
      'KyOrKNWNKNWNKrOyK',
      'KyrRKNNNNNNNKRryK',
      '.KRRKKrWWWrKKRRK.',
      '..KKDyyOOOyyDKK..',
      '....KRRRyRRRK....',
      '...KOrKKKKKrOK...',
      '..KRRK.....KRRK..',
    ],
    palette,
  );
  const weaver = pixels(
    [
      '..K....KKKKK....K..',
      '.KgK..KgGGGgK..KgK.',
      'KgGgKKgGWWWGgKKgGgK',
      'KgGgKGGdddddGGKgGgK',
      'KgKgGdgNrWrNgdGgKgK',
      'Kg.KGdgNNNNNgdGK.gK',
      'Kg..KgGdOROdGgK..gK',
      'K...KgGgdddgGgK...K',
      '...KgGKgggggKGgK...',
      '..KgGK.KKYKK.KGgK..',
      '.KgGK.........KGgK.',
      '.KddK.........KddK.',
    ],
    palette,
  );
  const elite = pixels(
    [
      '.........K.K.........',
      '...K....KpKpK....K...',
      '..KPK..KPPPPPK..KPK..',
      '.KpPKKKPWWWWWPKKKPpK.',
      'KpPWPPPPpNNNpPPPPWPpK',
      'KpPpKpKNNOrONNKpKpPpK',
      'KpPKKPKNrrrrrNKpKKPpK',
      '.KpK.KPNNrrrNNPK.KpK.',
      '..KK.KPPNNNNNPPK.KK..',
      '.....KpPWHHHWPpK.....',
      '....KppKpPPPpKppK....',
      '...KppK.KpppK.KppK...',
      '...KKK...KKK...KKK...',
    ],
    palette,
  );
  // The guardian's wide red mask and square eyes echo the unfinished original boss.
  function guardian() {
    const hull = make(75, 37),
      g = hull.getContext('2d');
    const paint = (pts, color) => {
      g.fillStyle = color;
      for (let y = 0; y < 37; y++) {
        const hits = [];
        for (let i = 0; i < pts.length; i++) {
          const [x1, y1] = pts[i],
            [x2, y2] = pts[(i + 1) % pts.length];
          if ((y1 <= y && y2 > y) || (y2 <= y && y1 > y))
            hits.push(x1 + ((y - y1) * (x2 - x1)) / (y2 - y1));
        }
        hits.sort((a, b) => a - b);
        for (let i = 0; i + 1 < hits.length; i += 2)
          g.fillRect(Math.round(hits[i]), y, Math.round(hits[i + 1]) - Math.round(hits[i]) + 1, 1);
      }
    };
    const pair = (pts, color) => {
      paint(pts, color);
      paint(
        pts.map(([x, y]) => [74 - x, y]),
        color,
      );
    };
    pair(
      [
        [2, 3],
        [16, 3],
        [23, 8],
        [33, 7],
        [36, 14],
        [30, 23],
        [20, 23],
        [15, 30],
        [8, 31],
        [3, 24],
        [0, 17],
      ],
      '#23172f',
    );
    pair(
      [
        [3, 5],
        [15, 5],
        [23, 10],
        [31, 9],
        [32, 15],
        [27, 20],
        [18, 21],
        [14, 28],
        [8, 28],
        [5, 22],
        [2, 16],
      ],
      '#a8354d',
    );
    pair(
      [
        [4, 5],
        [15, 5],
        [22, 10],
        [31, 10],
        [30, 13],
        [16, 13],
        [10, 10],
        [4, 10],
      ],
      '#f07862',
    );
    pair(
      [
        [4, 5],
        [14, 5],
        [17, 7],
        [8, 7],
        [6, 9],
        [3, 9],
      ],
      '#ffcf9c',
    );
    pair(
      [
        [5, 12],
        [15, 12],
        [20, 16],
        [16, 23],
        [12, 26],
        [7, 24],
        [4, 19],
      ],
      '#3b3046',
    );
    pair(
      [
        [6, 13],
        [13, 13],
        [16, 15],
        [15, 19],
        [6, 19],
      ],
      '#62708a',
    );
    for (const x of [7, 64]) {
      dot(g, x, 15, 4, 2, '#9bf1ed');
      dot(g, x, 19, 4, 8, '#2c2739');
      dot(g, x, 24, 4, 2, '#918da0');
      dot(g, x, 26, 4, 2, '#ffbf90');
    }
    pair(
      [
        [17, 7],
        [22, 8],
        [28, 7],
        [30, 10],
        [22, 13],
        [18, 12],
      ],
      '#d7494d',
    );
    for (let n = 0; n < 3; n++) for (const x of [18 + n * 3, 54 - n * 3]) dot(g, x, 10, 1, 3, '#ffb890');
    paint(
      [
        [21, 8],
        [27, 4],
        [31, 3],
        [33, 0],
        [42, 0],
        [44, 3],
        [50, 4],
        [55, 9],
        [53, 22],
        [48, 29],
        [43, 31],
        [41, 35],
        [34, 35],
        [31, 31],
        [26, 28],
        [22, 20],
      ],
      '#2a1a31',
    );
    paint(
      [
        [23, 8],
        [30, 5],
        [34, 2],
        [41, 2],
        [45, 5],
        [50, 6],
        [52, 9],
        [50, 21],
        [46, 27],
        [41, 29],
        [39, 32],
        [35, 32],
        [31, 28],
        [27, 26],
        [24, 19],
      ],
      '#aa3547',
    );
    paint(
      [
        [24, 8],
        [31, 5],
        [44, 5],
        [51, 8],
        [49, 12],
        [43, 11],
        [37, 14],
        [31, 11],
        [25, 12],
      ],
      '#f45e53',
    );
    paint(
      [
        [26, 7],
        [32, 5],
        [43, 5],
        [48, 7],
        [44, 8],
        [32, 7],
        [26, 9],
      ],
      '#ffa57a',
    );
    paint(
      [
        [25, 12],
        [30, 11],
        [37, 14],
        [44, 11],
        [50, 12],
        [48, 22],
        [42, 26],
        [33, 26],
        [27, 22],
      ],
      '#242338',
    );
    paint(
      [
        [26, 13],
        [31, 13],
        [36, 16],
        [35, 18],
        [29, 16],
      ],
      '#fbebcb',
    );
    paint(
      [
        [48, 13],
        [43, 13],
        [38, 16],
        [39, 18],
        [45, 16],
      ],
      '#fbebcb',
    );
    for (const x of [30, 42]) dot(g, x, 16, 3, 2, '#fa8787');
    dot(g, 33, 21, 9, 1, '#ef8473');
    dot(g, 31, 20, 2, 1, '#ef8473');
    dot(g, 42, 20, 2, 1, '#ef8473');
    for (let i = 0; i < 3; i++) dot(g, 33 + i, 27 + i, 9 - 2 * i, 1, '#ffaf78');
    return hull;
  }
  const boss = guardian();
  const sprites = { player, grunt, weaver, elite, boss };
  const brand = pixels(
    [
      '......LLL......',
      '.......LLL.....',
      '.....LLLLLL....',
      '....LLKLLKLL...',
      '...LLLLLLLLLL..',
      '..LLLLLLLLLLLL.',
      '.LLLLLLLLLLLLLL',
      'LLL...LLLL...LL',
      'LL....LLLL....L',
      '....LLL..LLL...',
      '...LLL....LLL..',
    ],
    { L: '#c4fa69', K: '#374325' },
  );
  const cup = pixels(
    [
      '......wwwwwwwwww......',
      '..yyyyyYYYYYYYYyyyyy..',
      '..yYYyYWWWYYYYYyYYWy..',
      '..y..yYWWYYYYYYy..yy..',
      '..yy.yYWYYYYYYoy.yy..',
      '...yyyYYYYYYYoooyyy...',
      '.....yyYYYYYYooyy.....',
      '......yyYYYYooyy......',
      '.......yyYYooyy.......',
      '.........yyyy.........',
      '.........yYYy.........',
      '........yYWWYy........',
      '......yyyYYYYyyy......',
      '.....yWWWWYYYYYoy.....',
      '.....yyyyyyyyyyyy.....',
    ],
    { w: '#ffe7a2', y: '#ae743b', Y: '#f6c452', W: '#fff2b0', o: '#df9b3b' },
  );
  const glyphs = {
    T: ['111111', '111111', '001100', '001100', '001100', '001100', '001100', '001100'],
    R: ['111110', '110011', '110011', '111110', '111100', '110110', '110011', '110011'],
    A: ['011110', '110011', '110011', '110011', '111111', '110011', '110011', '110011'],
    N: ['110011', '111011', '111011', '111111', '110111', '110111', '110011', '110011'],
    S: ['011111', '110000', '110000', '011110', '000011', '000011', '110011', '011110'],
    O: ['011110', '110011', '110011', '110011', '110011', '110011', '110011', '011110'],
    C: ['011111', '110011', '110000', '110000', '110000', '110000', '110011', '011110'],
    K: ['110011', '110110', '111100', '111000', '111100', '110110', '110011', '110011'],
  };
  function title(c) {
    c.width = 63;
    c.height = 10;
    const g = c.getContext('2d');
    for (const [ox, oy, col] of [
      [1, 2, '#574081'],
      [0, 1, '#ad91dc'],
      [0, 0, '#fbf5ff'],
    ]) {
      [...'TRANSOCKS'].forEach((ch, i) =>
        glyphs[ch].forEach((row, y) =>
          [...row].forEach((v, x) => {
            if (v === '1') dot(g, i * 7 + x + ox, y + oy, 1, 1, col);
          }),
        ),
      );
    }
  }
  function orbit(g, cx, cy, rx, ry, tilt, color, front) {
    const end = front ? Math.PI : Math.PI * 2,
      start = front ? 0 : Math.PI;
    for (let t = start; t < end; t += 0.018) {
      const x = rx * Math.cos(t),
        y = ry * Math.sin(t);
      dot(
        g,
        cx + x * Math.cos(tilt) - y * Math.sin(tilt),
        cy + x * Math.sin(tilt) + y * Math.cos(tilt),
        1,
        1,
        color,
      );
    }
  }
  function planet(g, x, y, r, colors, seed, ring) {
    const random = rng(seed);
    if (ring) orbit(g, x, y, r * 1.68, r * 0.33, -0.31, colors[2], false);
    for (let j = -r; j <= r; j++) {
      const half = Math.sqrt(r * r - j * j);
      for (let i = Math.ceil(-half); i <= half; i++) {
        const light =
          0.55 -
          (i * 0.48 + j * 0.5) / r +
          0.13 * Math.sin(j * 0.55 + Math.sin((i / r) * 3)) +
          0.09 * (random() - 0.5);
        const col = Math.max(0, Math.min(colors.length - 1, Math.floor(light * colors.length)));
        dot(g, x + i, y + j, 1, 1, colors[col]);
      }
    }
    if (ring) orbit(g, x, y, r * 1.68, r * 0.33, -0.31, colors[colors.length - 1], true);
  }
  function rock(g, x, y, r, seed) {
    const rnd = rng(seed),
      tones = ['#49313e', '#785144', '#a77452', '#dfab72', '#ffdb9d'];
    for (let j = -r; j <= r; j++)
      for (let i = -r; i <= r; i++) {
        const a = Math.atan2(j, i),
          edge = r * (0.87 + 0.09 * Math.sin(a * 3 + seed) + 0.09 * Math.cos(a * 5));
        if (i * i + j * j > edge * edge) continue;
        const shade = 2.3 - ((i + j) / r) * 1.6 + rnd() * 0.9 - 0.6 * Math.sin(i + Math.floor(j / 2));
        dot(g, x + i, y + j, 1, 1, tones[Math.min(4, Math.max(0, shade | 0))]);
      }
  }
  function iconArt(c, type) {
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = false;
    if (type === 'title') {
      title(c);
      return;
    }
    if (type === 'planet')
      planet(g, 16, 12, 8, ['#492f63', '#71529b', '#aa80ce', '#d7b5f1', '#f0d8ff'], 53, true);
    if (type === 'rocks') {
      rock(g, 12, 12, 8, 7);
      rock(g, 24, 6, 4, 33);
      rock(g, 24, 19, 3, 4);
      dot(g, 4, 5, 2, 1, '#bda27e');
    }
    if (type === 'fort') {
      g.drawImage(boss, 0, 5, 32, 15);
      dot(g, 8, 19, 2, 2, '#ab6393');
      dot(g, 23, 19, 2, 2, '#ab6393');
    }
    if (type === 'cup') {
      g.drawImage(cup, 2, 4, 26, 20);
      dot(g, 1, 3, 1, 3, '#f7e1a6');
      dot(g, 0, 4, 3, 1, '#f7e1a6');
      dot(g, 27, 9, 2, 2, '#d8ab6d');
    }
    if (type === 'brand') {
      g.drawImage(brand, 2, 2, 30, 22);
      dot(g, 0, 1, 3, 3, '#c4fa69');
      dot(g, 28, 24, 3, 3, '#c4fa69');
    }
  }
  const atlas = document.getElementById('sector-art');
  document.documentElement.style.setProperty('--sector-atlas', 'url("' + atlas.src + '")');
  const ready = atlas.decode().catch(() => {});
  const stone = make(25, 25);
  rock(stone.getContext('2d'), 12, 12, 12, 34);
  sprites.rock = stone;
  function background(w, h, sector) {
    const c = make(w, h),
      g = c.getContext('2d');
    g.fillStyle = ['#201732', '#2b2030', '#301a2c'][sector];
    g.fillRect(0, 0, w, h);
    if (!atlas.naturalWidth) return c;
    const panelH = atlas.naturalHeight / 3,
      scale = Math.max(w / atlas.naturalWidth, h / panelH);
    const sw = w / scale,
      sh = h / scale,
      offset = [0.72, 0.3, 0.52][sector];
    g.drawImage(
      atlas,
      (atlas.naturalWidth - sw) * offset,
      sector * panelH + (panelH - sh) * 0.6,
      sw,
      sh,
      0,
      0,
      w,
      h,
    );
    g.fillStyle = 'rgba(12,10,29,.19)';
    g.fillRect(0, 0, w, h);
    return c;
  }
  document.querySelectorAll('[data-pixel]').forEach((c) => iconArt(c, c.dataset.pixel));
  return { sprites, background, ready };
})();

export function ballpark(canvas: HTMLCanvasElement, club?: string) {
  const g = canvas.getContext("2d")!;
  let seed = 24;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  function rect(x: number, y: number, w: number, h: number, c: string) {
    g.fillStyle = c;
    g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }
  const ink = "#102c57",
    white = "#fffef4",
    sun = "#ffce45";
  const home = !club;
  const width = home ? 473 : 400;
  if (home) {
    g.setTransform(1, 0, 0, 1, -73, 104);
    const sky = g.createLinearGradient(0, -104, 0, 38);
    sky.addColorStop(0, "#2163c7");
    sky.addColorStop(0.65, "#77c9f7");
    sky.addColorStop(1, "#fff2c6");
    g.fillStyle = sky;
    g.fillRect(73, -104, 400, 150);
  } else {
    ["#4894e1", "#56a7ec", "#69b9f4", "#84cefa", "#a6e2ff"].forEach((c, i) =>
      rect(0, i * 9, 400, 10, c),
    );
  }
  const clouds = home
    ? [
        [60, -64, 80],
        [103, -78, 33],
        [409, -70, 76],
        [386, -50, 38],
        [65, -17, 108],
        [141, -10, 42],
        [375, -8, 90],
        [395, -20, 56],
        [126, 8, 85],
        [315, 10, 83],
      ]
    : [
        [15, 10, 39],
        [87, 22, 40],
        [139, 5, 27],
        [206, 13, 34],
        [265, 4, 16],
        [325, 11, 53],
        [370, 3, 15],
        [280, 21, 31],
      ];
  for (const [x, y, w] of clouds) {
    for (let j = 0; j < w; j++) {
      const h = Math.floor(
        ((Math.sin((j / w) * Math.PI) ** 2 * 6 +
          rand() * 2 +
          Math.sin(j * 0.55) * (home ? 0.6 : 1.6)) *
          w) /
          35,
      );
      rect(x + j, y + 8 - h, 1, h + 1, white);
      rect(x + j, y + 8, 1, 1 + rand(), "#c9efff");
    }
  }
  for (let x = 0; x < width; x += 2) {
    const h = 7 + 3 * Math.sin(x * 0.08) + 2 * Math.sin(x * 0.23) + rand() * 2;
    rect(x, 39 - h, 2, h + 1, "#5898c5");
  }
  for (let x = 0; x < width;) {
    const w = 4 + Math.floor(rand() * 9),
      h = Math.round(3 + rand() * 15 + (!home && x > 220 && x < 260 ? 6 : 0));
    rect(x, 40 - h, w, h, "#376697");
    rect(x, 40 - h, w * 0.65, h, "#679ac1");
    if (rand() < 0.25) rect(x + 2, 35 - h, 1, 6, ink);
    for (let y = 42 - h; y < 40; y += 3)
      for (let k = 1; k < w - 1; k += 3)
        if (rand() < 0.7) rect(x + k, y, 1, 1, "#b8e3f6");
    x += w + 1;
  }
  for (const x of home ? [110, 163, 383, 436] : [45, 128, 195, 338, 391]) {
    if (home) {
      const top = Math.abs(x - 273) > 120 ? -18 : 0;
      rect(x - 1, top, 3, 42 - top, ink);
      rect(x - 5, top + 11, 11, 2, ink);
      rect(x - 11, top - 1, 23, 11, ink);
      for (let i = -9; i <= 9; i += 3)
        for (let j = 1; j <= 7; j += 3)
          rect(x + i, top + j, 2, 2, j === 7 ? "#ffe295" : white);
      continue;
    }
    rect(x, 15, 2, 32, ink);
    rect(x - 3, 24, 8, 1, ink);
    rect(x - 8, 9, 18, 9, ink);
    for (let i = -7; i < 9; i += 3)
      for (let j = 10; j < 18; j += 3)
        rect(x + i, j, 2, 2, j === 10 ? white : "#fff1b5");
  }
  for (let x = 0; x < width; x++) {
    const rise = Math.floor(Math.min(1, Math.abs(x - 273) / 113) ** 2 * 14),
      y = 39 - rise;
    rect(x, y, 1, 55 - y, ink);
    rect(x, y, 1, 1, white);
    for (let j = y + 3; j < 50; j++) {
      if (j === y + 7 || j === y + 8 || j === y + 9 || x % 19 === 0) continue;
      const c = [
        "#3b6a99",
        "#82b9d4",
        "#224a7b",
        "#255492",
        "#fa7353",
        "#ffd979",
        "#fcf6db",
      ];
      rect(x, j, 1, 1, c[Math.floor(rand() * 7)]);
    }
  }
  for (let x = home ? 84 : 165; x < width; x += 27) {
    const y = 39 - Math.floor(Math.min(1, Math.abs(x - 273) / 113) ** 2 * 14);
    rect(x, y - 7, 1, 7, ink);
    rect(x + 1, y - 7, 5, 2, x % 2 ? sun : "#ff5b40");
    rect(x + 5, y - 6, 3, 1, white);
  }
  rect(251, 25, 45, 23, ink);
  rect(253, 27, 41, 19, "#426891");
  rect(254, 28, 39, 17, "#092849");
  const scoreboardFont5x7 = [
    [14, 17, 17, 31, 17, 17, 17],
    [30, 17, 17, 30, 17, 17, 30],
    [15, 16, 16, 16, 16, 16, 15],
    [30, 17, 17, 17, 17, 17, 30],
    [31, 16, 16, 30, 16, 16, 31],
    [31, 16, 16, 30, 16, 16, 16],
    [15, 16, 16, 23, 17, 17, 15],
    [17, 17, 17, 31, 17, 17, 17],
    [31, 4, 4, 4, 4, 4, 31],
    [7, 2, 2, 2, 2, 18, 12],
    [17, 18, 20, 24, 20, 18, 17],
    [16, 16, 16, 16, 16, 16, 31],
    [17, 27, 21, 21, 17, 17, 17],
    [17, 25, 25, 21, 19, 19, 17],
    [14, 17, 17, 17, 17, 17, 14],
    [30, 17, 17, 30, 16, 16, 16],
    [14, 17, 17, 17, 21, 18, 13],
    [30, 17, 17, 30, 20, 18, 17],
    [15, 16, 16, 14, 1, 1, 30],
    [31, 4, 4, 4, 4, 4, 4],
    [17, 17, 17, 17, 17, 17, 14],
    [17, 17, 17, 17, 17, 10, 4],
    [17, 17, 17, 21, 21, 21, 10],
    [17, 17, 10, 4, 10, 17, 17],
    [17, 17, 10, 4, 4, 4, 4],
    [31, 1, 2, 4, 8, 16, 31],
  ];
  [...(club ?? "ERA")].forEach((ch, j) =>
    scoreboardFont5x7[ch.charCodeAt(0) - "A".charCodeAt(0)].forEach(
      (bits, y) => {
        for (let i = 0; i < 5; i++)
          if (bits & (16 >> i)) rect(262 + j * 9 + i, 31 + y, 1, 1, white);
      },
    ),
  );
  for (let i = 0; i < 9; i++) rect(257 + i * 4, 42, 3, 1, sun);
  rect(0, 50, width, 5, "#10505d");
  rect(0, 50, width, 1, sun);
  for (let x = 0; x < width; x += 10) rect(x, 51, 1, 4, "#143e55");
  rect(0, 55, width, 2, "#b87945");
  for (let y = 57; y < 96; y++) {
    for (let x = 0; x < width; x++) {
      const a = Math.abs(x - 273),
        b = y - 76;
      let c =
        Math.floor((x - 273) / (12 + (y - 57) * 0.55)) % 2
          ? "#43a965"
          : "#53b96a";
      if ((a / 54) ** 2 + ((y - 78) / 19) ** 2 < 1 && a < (91 - y) * 2.6 + 4)
        c = "#ce7948";
      if (a + Math.abs(b) * 2.6 < 31) c = "#4ea660";
      if (Math.abs(a - (90 - y) * 2.6) < 4 && y < 92) c = "#e89b57";
      if (
        Math.abs(a - (90 - y) * 2.6) < 1.5 ||
        (Math.abs(a - (91 - y) * 3.1) < 1 && y > 90)
      )
        c = white;
      rect(x, y, 1, 1, c);
    }
  }
  for (const [x, y, w, h] of [
    [273, 76, 10, 3],
    [273, 90, 9, 4],
    [237, 76, 6, 2],
    [309, 76, 6, 2],
    [273, 62, 5, 2],
  ]) {
    for (let j = -h; j <= h; j++) {
      const a = w * Math.sqrt(1 - (j / h) ** 2);
      rect(x - a, y + j, 2 * a + 1, 1, "#e79859");
    }
    rect(x - 2, y, 5, 1, white);
    rect(x - 1, y + 1, 3, 1, white);
  }
}

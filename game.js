(() => {
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const scoreEl = document.getElementById("score");
  const livesEl = document.getElementById("lives");
  const msgEl = document.getElementById("msg");

  const CELL = 20;
  const COLS = 31;

  const TILE = {
    WALL: 1,
    DOT: 2,
    EMPTY: 0,
    POWER: 3,
    GATE: 4,
    GHOST_HOME: 5,
  };

  /** @type {number[][]} */
  let grid = [];
  let dotsLeft = 0;

  const mazeStrings = [
    "WWWWWWWWWWWWWWWWWWWWWWWWWWWWW",
    "WooooooooooooWWoooooooooooooW",
    "WoWWoWWWWWWWoWWoWWWWWWWoWWWoW",
    "WPWWoWWWWWWWoWWoWWWWWWWoWPWoW",
    "WoooooooooooooooooooooooooooooW",
    "WoWWoWWoWWWWWWWWWWWWoWWoWWWoW",
    "WooooWWooooWWooooWWooooWWoooW",
    "WWWWoWWWWWWWoWWoWWWWWWWoWWWWW",
    "WWWWoWWWWWWWoWWoWWWWWWWoWWWWW",
    "WWWWoWWoooooooooooooooooWWWWW",
    "oooooWWoWWWWGGGGWWWWoWWoooooo",
    "WWWWWWWoWWGGGGGGGGWWoWWWWWWWW",
    "WWWWWWWoWWGGGGGGGGWWoWWWWWWWW",
    "oooooWWoWWWWGGGGWWWWoWWoooooo",
    "WWWWoWWoooooooooooooooooWWWWW",
    "WWWWoWWoWWWWWWWWWWWWoWWoWWWWW",
    "WWWWoWWoWWWWWWWWWWWWoWWoWWWWW",
    "WooooooooooooWWoooooooooooooW",
    "WoWWoWWWWWWWoWWoWWWWWWWoWWWoW",
    "WooWWoooooooooooooooooooooWWoWW",
    "WWoWWoWWoWWWWWWWWWWoWWoWWoWWW",
    "WooooWWooooWWooooWWooooWWoooW",
    "WoWWWWWWWWWWWoWWoWWWWWWWWWWoW",
    "WoooooooooooooooooooooooooooooW",
    "WWWWWWWWWWWWWWWWWWWWWWWWWWWWW",
  ];

  function parseMaze() {
    grid = mazeStrings.map((row, y) =>
      row.split("").map((ch, x) => {
        if (ch === "W") return TILE.WALL;
        if (ch === "o") return TILE.DOT;
        if (ch === "P") return TILE.POWER;
        if (ch === "G") return TILE.GHOST_HOME;
        return TILE.EMPTY;
      })
    );
    dotsLeft = 0;
    for (let y = 0; y < grid.length; y++) {
      for (let x = 0; x < grid[y].length; x++) {
        if (grid[y][x] === TILE.DOT || grid[y][x] === TILE.POWER) dotsLeft++;
      }
    }
  }

  const DIRS = {
    up: { x: 0, y: -1 },
    down: { x: 0, y: 1 },
    left: { x: -1, y: 0 },
    right: { x: 1, y: 0 },
  };

  let pac = {
    x: 15 * CELL + CELL / 2,
    y: 22 * CELL + CELL / 2,
    dir: DIRS.left,
    nextDir: DIRS.left,
    speed: 2.1,
    mouth: 0,
  };

  const ghostColors = ["#ff6b6b", "#4ecdc4", "#a66cff", "#ffb347"];
  /** @type {{ x:number; y:number; dir:{x:number;y:number}; speed:number; color:string; frightened:number; eaten:boolean; scatter:boolean }[]} */
  let ghosts = [];

  function resetGhosts() {
    const gx = 15 * CELL + CELL / 2;
    const gy = 11 * CELL + CELL / 2;
    ghosts = ghostColors.map((color, i) => ({
      x: gx + (i - 1.5) * CELL * 0.35,
      y: gy,
      dir: i % 2 === 0 ? DIRS.left : DIRS.right,
      speed: 1.65,
      color,
      frightened: 0,
      eaten: false,
      scatter: false,
    }));
  }

  let score = 0;
  let lives = 3;
  let powerTimer = 0;
  let gameOver = false;
  let won = false;
  let freezeUntil = 0;

  function worldToGrid(x, y) {
    return { gx: Math.floor(x / CELL), gy: Math.floor(y / CELL) };
  }

  function isWall(gx, gy) {
    if (gy < 0 || gy >= grid.length) return false;
    if (gx < 0 || gx >= grid[0].length) return false;
    return grid[gy][gx] === TILE.WALL;
  }

  function tunnelX(x) {
    if (x < -CELL / 2) return COLS * CELL + CELL / 2;
    if (x > COLS * CELL + CELL / 2) return -CELL / 2;
    return x;
  }

  function isTunnelRow(gy) {
    if (gy < 0 || gy >= grid.length) return false;
    const row = grid[gy];
    return row[0] !== TILE.WALL && row[row.length - 1] !== TILE.WALL;
  }

  function canEnter(gx, gy, dir) {
    const nx = gx + dir.x;
    const ny = gy + dir.y;
    if (ny < 0 || ny >= grid.length) return false;
    if (nx < 0 || nx >= grid[0].length) {
      return isTunnelRow(gy) && dir.y === 0;
    }
    return !isWall(nx, ny);
  }

  function alignToCenter(axis, dir) {
    const center = Math.floor(axis / CELL) * CELL + CELL / 2;
    return Math.abs(axis - center) < pac.speed;
  }

  function tryTurn(entity, useNext = false) {
    const dir = useNext ? entity.nextDir || entity.dir : entity.dir;
    const { gx, gy } = worldToGrid(entity.x, entity.y);
    const cx = gx * CELL + CELL / 2;
    const cy = gy * CELL + CELL / 2;
    if (dir.x !== 0 && alignToCenter(entity.y, dir)) {
      entity.y = cy;
      if (canEnter(gx, gy, dir)) {
        entity.dir = dir;
        if (useNext) entity.nextDir = dir;
        return true;
      }
    }
    if (dir.y !== 0 && alignToCenter(entity.x, dir)) {
      entity.x = cx;
      if (canEnter(gx, gy, dir)) {
        entity.dir = dir;
        if (useNext) entity.nextDir = dir;
        return true;
      }
    }
    return false;
  }

  function moveEntity(entity, speedMul = 1) {
    const sp = entity.speed * speedMul;
    const nx = entity.x + entity.dir.x * sp;
    const ny = entity.y + entity.dir.y * sp;

    const corners = [
      { x: nx - 6, y: ny - 6 },
      { x: nx + 6, y: ny - 6 },
      { x: nx - 6, y: ny + 6 },
      { x: nx + 6, y: ny + 6 },
    ];

    let hitX = false;
    let hitY = false;
    for (const c of corners) {
      let cx = c.x;
      const cy = c.y;
      cx = tunnelX(cx);
      const g = worldToGrid(cx, cy);
      if (isWall(g.gx, g.gy)) {
        if (entity.dir.x !== 0) hitX = true;
        if (entity.dir.y !== 0) hitY = true;
      }
    }

    if (!hitX) entity.x = tunnelX(nx);
    if (!hitY) entity.y = ny;
  }

  function eatAt(px, py) {
    const g = worldToGrid(px, py);
    if (g.gy < 0 || g.gy >= grid.length || g.gx < 0 || g.gx >= grid[0].length) return;
    const t = grid[g.gy][g.gx];
    if (t === TILE.DOT) {
      grid[g.gy][g.gx] = TILE.EMPTY;
      score += 10;
      dotsLeft--;
      scoreEl.textContent = String(score);
    } else if (t === TILE.POWER) {
      grid[g.gy][g.gx] = TILE.EMPTY;
      score += 50;
      dotsLeft--;
      powerTimer = 6.5;
      ghosts.forEach((gh) => {
        if (!gh.eaten) {
          gh.frightened = powerTimer;
          gh.dir = { x: -gh.dir.x, y: -gh.dir.y };
        }
      });
      scoreEl.textContent = String(score);
    }
  }

  function ghostPickDir(g) {
    const { gx, gy } = worldToGrid(g.x, g.y);
    const opts = [];
    for (const d of [DIRS.up, DIRS.down, DIRS.left, DIRS.right]) {
      if (d.x === -g.dir.x && d.y === -g.dir.y) continue;
      if (canEnter(gx, gy, d)) opts.push(d);
    }
    if (opts.length === 0) {
      g.dir = { x: -g.dir.x, y: -g.dir.y };
      return;
    }

    if (g.frightened > 0 && !g.eaten) {
      g.dir = opts[Math.floor(Math.random() * opts.length)];
      return;
    }

    let targetX = pac.x;
    let targetY = pac.y;
    if (g.eaten) {
      targetX = 15 * CELL + CELL / 2;
      targetY = 11 * CELL + CELL / 2;
    }

    let best = opts[0];
    let bestDist = Infinity;
    for (const d of opts) {
      const tx = g.x + d.x * CELL;
      const ty = g.y + d.y * CELL;
      const dist = (tx - targetX) ** 2 + (ty - targetY) ** 2;
      if (dist < bestDist) {
        bestDist = dist;
        best = d;
      }
    }
    g.dir = best;
  }

  function ghostAtIntersection(g) {
    const cx = Math.floor(g.x / CELL) * CELL + CELL / 2;
    const cy = Math.floor(g.y / CELL) * CELL + CELL / 2;
    return Math.abs(g.x - cx) < g.speed && Math.abs(g.y - cy) < g.speed;
  }

  function tickGhosts(dt) {
    ghosts.forEach((g) => {
      if (g.frightened > 0) g.frightened -= dt;
      if (powerTimer > 0) powerTimer -= dt;

      if (g.eaten) {
        const hx = 15 * CELL + CELL / 2;
        const hy = 11 * CELL + CELL / 2;
        if ((g.x - hx) ** 2 + (g.y - hy) ** 2 < 8 ** 2) {
          g.eaten = false;
          g.frightened = 0;
          g.speed = 1.65;
        }
      }

      if (ghostAtIntersection(g)) {
        ghostPickDir(g);
      }
      const sp = g.frightened > 0 && !g.eaten ? 0.85 : g.eaten ? 2.4 : 1;
      moveEntity(g, sp);
    });
  }

  function collidePacGhosts() {
    for (const g of ghosts) {
      const d = (pac.x - g.x) ** 2 + (pac.y - g.y) ** 2;
      if (d > 14 ** 2) continue;
      if (g.frightened > 0 && !g.eaten) {
        g.eaten = true;
        g.frightened = 0;
        score += 200;
        scoreEl.textContent = String(score);
      } else if (!g.eaten) {
        lives--;
        livesEl.textContent = String(lives);
        if (lives <= 0) {
          gameOver = true;
          msgEl.textContent = "Game over — refresh the page to play again.";
        } else {
          freezeUntil = performance.now() + 1200;
          pac.x = 15 * CELL + CELL / 2;
          pac.y = 22 * CELL + CELL / 2;
          pac.dir = DIRS.left;
          pac.nextDir = DIRS.left;
          resetGhosts();
          msgEl.textContent = "You lost a life. Keep going!";
        }
        return;
      }
    }
  }

  function drawMaze() {
    ctx.fillStyle = "#0d1b2a";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    for (let y = 0; y < grid.length; y++) {
      for (let x = 0; x < grid[y].length; x++) {
        const t = grid[y][x];
        const px = x * CELL;
        const py = y * CELL;
        if (t === TILE.WALL) {
          ctx.fillStyle = "#1b4f72";
          ctx.strokeStyle = "#2471a3";
          ctx.lineWidth = 2;
          const r = 4;
          const w = CELL - 2;
          const h = CELL - 2;
          const x0 = px + 1;
          const y0 = py + 1;
          ctx.beginPath();
          ctx.moveTo(x0 + r, y0);
          ctx.lineTo(x0 + w - r, y0);
          ctx.quadraticCurveTo(x0 + w, y0, x0 + w, y0 + r);
          ctx.lineTo(x0 + w, y0 + h - r);
          ctx.quadraticCurveTo(x0 + w, y0 + h, x0 + w - r, y0 + h);
          ctx.lineTo(x0 + r, y0 + h);
          ctx.quadraticCurveTo(x0, y0 + h, x0, y0 + h - r);
          ctx.lineTo(x0, y0 + r);
          ctx.quadraticCurveTo(x0, y0, x0 + r, y0);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        } else if (t === TILE.DOT) {
          ctx.fillStyle = "#fdebd0";
          ctx.beginPath();
          ctx.arc(px + CELL / 2, py + CELL / 2, 2.2, 0, Math.PI * 2);
          ctx.fill();
        } else if (t === TILE.POWER) {
          ctx.fillStyle = "#fdebd0";
          ctx.beginPath();
          ctx.arc(px + CELL / 2, py + CELL / 2, 5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }

  function drawPac() {
    pac.mouth += 0.25;
    const open = (Math.sin(pac.mouth) * 0.35 + 0.35) * Math.PI;
    let rot = 0;
    if (pac.dir === DIRS.right) rot = 0;
    if (pac.dir === DIRS.left) rot = Math.PI;
    if (pac.dir === DIRS.up) rot = -Math.PI / 2;
    if (pac.dir === DIRS.down) rot = Math.PI / 2;

    ctx.save();
    ctx.translate(pac.x, pac.y);
    ctx.rotate(rot);
    ctx.fillStyle = "#ffd93d";
    ctx.beginPath();
    ctx.arc(0, 0, 9, open, Math.PI * 2 - open);
    ctx.lineTo(0, 0);
    ctx.fill();
    ctx.restore();
  }

  function drawGhosts() {
    ghosts.forEach((g) => {
      ctx.save();
      ctx.translate(g.x, g.y);
      let fill = g.color;
      if (g.eaten) {
        fill = "rgba(120,120,160,0.35)";
      } else if (g.frightened > 0) {
        fill = powerTimer < 1.5 && Math.floor(powerTimer * 6) % 2 === 0 ? "#fff" : "#1e3a8a";
      }
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.arc(0, -2, 8, Math.PI, 0);
      ctx.lineTo(8, 8);
      for (let i = 0; i < 4; i++) {
        const bx = 8 - i * 4;
        ctx.quadraticCurveTo(bx - 2, 10, bx - 4, 8);
      }
      ctx.lineTo(-8, 8);
      ctx.closePath();
      ctx.fill();

      if (!g.eaten) {
        ctx.fillStyle = "#fff";
        ctx.beginPath();
        ctx.ellipse(-3, -2, 3, 4, 0, 0, Math.PI * 2);
        ctx.ellipse(3, -2, 3, 4, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#222";
        ctx.beginPath();
        ctx.arc(-2, -2, 1.5, 0, Math.PI * 2);
        ctx.arc(4, -2, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    });
  }

  document.addEventListener("keydown", (e) => {
    if (gameOver || won) return;
    const k = e.key;
    if (k === "ArrowUp") pac.nextDir = DIRS.up;
    if (k === "ArrowDown") pac.nextDir = DIRS.down;
    if (k === "ArrowLeft") pac.nextDir = DIRS.left;
    if (k === "ArrowRight") pac.nextDir = DIRS.right;
    e.preventDefault();
  });

  function resetLevel() {
    parseMaze();
    pac.x = 15 * CELL + CELL / 2;
    pac.y = 22 * CELL + CELL / 2;
    pac.dir = DIRS.left;
    pac.nextDir = DIRS.left;
    resetGhosts();
    powerTimer = 0;
    freezeUntil = 0;
  }

  resetLevel();

  let last = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;

    if (!gameOver && !won && now > freezeUntil) {
      tryTurn(pac, true);
      moveEntity(pac);
      pac.x = tunnelX(pac.x);
      eatAt(pac.x, pac.y);
      tickGhosts(dt);
      collidePacGhosts();

      if (dotsLeft <= 0) {
        won = true;
        msgEl.textContent = "You cleared the maze! Refresh to play again.";
      }
    }

    drawMaze();
    drawGhosts();
    drawPac();

    requestAnimationFrame(loop);
  }

  requestAnimationFrame(loop);
})();

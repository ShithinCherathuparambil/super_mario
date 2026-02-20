(() => {
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");

  const BASE_WIDTH = 960;
  const BASE_HEIGHT = 540;
  canvas.width = BASE_WIDTH;
  canvas.height = BASE_HEIGHT;

  const WORLD_WIDTH = 2200;
  const WORLD_HEIGHT = 540;
  const GRAVITY = 1900;
  const MOVE_SPEED = 280;
  const JUMP_SPEED = 700;

  const LEVELS = [
    {
      name: "1-1 Meadow Hop",
      start: { x: 80, y: 380 },
      platforms: [
        { x: 0, y: 470, w: 2200, h: 70 },
        { x: 900, y: 300, w: 170, h: 24 },
        { x: 1300, y: 260, w: 190, h: 24 }
      ],
      hazards: [],
      enemies: [],
      goal: { x: 2060, y: 380, w: 26, h: 90 },
      collectibles: [
        { x: 1140, y: 330, r: 12, collected: false },
        { x: 1660, y: 340, r: 12, collected: false }
      ]
    },
    {
      name: "1-2 Brick Run",
      start: { x: 70, y: 380 },
      platforms: [
        { x: 0, y: 470, w: 2200, h: 70 },
        { x: 620, y: 310, w: 170, h: 24 },
        { x: 980, y: 270, w: 170, h: 24 },
        { x: 1400, y: 230, w: 170, h: 24 }
      ],
      hazards: [],
      enemies: [],
      goal: { x: 2080, y: 380, w: 26, h: 90 },
      collectibles: [
        { x: 760, y: 330, r: 12, collected: false },
        { x: 940, y: 290, r: 12, collected: false },
        { x: 1710, y: 430, r: 12, collected: false }
      ]
    }
  ];

  const state = {
    mode: "menu",
    levelIndex: 0,
    level: null,
    player: {
      x: 0,
      y: 0,
      w: 34,
      h: 46,
      vx: 0,
      vy: 0,
      onGround: false,
      facing: 1
    },
    score: 0,
    deaths: 0,
    cameraX: 0,
    pendingLevelAdvance: false,
    message: "Press Enter to start"
  };

  const keys = {
    left: false,
    right: false,
    jump: false
  };

  function cloneLevel(levelDef) {
    return {
      name: levelDef.name,
      start: { ...levelDef.start },
      platforms: levelDef.platforms.map((p) => ({ ...p })),
      hazards: levelDef.hazards.map((h) => ({ ...h })),
      enemies: levelDef.enemies.map((e) => ({ ...e })),
      goal: { ...levelDef.goal },
      collectibles: levelDef.collectibles.map((c) => ({ ...c }))
    };
  }

  function resetPlayerToStart() {
    state.player.x = state.level.start.x;
    state.player.y = state.level.start.y;
    state.player.vx = 0;
    state.player.vy = 0;
    state.player.onGround = false;
    state.cameraX = 0;
  }

  function loadLevel(index, carryScore = true) {
    const bounded = Math.max(0, Math.min(index, LEVELS.length - 1));
    state.levelIndex = bounded;
    state.level = cloneLevel(LEVELS[bounded]);
    if (!carryScore) state.score = 0;
    state.pendingLevelAdvance = false;
    state.mode = "playing";
    state.message = `Level ${bounded + 1}: ${state.level.name}`;
    resetPlayerToStart();
  }

  function restartRun() {
    state.deaths = 0;
    state.score = 0;
    loadLevel(0, true);
  }

  function intersects(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  function playerRect() {
    return {
      x: state.player.x,
      y: state.player.y,
      w: state.player.w,
      h: state.player.h
    };
  }

  function touchHazardOrEnemy() {
    const p = playerRect();
    for (const h of state.level.hazards) {
      if (intersects(p, h)) return true;
    }
    for (const e of state.level.enemies) {
      if (intersects(p, e)) return true;
    }
    return false;
  }

  function collectCoins() {
    const px = state.player.x + state.player.w / 2;
    const py = state.player.y + state.player.h / 2;
    for (const c of state.level.collectibles) {
      if (c.collected) continue;
      const dx = c.x - px;
      const dy = c.y - py;
      if (Math.hypot(dx, dy) < c.r + 16) {
        c.collected = true;
        state.score += 50;
      }
    }
  }

  function resolveCollisions(oldX, oldY) {
    const p = state.player;
    p.onGround = false;

    for (const platform of state.level.platforms) {
      if (!intersects(playerRect(), platform)) continue;

      const prevBottom = oldY + p.h;
      const prevTop = oldY;
      const prevRight = oldX + p.w;
      const prevLeft = oldX;

      const currBottom = p.y + p.h;
      const currTop = p.y;
      const currRight = p.x + p.w;
      const currLeft = p.x;

      if (prevBottom <= platform.y && currBottom >= platform.y) {
        p.y = platform.y - p.h;
        p.vy = 0;
        p.onGround = true;
      } else if (prevTop >= platform.y + platform.h && currTop <= platform.y + platform.h) {
        p.y = platform.y + platform.h;
        p.vy = 0;
      } else if (prevRight <= platform.x && currRight >= platform.x) {
        p.x = platform.x - p.w;
        p.vx = 0;
      } else if (prevLeft >= platform.x + platform.w && currLeft <= platform.x + platform.w) {
        p.x = platform.x + platform.w;
        p.vx = 0;
      }
    }
  }

  function updateEnemies(dt) {
    for (const e of state.level.enemies) {
      e.x += e.vx * dt;
      if (e.x < e.minX) {
        e.x = e.minX;
        e.vx *= -1;
      }
      if (e.x + e.w > e.maxX) {
        e.x = e.maxX - e.w;
        e.vx *= -1;
      }
    }
  }

  function openAdvancePrompt() {
    state.mode = "advance_prompt";
    state.pendingLevelAdvance = true;
    state.message = "Level complete. Continue to next level? Press Y or N";
  }

  function updatePlaying(dt) {
    const p = state.player;
    const oldX = p.x;
    const oldY = p.y;

    p.vx = 0;
    if (keys.left) {
      p.vx = -MOVE_SPEED;
      p.facing = -1;
    }
    if (keys.right) {
      p.vx = MOVE_SPEED;
      p.facing = 1;
    }

    if (keys.jump && p.onGround) {
      p.vy = -JUMP_SPEED;
      p.onGround = false;
    }

    p.vy += GRAVITY * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;

    resolveCollisions(oldX, oldY);
    collectCoins();
    updateEnemies(dt);

    if (touchHazardOrEnemy() || p.y > WORLD_HEIGHT + 200) {
      state.deaths += 1;
      state.score = Math.max(0, state.score - 30);
      resetPlayerToStart();
      return;
    }

    const goalHit = intersects(playerRect(), state.level.goal);
    if (goalHit) {
      state.score += 200;
      if (state.levelIndex + 1 < LEVELS.length) {
        openAdvancePrompt();
      } else {
        state.mode = "won";
        state.message = "You beat all levels. Press R to restart.";
      }
      return;
    }

    p.x = Math.max(0, Math.min(WORLD_WIDTH - p.w, p.x));

    const targetCamera = p.x - BASE_WIDTH * 0.35;
    state.cameraX = Math.max(0, Math.min(WORLD_WIDTH - BASE_WIDTH, targetCamera));

    state.message = `Level ${state.levelIndex + 1}: ${state.level.name}`;
  }

  function update(dt) {
    if (state.mode === "playing") {
      updatePlaying(dt);
    }
  }

  function drawBackground() {
    const g = ctx.createLinearGradient(0, 0, 0, BASE_HEIGHT);
    g.addColorStop(0, "#65cfff");
    g.addColorStop(1, "#d4f6ff");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, BASE_WIDTH, BASE_HEIGHT);

    ctx.fillStyle = "#ffffffb0";
    for (let i = 0; i < 6; i += 1) {
      const cloudX = ((i * 310 - state.cameraX * 0.2) % (BASE_WIDTH + 200)) - 100;
      const cloudY = 60 + (i % 3) * 38;
      ctx.beginPath();
      ctx.arc(cloudX, cloudY, 30, 0, Math.PI * 2);
      ctx.arc(cloudX + 25, cloudY - 10, 26, 0, Math.PI * 2);
      ctx.arc(cloudX + 50, cloudY, 22, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawWorld() {
    const ox = -state.cameraX;

    for (const platform of state.level.platforms) {
      ctx.fillStyle = "#8a5a34";
      ctx.fillRect(platform.x + ox, platform.y, platform.w, platform.h);
      ctx.fillStyle = "#53ae50";
      ctx.fillRect(platform.x + ox, platform.y, platform.w, 10);
    }

    for (const h of state.level.hazards) {
      ctx.fillStyle = "#bf1a1a";
      ctx.beginPath();
      ctx.moveTo(h.x + ox, h.y + h.h);
      ctx.lineTo(h.x + ox + h.w / 2, h.y);
      ctx.lineTo(h.x + ox + h.w, h.y + h.h);
      ctx.closePath();
      ctx.fill();
    }

    for (const c of state.level.collectibles) {
      if (c.collected) continue;
      ctx.fillStyle = "#ffdb4d";
      ctx.beginPath();
      ctx.arc(c.x + ox, c.y, c.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#d08f00";
      ctx.stroke();
    }

    for (const e of state.level.enemies) {
      ctx.fillStyle = "#7a3d10";
      ctx.fillRect(e.x + ox, e.y, e.w, e.h);
      ctx.fillStyle = "#fff";
      ctx.fillRect(e.x + ox + 7, e.y + 9, 7, 7);
      ctx.fillRect(e.x + ox + 22, e.y + 9, 7, 7);
    }

    const goal = state.level.goal;
    ctx.fillStyle = "#e6e6e6";
    ctx.fillRect(goal.x + ox, goal.y, goal.w, goal.h);
    ctx.fillStyle = "#f44336";
    ctx.fillRect(goal.x + goal.w + ox, goal.y + 5, 34, 20);
  }

  function drawPlayer() {
    const p = state.player;
    const screenX = p.x - state.cameraX;

    ctx.fillStyle = "#0c4ca3";
    ctx.fillRect(screenX, p.y, p.w, p.h);
    ctx.fillStyle = "#d92d2d";
    ctx.fillRect(screenX + 4, p.y + 5, p.w - 8, 16);
    ctx.fillStyle = "#f6d0a8";
    ctx.fillRect(screenX + 9, p.y + 22, p.w - 18, 14);
  }

  function drawHud() {
    ctx.fillStyle = "#111";
    ctx.font = "bold 20px Trebuchet MS, Verdana, sans-serif";
    ctx.fillText(`Score: ${state.score}`, 18, 30);
    ctx.fillText(`Lives lost: ${state.deaths}`, 18, 56);
    ctx.fillText(`Level: ${state.levelIndex + 1}/${LEVELS.length}`, 18, 82);

    ctx.fillStyle = "#10263bcc";
    ctx.fillRect(210, 12, 730, 34);
    ctx.fillStyle = "#fff";
    ctx.font = "bold 18px Trebuchet MS, Verdana, sans-serif";
    ctx.fillText(state.message, 222, 35);
  }

  function drawCenterPanel(title, detail) {
    ctx.fillStyle = "#0008";
    ctx.fillRect(0, 0, BASE_WIDTH, BASE_HEIGHT);
    ctx.fillStyle = "#f8f8f2";
    ctx.fillRect(BASE_WIDTH / 2 - 270, BASE_HEIGHT / 2 - 110, 540, 220);
    ctx.strokeStyle = "#222";
    ctx.lineWidth = 4;
    ctx.strokeRect(BASE_WIDTH / 2 - 270, BASE_HEIGHT / 2 - 110, 540, 220);

    ctx.fillStyle = "#111";
    ctx.textAlign = "center";
    ctx.font = "bold 38px Trebuchet MS, Verdana, sans-serif";
    ctx.fillText(title, BASE_WIDTH / 2, BASE_HEIGHT / 2 - 26);
    ctx.font = "20px Trebuchet MS, Verdana, sans-serif";
    ctx.fillText(detail, BASE_WIDTH / 2, BASE_HEIGHT / 2 + 18);
    ctx.textAlign = "start";
  }

  function render() {
    drawBackground();

    if (state.level) {
      drawWorld();
      drawPlayer();
      drawHud();
    }

    if (state.mode === "menu") {
      drawCenterPanel("Super Marrio", "Press Enter to Start");
    }

    if (state.mode === "advance_prompt") {
      drawCenterPanel("Level Complete", "Start next level? Press Y/A (yes) or N/B (no)");
    }

    if (state.mode === "won") {
      drawCenterPanel("You Win", "All levels done. Press R to restart");
    }

    if (state.mode === "stopped") {
      drawCenterPanel("Paused After Level", "You chose not to continue. Press Y anytime to continue");
    }
  }

  function toggleFullscreen() {
    if (!document.fullscreenElement) {
      canvas.requestFullscreen?.();
    } else {
      document.exitFullscreen?.();
    }
  }

  function setKeyState(code, down) {
    if (code === "ArrowLeft" || code === "KeyA") keys.left = down;
    if (code === "ArrowRight" || code === "KeyD") keys.right = down;
    if (code === "Space" || code === "ArrowUp" || code === "KeyW") keys.jump = down;
  }

  window.addEventListener("keydown", (e) => {
    if (["ArrowLeft", "ArrowRight", "ArrowUp", "Space"].includes(e.code)) {
      e.preventDefault();
    }

    if (e.code === "Enter" && state.mode === "menu") {
      restartRun();
      return;
    }

    if (e.code === "KeyR") {
      restartRun();
      return;
    }

    if (e.code === "KeyF") {
      toggleFullscreen();
      return;
    }

    if ((e.code === "KeyY" || e.code === "KeyA") && (state.mode === "advance_prompt" || state.mode === "stopped")) {
      const next = state.levelIndex + 1;
      if (next < LEVELS.length) {
        loadLevel(next, true);
      }
      return;
    }

    if ((e.code === "KeyN" || e.code === "KeyB") && state.mode === "advance_prompt") {
      state.mode = "stopped";
      state.message = "Waiting for permission to start next level";
      return;
    }

    setKeyState(e.code, true);
  });

  window.addEventListener("keyup", (e) => {
    setKeyState(e.code, false);
  });

  document.addEventListener("fullscreenchange", () => {
    render();
  });

  function renderGameToText() {
    const level = state.level;
    const payload = {
      coordinateSystem: "origin top-left, +x right, +y down, units in canvas pixels",
      mode: state.mode,
      levelIndex: state.levelIndex,
      levelName: level ? level.name : null,
      score: state.score,
      deaths: state.deaths,
      pendingLevelAdvance: state.pendingLevelAdvance,
      message: state.message,
      player: {
        x: Math.round(state.player.x),
        y: Math.round(state.player.y),
        vx: Math.round(state.player.vx),
        vy: Math.round(state.player.vy),
        onGround: state.player.onGround
      },
      cameraX: Math.round(state.cameraX),
      goal: level
        ? {
            x: level.goal.x,
            y: level.goal.y,
            w: level.goal.w,
            h: level.goal.h
          }
        : null,
      enemies: level
        ? level.enemies.map((e) => ({
            x: Math.round(e.x),
            y: Math.round(e.y),
            w: e.w,
            h: e.h,
            vx: Math.round(e.vx)
          }))
        : [],
      hazards: level ? level.hazards.map((h) => ({ ...h })) : [],
      collectiblesRemaining: level ? level.collectibles.filter((c) => !c.collected).length : 0
    };
    return JSON.stringify(payload);
  }

  window.render_game_to_text = renderGameToText;
  window.advanceTime = (ms) => {
    const step = 1000 / 60;
    const steps = Math.max(1, Math.round(ms / step));
    for (let i = 0; i < steps; i += 1) {
      update(1 / 60);
    }
    render();
  };

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.033, (now - last) / 1000);
    last = now;
    update(dt);
    render();
    requestAnimationFrame(frame);
  }

  render();
  requestAnimationFrame(frame);
})();

const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const scoreValue = document.getElementById("scoreValue");
const livesValue = document.getElementById("livesValue");
const levelValue = document.getElementById("levelValue");
const highScoreValue = document.getElementById("highScoreValue");
const finalScore = document.getElementById("finalScore");
const finalHighScore = document.getElementById("finalHighScore");
const startScreen = document.getElementById("startScreen");
const gameOverScreen = document.getElementById("gameOverScreen");
const startButton = document.getElementById("startButton");
const restartButton = document.getElementById("restartButton");
const playAgainButton = document.getElementById("playAgainButton");
const muteButton = document.getElementById("muteButton");

const storageKey = "galaxyDefenderHighScore";

let width = 0;
let height = 0;
let dpr = 1;
let animationId = 0;
let lastTimestamp = 0;
let spawnTimer = 0;
let enemySpawnDelay = 1100;
let gameState = "start";
let score = 0;
let lives = 3;
let level = 1;
let highScore = Number(localStorage.getItem(storageKey) || 0);
let muted = false;
let rapidFireTimer = 0;
let shieldTimer = 0;

const input = {
  left: false,
  right: false,
  up: false,
  down: false,
  fire: false,
};

const player = {
  x: 0,
  y: 0,
  width: 56,
  height: 68,
  velocityX: 0,
  velocityY: 0,
  speed: 0.9,
  maxSpeed: 5.6,
  fireCooldown: 0,
  radius: 24,
};

const bullets = [];
const enemies = [];
const explosions = [];
const powerUps = [];
const stars = [];

const enemyTypes = [
  {
    name: "asteroid",
    score: 20,
    radius: 18,
    width: 34,
    height: 34,
    baseSpeed: 1.8,
    color: "#9fb0c9",
    hp: 1,
  },
  {
    name: "ship",
    score: 50,
    radius: 20,
    width: 42,
    height: 42,
    baseSpeed: 2.2,
    color: "#63e6ff",
    hp: 2,
  },
];

const powerUpTypes = [
  { type: "shield", color: "#7dffbc", label: "S" },
  { type: "rapid", color: "#63e6ff", label: "R" },
];

let audioContext = null;
let masterGain = null;
let musicTimer = null;
let activeTouchPointerId = null;
let touchMoveSide = null;

function resizeCanvas() {
  dpr = window.devicePixelRatio || 1;
  width = window.innerWidth;
  height = window.innerHeight;
  canvas.width = Math.floor(width * dpr);
  canvas.height = Math.floor(height * dpr);
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  if (stars.length === 0) {
    createStars();
  }

  player.x = width / 2;
  player.y = height - 95;
}

function createStars() {
  stars.length = 0;
  const count = Math.min(220, Math.floor((window.innerWidth * window.innerHeight) / 8000));

  for (let i = 0; i < count; i += 1) {
    stars.push({
      x: Math.random() * width,
      y: Math.random() * height,
      radius: Math.random() * 1.8 + 0.3,
      speed: Math.random() * 0.8 + 0.2,
      opacity: Math.random() * 0.8 + 0.2,
    });
  }
}

function resetGame() {
  score = 0;
  lives = 3;
  level = 1;
  spawnTimer = 0;
  enemySpawnDelay = 1100;
  rapidFireTimer = 0;
  shieldTimer = 0;

  bullets.length = 0;
  enemies.length = 0;
  explosions.length = 0;
  powerUps.length = 0;

  player.x = width / 2;
  player.y = height - 95;
  player.velocityX = 0;
  player.velocityY = 0;
  player.fireCooldown = 0;

  updateHUD();
}

function startGame() {
  if (animationId) {
    cancelAnimationFrame(animationId);
    animationId = 0;
  }

  ensureAudio();
  resetGame();
  gameState = "playing";
  startScreen.classList.remove("visible");
  gameOverScreen.classList.remove("visible");
  lastTimestamp = performance.now();
  requestAnimationFrame(gameLoop);
  startMusic();
}

function endGame() {
  gameState = "gameOver";
  highScore = Math.max(highScore, score);
  localStorage.setItem(storageKey, String(highScore));
  updateHUD();

  finalScore.textContent = String(score);
  finalHighScore.textContent = String(highScore);
  gameOverScreen.classList.add("visible");
  stopMusic();
}

function updateHUD() {
  scoreValue.textContent = String(score);
  livesValue.textContent = String(lives);
  levelValue.textContent = String(level);
  highScoreValue.textContent = String(highScore);
}

function ensureAudio() {
  if (!audioContext) {
    audioContext = new (window.AudioContext || window.webkitAudioContext)();
    masterGain = audioContext.createGain();
    masterGain.gain.value = muted ? 0 : 0.14;
    masterGain.connect(audioContext.destination);
  }

  if (audioContext.state === "suspended") {
    audioContext.resume();
  }
}

function setMasterVolume() {
  if (masterGain) {
    masterGain.gain.value = muted ? 0 : 0.14;
  }
  muteButton.textContent = muted ? "Sound Off" : "Sound On";
}

function playTone({ frequency, duration = 0.12, type = "sine", gain = 0.12, fadeOut = 0.02 }) {
  if (!audioContext || muted) {
    return;
  }

  const oscillator = audioContext.createOscillator();
  const toneGain = audioContext.createGain();

  oscillator.type = type;
  oscillator.frequency.value = frequency;
  toneGain.gain.value = gain;

  oscillator.connect(toneGain);
  toneGain.connect(masterGain);

  const now = audioContext.currentTime;
  toneGain.gain.setValueAtTime(gain, now);
  toneGain.gain.exponentialRampToValueAtTime(0.0001, now + duration + fadeOut);
  oscillator.start(now);
  oscillator.stop(now + duration + fadeOut + 0.02);
}

function shootSound() {
  playTone({ frequency: 740, duration: 0.08, type: "triangle", gain: 0.08 });
  playTone({ frequency: 1170, duration: 0.05, type: "sine", gain: 0.05, fadeOut: 0.01 });
}

function explosionSound() {
  playTone({ frequency: 160, duration: 0.16, type: "sawtooth", gain: 0.1 });
  playTone({ frequency: 90, duration: 0.22, type: "triangle", gain: 0.08 });
}

function powerUpSound() {
  playTone({ frequency: 520, duration: 0.12, type: "sine", gain: 0.08 });
  playTone({ frequency: 780, duration: 0.12, type: "sine", gain: 0.08 });
}

function hitSound() {
  playTone({ frequency: 120, duration: 0.1, type: "square", gain: 0.08 });
}

function startMusic() {
  if (!audioContext || muted) {
    return;
  }

  stopMusic();

  const notes = [261.63, 311.13, 349.23, 392, 466.16, 392, 349.23, 311.13];
  let index = 0;

  musicTimer = window.setInterval(() => {
    if (!audioContext || muted || gameState !== "playing") {
      return;
    }

    const note = notes[index % notes.length];
    playTone({ frequency: note, duration: 0.22, type: "triangle", gain: 0.03, fadeOut: 0.04 });
    if (index % 4 === 0) {
      playTone({ frequency: note / 2, duration: 0.28, type: "sine", gain: 0.025, fadeOut: 0.05 });
    }
    index += 1;
  }, 360);
}

function stopMusic() {
  if (musicTimer) {
    clearInterval(musicTimer);
    musicTimer = null;
  }
}

function spawnEnemy() {
  const type = enemyTypes[Math.floor(Math.random() * enemyTypes.length)];
  const spawnX = Math.random() * (width - 60) + 30;
  const levelBoost = 1 + (level - 1) * 0.12;

  enemies.push({
    x: spawnX,
    y: -40,
    width: type.width,
    height: type.height,
    radius: type.radius,
    hp: type.hp,
    score: type.score,
    type: type.name,
    color: type.color,
    speed: type.baseSpeed * levelBoost + Math.random() * 0.8,
    drift: (Math.random() - 0.5) * (level * 0.18),
    spin: (Math.random() - 0.5) * 0.05,
    angle: Math.random() * Math.PI,
  });
}

function spawnPowerUp(x, y) {
  if (Math.random() > 0.18) {
    return;
  }

  const definition = powerUpTypes[Math.floor(Math.random() * powerUpTypes.length)];

  powerUps.push({
    x,
    y,
    radius: 14,
    speed: 1.8,
    color: definition.color,
    type: definition.type,
    label: definition.label,
    wobble: Math.random() * Math.PI * 2,
  });
}

function createExplosion(x, y, baseColor) {
  explosionSound();

  for (let i = 0; i < 18; i += 1) {
    const angle = (Math.PI * 2 * i) / 18;
    const speed = 1.5 + Math.random() * 4.2;

    explosions.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      radius: Math.random() * 2.8 + 1.4,
      life: 1,
      decay: 0.02 + Math.random() * 0.02,
      color: baseColor,
    });
  }
}

function createPlayerTrail() {
  explosions.push({
    x: player.x,
    y: player.y + 24,
    vx: (Math.random() - 0.5) * 0.6,
    vy: 0.8 + Math.random(),
    radius: Math.random() * 2 + 0.8,
    life: 0.35,
    decay: 0.02,
    color: "#63e6ff",
  });
}

function fireBullet() {
  if (player.fireCooldown > 0 || gameState !== "playing") {
    return;
  }

  shootSound();
  bullets.push({
    x: player.x,
    y: player.y - 30,
    radius: 4,
    speed: rapidFireTimer > 0 ? 10.5 : 8.5,
    damage: 1,
  });

  if (rapidFireTimer > 0) {
    bullets.push({
      x: player.x - 12,
      y: player.y - 24,
      radius: 3.5,
      speed: 10.5,
      damage: 1,
    });
    bullets.push({
      x: player.x + 12,
      y: player.y - 24,
      radius: 3.5,
      speed: 10.5,
      damage: 1,
    });
  }

  player.fireCooldown = rapidFireTimer > 0 ? 130 : 220;
}

function movePlayer(delta) {
  const accel = player.speed * delta;

  if (input.left) {
    player.velocityX -= accel;
  }
  if (input.right) {
    player.velocityX += accel;
  }
  if (input.up) {
    player.velocityY -= accel * 0.8;
  }
  if (input.down) {
    player.velocityY += accel * 0.8;
  }

  player.velocityX *= 0.92;
  player.velocityY *= 0.92;

  const speedLimit = player.maxSpeed * (delta / 16.67);
  player.velocityX = Math.max(Math.min(player.velocityX, speedLimit), -speedLimit);
  player.velocityY = Math.max(Math.min(player.velocityY, speedLimit), -speedLimit);

  player.x += player.velocityX;
  player.y += player.velocityY;

  const topLimit = Math.max(90, height * 0.2);
  const bottomLimit = height - 70;

  player.x = Math.max(player.width / 2 + 10, Math.min(width - player.width / 2 - 10, player.x));
  player.y = Math.max(topLimit, Math.min(bottomLimit, player.y));
}

function updateBullets(delta) {
  for (let i = bullets.length - 1; i >= 0; i -= 1) {
    bullets[i].y -= bullets[i].speed * (delta / 16.67);
    if (bullets[i].y < -30) {
      bullets.splice(i, 1);
    }
  }
}

function updateEnemies(delta) {
  for (let i = enemies.length - 1; i >= 0; i -= 1) {
    const enemy = enemies[i];
    enemy.y += enemy.speed * (delta / 16.67);
    enemy.x += Math.sin((enemy.y + enemy.x) * 0.01) * enemy.drift * (delta / 16.67);
    enemy.angle += enemy.spin * (delta / 16.67);

    if (enemy.y > height + 60) {
      enemies.splice(i, 1);
      loseLife();
    }
  }
}

function updatePowerUps(delta) {
  for (let i = powerUps.length - 1; i >= 0; i -= 1) {
    const powerUp = powerUps[i];
    powerUp.y += powerUp.speed * (delta / 16.67);
    powerUp.wobble += 0.06 * (delta / 16.67);

    if (powerUp.y > height + 40) {
      powerUps.splice(i, 1);
    }
  }
}

function updateExplosions(delta) {
  for (let i = explosions.length - 1; i >= 0; i -= 1) {
    const particle = explosions[i];
    particle.x += (particle.vx || 0) * (delta / 16.67);
    particle.y += (particle.vy || 0) * (delta / 16.67);
    particle.life -= particle.decay * (delta / 16.67);

    if (particle.life <= 0) {
      explosions.splice(i, 1);
    }
  }
}

function updateTimers(delta) {
  player.fireCooldown = Math.max(0, player.fireCooldown - delta);
  rapidFireTimer = Math.max(0, rapidFireTimer - delta);
  shieldTimer = Math.max(0, shieldTimer - delta);
}

function updateDifficulty() {
  const nextLevel = Math.floor(score / 250) + 1;

  if (nextLevel !== level) {
    level = nextLevel;
    enemySpawnDelay = Math.max(480, 1100 - (level - 1) * 120);
    updateHUD();
  }
}

function circleHit(ax, ay, ar, bx, by, br) {
  const dx = ax - bx;
  const dy = ay - by;
  const distance = Math.hypot(dx, dy);
  return distance < ar + br;
}

function rectCircleHit(rect, circleX, circleY, circleRadius) {
  const closestX = Math.max(rect.x - rect.width / 2, Math.min(circleX, rect.x + rect.width / 2));
  const closestY = Math.max(rect.y - rect.height / 2, Math.min(circleY, rect.y + rect.height / 2));
  const dx = circleX - closestX;
  const dy = circleY - closestY;
  return dx * dx + dy * dy <= circleRadius * circleRadius;
}

function handleBulletCollisions() {
  for (let i = bullets.length - 1; i >= 0; i -= 1) {
    const bullet = bullets[i];

    for (let j = enemies.length - 1; j >= 0; j -= 1) {
      const enemy = enemies[j];

      if (circleHit(bullet.x, bullet.y, bullet.radius, enemy.x, enemy.y, enemy.radius)) {
        bullets.splice(i, 1);
        enemy.hp -= bullet.damage;

        if (enemy.hp <= 0) {
          createExplosion(enemy.x, enemy.y, enemy.color);
          spawnPowerUp(enemy.x, enemy.y);
          score += enemy.score;
          enemies.splice(j, 1);
          updateDifficulty();
          highScore = Math.max(highScore, score);
          updateHUD();
        }

        break;
      }
    }
  }
}

function loseLife() {
  if (shieldTimer > 0) {
    return;
  }

  lives -= 1;
  hitSound();
  createExplosion(player.x, player.y, "#ff6b8b");

  if (lives <= 0) {
    updateHUD();
    endGame();
    return;
  }

  updateHUD();
  player.x = width / 2;
  player.y = height - 95;
  player.velocityX = 0;
  player.velocityY = 0;
  shieldTimer = 1500;
}

function handlePlayerCollisions() {
  for (let i = enemies.length - 1; i >= 0; i -= 1) {
    const enemy = enemies[i];
    if (rectCircleHit(player, enemy.x, enemy.y, enemy.radius)) {
      enemies.splice(i, 1);
      createExplosion(enemy.x, enemy.y, enemy.color);
      loseLife();
      break;
    }
  }

  for (let i = powerUps.length - 1; i >= 0; i -= 1) {
    const powerUp = powerUps[i];
    if (circleHit(player.x, player.y, player.radius, powerUp.x, powerUp.y, powerUp.radius)) {
      if (powerUp.type === "shield") {
        shieldTimer = 7000;
      } else if (powerUp.type === "rapid") {
        rapidFireTimer = 8000;
      }

      powerUpSound();
      powerUps.splice(i, 1);
    }
  }
}

function drawBackground() {
  const backgroundGradient = ctx.createLinearGradient(0, 0, 0, height);
  backgroundGradient.addColorStop(0, "#040716");
  backgroundGradient.addColorStop(0.55, "#08102a");
  backgroundGradient.addColorStop(1, "#03040b");
  ctx.fillStyle = backgroundGradient;
  ctx.fillRect(0, 0, width, height);

  for (const star of stars) {
    ctx.beginPath();
    ctx.fillStyle = `rgba(235, 244, 255, ${star.opacity})`;
    ctx.arc(star.x, star.y, star.radius, 0, Math.PI * 2);
    ctx.fill();
  }

  const glow = ctx.createRadialGradient(width * 0.5, height * 0.85, 0, width * 0.5, height * 0.85, Math.max(width, height) * 0.7);
  glow.addColorStop(0, "rgba(99, 230, 255, 0.12)");
  glow.addColorStop(0.36, "rgba(109, 125, 255, 0.08)");
  glow.addColorStop(1, "transparent");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);
}

function drawPlayer() {
  ctx.save();
  ctx.translate(player.x, player.y);

  const shipGlow = ctx.createRadialGradient(0, 0, 8, 0, 0, 50);
  shipGlow.addColorStop(0, "rgba(99, 230, 255, 0.38)");
  shipGlow.addColorStop(1, "transparent");
  ctx.fillStyle = shipGlow;
  ctx.beginPath();
  ctx.arc(0, 0, 45, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(0, -player.height / 2);
  ctx.lineTo(-24, player.height / 2);
  ctx.lineTo(0, player.height / 2 - 10);
  ctx.lineTo(24, player.height / 2);
  ctx.closePath();
  ctx.fillStyle = "#d9f3ff";
  ctx.shadowColor = "rgba(99, 230, 255, 0.8)";
  ctx.shadowBlur = 24;
  ctx.fill();

  ctx.shadowBlur = 0;
  ctx.beginPath();
  ctx.moveTo(0, -18);
  ctx.lineTo(-10, 12);
  ctx.lineTo(0, 30);
  ctx.lineTo(10, 12);
  ctx.closePath();
  ctx.fillStyle = "#63e6ff";
  ctx.fill();

  ctx.fillStyle = "#6d7dff";
  ctx.beginPath();
  ctx.arc(0, 3, 7, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#ffcf5c";
  ctx.beginPath();
  ctx.arc(0, player.height / 2 - 1, 4, 0, Math.PI * 2);
  ctx.fill();

  if (shieldTimer > 0) {
    ctx.strokeStyle = "rgba(125, 255, 188, 0.95)";
    ctx.lineWidth = 3;
    ctx.shadowColor = "rgba(125, 255, 188, 0.75)";
    ctx.shadowBlur = 18;
    ctx.beginPath();
    ctx.arc(0, 0, 34, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
}

function drawBullet(bullet) {
  ctx.save();
  ctx.translate(bullet.x, bullet.y);
  ctx.shadowColor = "rgba(99, 230, 255, 0.95)";
  ctx.shadowBlur = 20;
  const gradient = ctx.createLinearGradient(0, -10, 0, 10);
  gradient.addColorStop(0, "#ffffff");
  gradient.addColorStop(0.4, "#63e6ff");
  gradient.addColorStop(1, "#6d7dff");
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.roundRect(-2, -12, 4, 24, 3);
  ctx.fill();
  ctx.restore();
}

function drawEnemy(enemy) {
  ctx.save();
  ctx.translate(enemy.x, enemy.y);
  ctx.rotate(enemy.angle);

  if (enemy.type === "asteroid") {
    const asteroidGradient = ctx.createRadialGradient(-4, -6, 3, 0, 0, 24);
    asteroidGradient.addColorStop(0, "#e8f1ff");
    asteroidGradient.addColorStop(0.45, "#94a6bf");
    asteroidGradient.addColorStop(1, "#515c72");
    ctx.fillStyle = asteroidGradient;
    ctx.shadowColor = "rgba(159, 176, 201, 0.45)";
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.moveTo(0, -22);
    ctx.lineTo(20, -12);
    ctx.lineTo(24, 10);
    ctx.lineTo(8, 22);
    ctx.lineTo(-16, 18);
    ctx.lineTo(-24, -4);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "rgba(0, 0, 0, 0.18)";
    ctx.beginPath();
    ctx.arc(-7, -3, 5, 0, Math.PI * 2);
    ctx.arc(9, 8, 4, 0, Math.PI * 2);
    ctx.arc(4, -13, 3, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.shadowColor = "rgba(99, 230, 255, 0.85)";
    ctx.shadowBlur = 18;
    ctx.fillStyle = "#0c1631";
    ctx.beginPath();
    ctx.moveTo(0, -22);
    ctx.lineTo(20, 20);
    ctx.lineTo(0, 12);
    ctx.lineTo(-20, 20);
    ctx.closePath();
    ctx.fill();

    ctx.shadowBlur = 0;
    ctx.strokeStyle = enemy.color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, -20);
    ctx.lineTo(0, 18);
    ctx.moveTo(-18, 10);
    ctx.lineTo(18, 10);
    ctx.stroke();

    ctx.fillStyle = enemy.color;
    ctx.beginPath();
    ctx.arc(0, -2, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawPowerUp(powerUp) {
  ctx.save();
  ctx.translate(powerUp.x, powerUp.y + Math.sin(powerUp.wobble) * 4);
  ctx.shadowColor = powerUp.color;
  ctx.shadowBlur = 18;
  ctx.fillStyle = "rgba(5, 10, 26, 0.9)";
  ctx.beginPath();
  ctx.arc(0, 0, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = powerUp.color;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, 14, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = powerUp.color;
  ctx.font = "bold 14px Trebuchet MS, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(powerUp.label, 0, 0);
  ctx.restore();
}

function drawExplosion(particle) {
  ctx.save();
  ctx.globalAlpha = Math.max(0, particle.life);
  ctx.shadowColor = particle.color || "#ffffff";
  ctx.shadowBlur = 20;
  ctx.fillStyle = particle.color || "#ffffff";
  ctx.beginPath();
  ctx.arc(particle.x, particle.y, particle.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawEarth() {
  const earthY = height + 35;
  const earthGradient = ctx.createRadialGradient(width / 2, earthY, 30, width / 2, earthY, 140);
  earthGradient.addColorStop(0, "#7dffbc");
  earthGradient.addColorStop(0.45, "#2ea2ff");
  earthGradient.addColorStop(1, "#061b3d");
  ctx.fillStyle = earthGradient;
  ctx.beginPath();
  ctx.arc(width / 2, earthY, 110, Math.PI, 0, false);
  ctx.fill();

  ctx.strokeStyle = "rgba(125, 255, 188, 0.35)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(width / 2, earthY, 110, Math.PI, 0, false);
  ctx.stroke();
}

function drawStatusEffects() {
  if (rapidFireTimer > 0) {
    ctx.fillStyle = "rgba(99, 230, 255, 0.08)";
    ctx.fillRect(0, 0, width, height);
  }

  if (shieldTimer > 0) {
    ctx.fillStyle = "rgba(125, 255, 188, 0.05)";
    ctx.fillRect(0, 0, width, height);
  }
}

function render() {
  drawBackground();
  drawEarth();
  drawStatusEffects();

  for (const bullet of bullets) {
    drawBullet(bullet);
  }

  for (const powerUp of powerUps) {
    drawPowerUp(powerUp);
  }

  for (const enemy of enemies) {
    drawEnemy(enemy);
  }

  for (const particle of explosions) {
    drawExplosion(particle);
  }

  drawPlayer();
}

function updateStars(delta) {
  for (const star of stars) {
    star.y += star.speed * (delta / 16.67);
    if (star.y > height + 2) {
      star.y = -2;
      star.x = Math.random() * width;
    }
  }
}

function gameLoop(timestamp) {
  if (gameState !== "playing") {
    return;
  }

  const delta = Math.min(32, timestamp - lastTimestamp || 16.67);
  lastTimestamp = timestamp;

  spawnTimer += delta;
  updateStars(delta);
  updateTimers(delta);
  movePlayer(delta);
  updateBullets(delta);
  updateEnemies(delta);
  updatePowerUps(delta);
  updateExplosions(delta);
  handleBulletCollisions();
  handlePlayerCollisions();
  updateDifficulty();

  if (input.fire) {
    fireBullet();
  }

  createPlayerTrail();

  if (spawnTimer >= enemySpawnDelay) {
    spawnTimer = 0;
    spawnEnemy();

    if (level >= 4 && Math.random() > 0.6) {
      spawnEnemy();
    }
  }

  if (score > 0 && score % 500 === 0) {
    highScore = Math.max(highScore, score);
  }

  updateHUD();
  render();

  if (gameState === "playing") {
    animationId = requestAnimationFrame(gameLoop);
  }
}

function handleKeyDown(event) {
  if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", " ", "Spacebar"].includes(event.key)) {
    event.preventDefault();
  }

  if (event.key === "ArrowLeft" || event.key.toLowerCase() === "a") {
    input.left = true;
  }
  if (event.key === "ArrowRight" || event.key.toLowerCase() === "d") {
    input.right = true;
  }
  if (event.key === "ArrowUp" || event.key.toLowerCase() === "w") {
    input.up = true;
  }
  if (event.key === "ArrowDown" || event.key.toLowerCase() === "s") {
    input.down = true;
  }
  if (event.key === " " || event.key === "Spacebar") {
    input.fire = true;
  }

  if (gameState === "start" && event.key === "Enter") {
    startGame();
  }
  if (gameState === "gameOver" && event.key === "Enter") {
    startGame();
  }
}

function handleKeyUp(event) {
  if (event.key === "ArrowLeft" || event.key.toLowerCase() === "a") {
    input.left = false;
  }
  if (event.key === "ArrowRight" || event.key.toLowerCase() === "d") {
    input.right = false;
  }
  if (event.key === "ArrowUp" || event.key.toLowerCase() === "w") {
    input.up = false;
  }
  if (event.key === "ArrowDown" || event.key.toLowerCase() === "s") {
    input.down = false;
  }
  if (event.key === " " || event.key === "Spacebar") {
    input.fire = false;
  }
}

function setTouchDirection(clientX) {
  const midpoint = width / 2;

  if (clientX < midpoint) {
    input.left = true;
    input.right = false;
    touchMoveSide = "left";
  } else {
    input.left = false;
    input.right = true;
    touchMoveSide = "right";
  }
}

function clearTouchControls(pointerId) {
  if (activeTouchPointerId !== pointerId) {
    return;
  }

  activeTouchPointerId = null;
  touchMoveSide = null;
  input.left = false;
  input.right = false;
  input.fire = false;
}

function attachTouchControls() {
  canvas.addEventListener("pointerdown", (event) => {
    if (gameState !== "playing" || activeTouchPointerId !== null) {
      return;
    }

    event.preventDefault();
    activeTouchPointerId = event.pointerId;
    input.fire = true;
    setTouchDirection(event.clientX);

    if (canvas.setPointerCapture) {
      canvas.setPointerCapture(event.pointerId);
    }
  });

  canvas.addEventListener("pointermove", (event) => {
    if (gameState !== "playing" || activeTouchPointerId !== event.pointerId) {
      return;
    }

    event.preventDefault();
    setTouchDirection(event.clientX);
  });

  canvas.addEventListener("pointerup", (event) => {
    event.preventDefault();
    clearTouchControls(event.pointerId);
  });

  canvas.addEventListener("pointercancel", (event) => {
    clearTouchControls(event.pointerId);
  });

  canvas.addEventListener("lostpointercapture", () => {
    if (activeTouchPointerId !== null) {
      activeTouchPointerId = null;
      touchMoveSide = null;
      input.left = false;
      input.right = false;
      input.fire = false;
    }
  });
}

function toggleMute() {
  muted = !muted;
  ensureAudio();
  setMasterVolume();

  if (gameState === "playing") {
    if (muted) {
      stopMusic();
    } else {
      startMusic();
    }
  }
}

startButton.addEventListener("click", startGame);
restartButton.addEventListener("click", startGame);
playAgainButton.addEventListener("click", startGame);
muteButton.addEventListener("click", toggleMute);
window.addEventListener("keydown", handleKeyDown);
window.addEventListener("keyup", handleKeyUp);
window.addEventListener("resize", resizeCanvas);

attachTouchControls();
resizeCanvas();
setMasterVolume();
highScoreValue.textContent = String(highScore);
finalHighScore.textContent = String(highScore);
render();

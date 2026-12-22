'use strict';

const COLS = 10;
const ROWS = 20;
const BLOCK = 30;

// cada skin: paleta por índice de pieza (1–8) y cómo pintar un bloque con esquina en (x, y)
const SKINS = {
  retro: {
    colors: [
      null,
      '#4dd0e1', // I - cyan
      '#ffd54f', // O - yellow
      '#ba68c8', // T - purple
      '#81c784', // S - green
      '#e57373', // Z - red
      '#90caf9', // J - pale blue
      '#ffb74d', // L - orange
      '#9e9e9e', // N - tuerca (gris metálico)
    ],
    draw(context, x, y, size, color) {
      context.fillStyle = color;
      context.fillRect(x + 1, y + 1, size - 2, size - 2);
      // highlight
      context.fillStyle = 'rgba(255,255,255,0.12)';
      context.fillRect(x + 1, y + 1, size - 2, 4);
    },
  },
  neon: {
    colors: [null, '#00f0ff', '#fff200', '#d400ff', '#39ff14', '#ff1744', '#2979ff', '#ff9100', '#e0e0ff'],
    draw(context, x, y, size, color) {
      context.shadowColor = color;
      context.shadowBlur = 12;
      context.fillStyle = color;
      context.fillRect(x + 3, y + 3, size - 6, size - 6);
      context.shadowBlur = 0;
      context.fillStyle = 'rgba(0,0,0,0.45)';
      context.fillRect(x + 6, y + 6, size - 12, size - 12);
    },
  },
  pastel: {
    colors: [null, '#a0dde6', '#fbe7a1', '#d7b5e8', '#b8e2b0', '#f4b0b0', '#b4c7f0', '#fbcda0', '#cfcbd6'],
    draw(context, x, y, size, color) {
      context.fillStyle = color;
      context.beginPath();
      context.roundRect(x + 1, y + 1, size - 2, size - 2, 8);
      context.fill();
      context.fillStyle = 'rgba(255,255,255,0.35)';
      context.beginPath();
      context.roundRect(x + 5, y + 4, size - 10, 5, 3);
      context.fill();
    },
  },
  pixel: {
    colors: [null, '#29adff', '#ffec27', '#a44cc0', '#00c844', '#ff004d', '#5f6fd8', '#ffa300', '#a7a7a7'],
    draw(context, x, y, size, color) {
      context.fillStyle = color;
      context.fillRect(x + 1, y + 1, size - 2, size - 2);
      // textura: rejilla de 4×4 "píxeles", claros arriba-izquierda y oscuros abajo-derecha
      const p = (size - 2) / 4;
      for (let r = 0; r < 4; r++)
        for (let c = 0; c < 4; c++) {
          const edge = r === 0 || c === 0 ? 'rgba(255,255,255,0.35)'
            : r === 3 || c === 3 ? 'rgba(0,0,0,0.35)'
            : (r + c) % 2 ? 'rgba(0,0,0,0.18)' : null;
          if (!edge) continue;
          context.fillStyle = edge;
          context.fillRect(x + 1 + c * p, y + 1 + r * p, p, p);
        }
    },
  },
};

const PIECES = [
  null,
  [[0,0,0,0],[1,1,1,1],[0,0,0,0],[0,0,0,0]], // I
  [[2,2],[2,2]],                               // O
  [[0,3,0],[3,3,3],[0,0,0]],                  // T
  [[0,4,4],[4,4,0],[0,0,0]],                  // S
  [[5,5,0],[0,5,5],[0,0,0]],                  // Z
  [[6,0,0],[6,6,6],[0,0,0]],                  // J
  [[0,0,7],[7,7,7],[0,0,0]],                  // L
  [[8,8,8],[8,0,8],[8,8,8]],                  // N (tuerca)
];

const LINE_SCORES = [0, 100, 300, 500, 800];
const RECORDS_KEY = 'tetris-records';
const TOP_SIZE = 5;

const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');
const nextCanvas = document.getElementById('next-canvas');
const nextCtx = nextCanvas.getContext('2d');
const scoreEl = document.getElementById('score');
const linesEl = document.getElementById('lines');
const levelEl = document.getElementById('level');
const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlayScore = document.getElementById('overlay-score');
const restartBtn = document.getElementById('restart-btn');
const resumeBtn = document.getElementById('resume-btn');
const controlsBtn = document.getElementById('controls-btn');
const backBtn = document.getElementById('back-btn');
const mainView = document.getElementById('main-view');
const controlsView = document.getElementById('controls-view');
const startLevelSelect = document.getElementById('start-level');
const skinSelect = document.getElementById('skin-select');
const recordsEl = document.getElementById('records');
const recordForm = document.getElementById('record-form');
const nameInput = document.getElementById('player-name');
const topList = document.getElementById('top-list');
const bestComboEl = document.getElementById('best-combo');
const maxLinesEl = document.getElementById('max-lines');
const resetBtn = document.getElementById('reset-records-btn');
const resetConfirm = document.getElementById('reset-confirm');
const resetYesBtn = document.getElementById('reset-yes-btn');
const resetNoBtn = document.getElementById('reset-no-btn');

let board, current, next, score, lines, level, paused, gameOver, lastTime, dropAccum, dropInterval, animId, startLevel, skin, combo;

function createBoard() {
  return Array.from({ length: ROWS }, () => new Array(COLS).fill(0));
}

function randomPiece() {
  const type = Math.floor(Math.random() * 8) + 1;
  const shape = PIECES[type].map(row => [...row]);
  return { type, shape, x: Math.floor(COLS / 2) - Math.floor(shape[0].length / 2), y: 0 };
}

function collide(shape, ox, oy) {
  for (let r = 0; r < shape.length; r++) {
    for (let c = 0; c < shape[r].length; c++) {
      if (!shape[r][c]) continue;
      const nx = ox + c;
      const ny = oy + r;
      if (nx < 0 || nx >= COLS || ny >= ROWS) return true;
      if (ny >= 0 && board[ny][nx]) return true;
    }
  }
  return false;
}

function rotateCW(shape) {
  const rows = shape.length, cols = shape[0].length;
  const result = Array.from({ length: cols }, () => new Array(rows).fill(0));
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++)
      result[c][rows - 1 - r] = shape[r][c];
  return result;
}

function tryRotate() {
  const rotated = rotateCW(current.shape);
  const kicks = [0, -1, 1, -2, 2];
  for (const kick of kicks) {
    if (!collide(rotated, current.x + kick, current.y)) {
      current.shape = rotated;
      current.x += kick;
      return;
    }
  }
}

function merge() {
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      if (current.shape[r][c])
        board[current.y + r][current.x + c] = current.shape[r][c];
}

function clearLines() {
  let cleared = 0;
  for (let r = ROWS - 1; r >= 0; r--) {
    if (board[r].every(v => v !== 0)) {
      board.splice(r, 1);
      board.unshift(new Array(COLS).fill(0));
      cleared++;
      r++;
    }
  }
  // combo: piezas consecutivas que limpian al menos una línea
  combo = cleared ? combo + 1 : 0;
  if (cleared) {
    lines += cleared;
    score += (LINE_SCORES[cleared] || 0) * level;
    updateLevel();
    updateHUD();
    // se guardan al momento: no se pierden al reiniciar o cerrar a media partida
    const records = loadRecords();
    records.bestCombo = Math.max(records.bestCombo, combo);
    records.maxLines = Math.max(records.maxLines, lines);
    saveRecords(records);
  }
}

function updateLevel() {
  level = startLevel + Math.floor(lines / 10);
  dropInterval = Math.max(100, 1000 - (level - 1) * 90);
}

function ghostY() {
  let gy = current.y;
  while (!collide(current.shape, current.x, gy + 1)) gy++;
  return gy;
}

function hardDrop() {
  const gy = ghostY();
  score += (gy - current.y) * 2;
  current.y = gy;
  lockPiece();
}

function softDrop() {
  if (!collide(current.shape, current.x, current.y + 1)) {
    current.y++;
    score += 1;
    updateHUD();
  } else {
    lockPiece();
  }
}

function lockPiece() {
  merge();
  clearLines();
  spawn();
}

function spawn() {
  current = next;
  next = randomPiece();
  if (collide(current.shape, current.x, current.y)) {
    endGame();
  }
  drawNext();
}

function updateHUD() {
  scoreEl.textContent = score.toLocaleString();
  linesEl.textContent = lines;
  levelEl.textContent = level;
}

function drawBlock(context, x, y, colorIndex, size, alpha) {
  if (!colorIndex) return;
  const { colors, draw: paint } = SKINS[skin];
  context.globalAlpha = alpha ?? 1;
  paint(context, x * size, y * size, size, colors[colorIndex]);
  context.globalAlpha = 1;
}

function drawGrid() {
  ctx.strokeStyle = getComputedStyle(document.body).getPropertyValue('--grid-line').trim();
  ctx.lineWidth = 0.5;
  for (let c = 1; c < COLS; c++) {
    ctx.beginPath();
    ctx.moveTo(c * BLOCK, 0);
    ctx.lineTo(c * BLOCK, ROWS * BLOCK);
    ctx.stroke();
  }
  for (let r = 1; r < ROWS; r++) {
    ctx.beginPath();
    ctx.moveTo(0, r * BLOCK);
    ctx.lineTo(COLS * BLOCK, r * BLOCK);
    ctx.stroke();
  }
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawGrid();

  // board
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++)
      drawBlock(ctx, c, r, board[r][c], BLOCK);

  // en game over current es la pieza que colisiona: no se pinta al redibujar
  if (gameOver) return;

  // ghost
  const gy = ghostY();
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      if (current.shape[r][c])
        drawBlock(ctx, current.x + c, gy + r, current.shape[r][c], BLOCK, 0.2);

  // current piece
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      drawBlock(ctx, current.x + c, current.y + r, current.shape[r][c], BLOCK);
}

function drawNext() {
  if (!next) return; // pantalla de inicio: aún no hay partida
  const NB = 30;
  nextCtx.clearRect(0, 0, nextCanvas.width, nextCanvas.height);
  const shape = next.shape;
  const offX = Math.floor((4 - shape[0].length) / 2);
  const offY = Math.floor((4 - shape.length) / 2);
  for (let r = 0; r < shape.length; r++)
    for (let c = 0; c < shape[r].length; c++)
      drawBlock(nextCtx, offX + c, offY + r, shape[r][c], NB);
}

function endGame() {
  gameOver = true;
  cancelAnimationFrame(animId);
  const { scores } = loadRecords();
  const inTop = score > 0 && (scores.length < TOP_SIZE || score > scores[TOP_SIZE - 1].score);
  showOverlay('GAME OVER', `Puntuación: ${score.toLocaleString()}${inTop ? ' · ¡Top 5!' : ''}`);
  if (inTop) {
    recordForm.hidden = false;
    nameInput.value = '';
    renderRecords();
    nameInput.focus();
  }
}

// localStorage puede venir corrupto o editado a mano: solo pasa lo que tenga la forma esperada
function loadRecords() {
  let data;
  try {
    data = JSON.parse(localStorage.getItem(RECORDS_KEY));
  } catch { /* JSON inválido: se empieza de cero */ }
  const count = v => (Number.isSafeInteger(v) && v > 0 ? v : 0);
  const scores = Array.isArray(data?.scores) ? data.scores : [];
  return {
    scores: scores
      .filter(s => typeof s?.name === 'string' && count(s.score))
      .map(s => ({ name: s.name.slice(0, nameInput.maxLength), score: s.score }))
      .sort((a, b) => b.score - a.score)
      .slice(0, TOP_SIZE),
    bestCombo: count(data?.bestCombo),
    maxLines: count(data?.maxLines),
  };
}

function saveRecords(records) {
  try {
    localStorage.setItem(RECORDS_KEY, JSON.stringify(records));
  } catch { /* cuota llena o almacenamiento bloqueado: la partida sigue sin guardar */ }
}

function renderRecords(highlight = -1) {
  const { scores, bestCombo, maxLines } = loadRecords();
  // con el formulario abierto, la puntuación sin guardar se muestra en el puesto que ocuparía
  if (!recordForm.hidden) {
    const pending = { name: 'Tú', score };
    scores.push(pending);
    scores.sort((a, b) => b.score - a.score);
    scores.length = Math.min(scores.length, TOP_SIZE);
    highlight = scores.indexOf(pending);
  }
  topList.replaceChildren(...scores.map((entry, i) => {
    const row = document.createElement('li');
    row.classList.toggle('current', i === highlight);
    for (const text of [`${i + 1}. ${entry.name}`, entry.score.toLocaleString()]) {
      const cell = document.createElement('span');
      cell.textContent = text;
      row.append(cell);
    }
    return row;
  }));
  if (!scores.length) {
    const row = document.createElement('li');
    row.textContent = 'Sin records todavía';
    topList.append(row);
  }
  bestComboEl.textContent = bestCombo;
  maxLinesEl.textContent = maxLines;
}

function showResetConfirm(show) {
  resetBtn.hidden = show;
  resetConfirm.hidden = !show;
}

function showControls(show) {
  mainView.hidden = show;
  controlsView.hidden = !show;
}

function showOverlay(title, scoreText) {
  overlayTitle.textContent = title;
  overlayScore.textContent = scoreText;
  overlay.classList.toggle('game-over', gameOver);
  showControls(false);
  // records solo en inicio y game over (gameOver = no hay partida en curso)
  recordsEl.hidden = !gameOver;
  recordForm.hidden = true;
  showResetConfirm(false);
  if (gameOver) renderRecords();
  overlay.classList.remove('hidden');
}

function hideOverlay() {
  overlay.classList.add('hidden');
  // sin foco en el menú, Space/flechas no actúan sobre sus botones o el select
  document.activeElement.blur();
}

function togglePause() {
  if (gameOver) return;
  paused = !paused;
  if (!paused) {
    hideOverlay();
    lastTime = performance.now();
    loop(lastTime);
  } else {
    cancelAnimationFrame(animId);
    showOverlay('PAUSA', '');
  }
}

function loop(ts) {
  const dt = ts - lastTime;
  lastTime = ts;
  dropAccum += dt;
  if (dropAccum >= dropInterval) {
    dropAccum = 0;
    if (!collide(current.shape, current.x, current.y + 1)) {
      current.y++;
    } else {
      lockPiece();
    }
  }
  if (gameOver) return;
  draw();
  animId = requestAnimationFrame(loop);
}

function init() {
  board = createBoard();
  score = 0;
  lines = 0;
  combo = 0;
  restartBtn.textContent = 'Reiniciar';
  startLevel = Number(startLevelSelect.value);
  updateLevel();
  paused = false;
  gameOver = false;
  dropAccum = 0;
  lastTime = performance.now();
  next = randomPiece();
  spawn();
  updateHUD();
  hideOverlay();
  cancelAnimationFrame(animId);
  animId = requestAnimationFrame(loop);
}

document.addEventListener('keydown', e => {
  // una tecla aún mantenida al acabar la partida o al guardar no escribe en el nombre ni pulsa Reiniciar
  if (e.repeat && ((e.target === nameInput && /^(Space|KeyX)$/.test(e.code)) || (e.target === restartBtn && e.key === 'Enter'))) e.preventDefault();
  if (e.target === nameInput) return; // escribir el nombre no toca el juego
  if (e.ctrlKey || e.metaKey || e.altKey) return; // no robar atajos del navegador (Ctrl+P)
  if (e.code === 'KeyP' || e.code === 'Escape') { e.preventDefault(); if (!e.repeat) togglePause(); return; } // preventDefault: "p" no elige Pastel en el select
  if (paused || gameOver) return;
  // foco que quedó en el select (se cerró sin cambiar): la tecla es del juego, no de la skin
  if (e.target === skinSelect && /^(Arrow|Space|KeyX)/.test(e.code)) {
    e.preventDefault();
    skinSelect.blur();
  }
  switch (e.code) {
    case 'ArrowLeft':
      if (!collide(current.shape, current.x - 1, current.y)) current.x--;
      break;
    case 'ArrowRight':
      if (!collide(current.shape, current.x + 1, current.y)) current.x++;
      break;
    case 'ArrowDown':
      softDrop();
      break;
    case 'ArrowUp':
    case 'KeyX':
      tryRotate();
      break;
    case 'Space':
      e.preventDefault();
      hardDrop();
      break;
  }
  updateHUD();
});

restartBtn.addEventListener('click', init);
recordForm.addEventListener('submit', e => {
  e.preventDefault();
  const records = loadRecords();
  const entry = { name: nameInput.value.trim() || 'Anónimo', score };
  records.scores.push(entry);
  records.scores.sort((a, b) => b.score - a.score);
  records.scores.length = Math.min(records.scores.length, TOP_SIZE);
  saveRecords(records);
  recordForm.hidden = true;
  renderRecords(records.scores.indexOf(entry));
  restartBtn.focus();
});
resetBtn.addEventListener('click', () => { showResetConfirm(true); resetNoBtn.focus(); });
resetNoBtn.addEventListener('click', () => { showResetConfirm(false); resetBtn.focus(); });
resetYesBtn.addEventListener('click', () => {
  localStorage.removeItem(RECORDS_KEY);
  renderRecords();
  showResetConfirm(false);
  resetBtn.focus();
});
resumeBtn.addEventListener('click', togglePause);
controlsBtn.addEventListener('click', () => { showControls(true); backBtn.focus(); });
backBtn.addEventListener('click', () => { showControls(false); controlsBtn.focus(); });
for (let i = 1; i <= 10; i++) startLevelSelect.add(new Option(i, i));

function applySkin(name) {
  skin = Object.hasOwn(SKINS, name) ? name : 'retro';
  document.body.dataset.skin = skin;
  skinSelect.value = skin;
}

applySkin(localStorage.getItem('tetris-skin'));

skinSelect.addEventListener('change', () => {
  applySkin(skinSelect.value);
  localStorage.setItem('tetris-skin', skin);
  draw();
  drawNext();
  skinSelect.blur();
});

const themeToggle = document.getElementById('theme-toggle');
const toggleIcon = themeToggle.querySelector('.toggle-icon');
const toggleLabel = themeToggle.querySelector('.toggle-label');

function applyTheme(isLight) {
  if (isLight) {
    document.body.classList.add('light-mode');
    toggleIcon.textContent = '☀';
    toggleLabel.textContent = 'DARK';
  } else {
    document.body.classList.remove('light-mode');
    toggleIcon.textContent = '☾';
    toggleLabel.textContent = 'LIGHT';
  }
}

const savedTheme = localStorage.getItem('tetris-theme');
applyTheme(savedTheme === 'light');

themeToggle.addEventListener('click', () => {
  const isLight = !document.body.classList.contains('light-mode');
  applyTheme(isLight);
  localStorage.setItem('tetris-theme', isLight ? 'light' : 'dark');
  draw(); // con el bucle parado, la rejilla no se repinta sola
});

// pantalla de inicio: el bucle no arranca hasta pulsar Jugar
function showStart() {
  board = createBoard();
  gameOver = true; // sin partida en curso: ignora teclas de juego y pausa
  draw();
  restartBtn.textContent = 'Jugar';
  showOverlay('TETRIS', '');
}

showStart();

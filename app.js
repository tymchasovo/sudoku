import { generatePuzzle, peers } from './sudoku.js';

const $ = selector => document.querySelector(selector);
const STORAGE_KEY = 'warm-sudoku-v1';
const levels = { easy: 'Легко', medium: 'Средне', hard: 'Сложно' };
let state;
let selected = -1;
let noteMode = false;
let paused = false;
let generating = false;
let errors = new Set();
let lastTick = performance.now();
const cells = [];

function validBoard(board, allowEmpty) {
  return Array.isArray(board) && board.length === 81 && board.every(value => Number.isInteger(value) && value >= (allowEmpty ? 0 : 1) && value <= 9);
}
function validNotes(notes) {
  return Array.isArray(notes) && notes.length === 81 && notes.every(values => Array.isArray(values) && values.every(value => Number.isInteger(value) && value >= 1 && value <= 9));
}
function restore() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (!saved || saved.version !== 1 || !Object.hasOwn(levels, saved.level) || !validBoard(saved.puzzle, true) || !validBoard(saved.solution, false) || !validBoard(saved.board, true) || !validNotes(saved.notes)) return null;
    if (saved.solution.some((digit, i) => saved.solution.some((other, j) => i !== j && digit === other && peers(i, j)))) return null;
    if (saved.puzzle.some((digit, i) => digit && (digit !== saved.solution[i] || saved.board[i] !== digit))) return null;
    if (!Number.isFinite(saved.elapsed) || saved.elapsed < 0 || !Number.isInteger(saved.hints) || saved.hints < 0) return null;
    saved.history = (Array.isArray(saved.history) ? saved.history : []).filter(item => validBoard(item.board, true) && validNotes(item.notes) && saved.puzzle.every((digit, i) => !digit || item.board[i] === digit)).slice(-100);
    saved.won = saved.board.every((digit, i) => digit === saved.solution[i]);
    return saved;
  } catch { return null; }
}
function save() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
  catch { $('#save-state').textContent = 'Сохранение недоступно в этом браузере'; }
}
function message(text) { $('#status').textContent = text; }
function formatTime(milliseconds) {
  const seconds = Math.floor(milliseconds / 1000);
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}
function active() { return state && !state.won && !paused && !generating && !$('#dialog').open && !document.hidden; }
function tick() {
  const now = performance.now();
  if (active()) state.elapsed += now - lastTick;
  lastTick = now;
  if (state) $('#time').textContent = formatTime(state.elapsed);
}
function snapshot() {
  state.history.push({ board: [...state.board], notes: state.notes.map(values => [...values]) });
  if (state.history.length > 100) state.history.shift();
}
function editable() { return active() && selected >= 0 && !state.puzzle[selected]; }
function render() {
  if (!state) return;
  const digit = state.board[selected];
  cells.forEach((cell, index) => {
    const value = state.board[index];
    cell.className = 'cell';
    if (index % 9 === 8) cell.classList.add('last-column');
    if (index >= 72) cell.classList.add('last-row');
    if (index % 9 === 2 || index % 9 === 5) cell.classList.add('box-right');
    if (Math.floor(index / 9) === 2 || Math.floor(index / 9) === 5) cell.classList.add('box-bottom');
    if (state.puzzle[index]) cell.classList.add('given');
    if (selected >= 0 && peers(index, selected)) cell.classList.add('related');
    if (digit && value === digit) cell.classList.add('same');
    if (index === selected) cell.classList.add('selected');
    if (errors.has(index)) cell.classList.add('error');
    cell.replaceChildren();
    if (value) cell.textContent = value;
    else {
      const notes = document.createElement('span');
      notes.className = 'pencil';
      for (let n = 1; n <= 9; n++) {
        const span = document.createElement('span');
        span.textContent = state.notes[index].includes(n) ? n : '';
        notes.append(span);
      }
      cell.append(notes);
    }
    const location = `Строка ${Math.floor(index / 9) + 1}, столбец ${index % 9 + 1}`;
    const content = value ? `цифра ${value}${state.puzzle[index] ? ', задана' : ''}` : `пусто${state.notes[index].length ? ', заметки ' + state.notes[index].join(', ') : ''}`;
    cell.setAttribute('aria-label', `${location}, ${content}${errors.has(index) ? ', ошибка' : ''}`);
    cell.setAttribute('aria-selected', String(selected === index));
    cell.tabIndex = index === selected ? 0 : -1;
    cell.disabled = paused || generating || state.won;
  });
  $('#progress').textContent = `Заполнено ${state.board.filter(Boolean).length} из 81`;
  $('#time').textContent = formatTime(state.elapsed);
  $('[data-level="easy"]').parentElement.querySelectorAll('button').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.level === state.level)));
  $('#notes').setAttribute('aria-pressed', String(noteMode));
  $('#undo').disabled = !active() || !state.history.length;
  $('#erase').disabled = !editable() || (!state.board[selected] && !state.notes[selected].length);
  $('#hint').disabled = !active();
  $('#check').disabled = !active();
  $('#notes').disabled = !active();
  $('#pause').disabled = state.won || generating;
  $('#pause').setAttribute('aria-label', paused ? 'Продолжить игру' : 'Пауза');
  $('#pause-symbol').textContent = paused ? '▷' : 'Ⅱ';
  $('#pause-overlay').hidden = !paused;
  $('#board').setAttribute('aria-hidden', String(paused));
  $('#keypad').querySelectorAll('button').forEach(button => { button.disabled = !active(); });
}
function completed() {
  return state.board.every((value, i) => value === state.solution[i]);
}
function changed(text) {
  errors.clear();
  if (completed()) {
    tick();
    state.won = true;
    save();
    render();
    message('Судоку решено. Всё на своих местах!');
    showVictory();
    return;
  }
  save();
  render();
  if (text) message(text);
}
function place(value) {
  if (!editable()) {
    if (active()) message('Выбери пустую клетку или свою цифру.');
    return;
  }
  if (noteMode && state.board[selected]) { message('Сначала сотри цифру, чтобы добавить заметки.'); return; }
  if (!noteMode && state.board[selected] === value) return;
  snapshot();
  if (noteMode) {
    const notes = state.notes[selected];
    state.notes[selected] = notes.includes(value) ? notes.filter(n => n !== value) : [...notes, value].sort();
  } else {
    state.board[selected] = value;
    state.notes[selected] = [];
    state.notes.forEach((notes, index) => {
      if (peers(index, selected)) state.notes[index] = notes.filter(n => n !== value);
    });
  }
  changed(noteMode ? 'Заметки обновлены.' : '');
}
function erase() {
  if (!editable() || (!state.board[selected] && !state.notes[selected].length)) return;
  snapshot();
  state.board[selected] = 0;
  state.notes[selected] = [];
  changed('Клетка очищена.');
}
function undo() {
  if (!active() || !state.history.length) return;
  const previous = state.history.pop();
  state.board = previous.board;
  state.notes = previous.notes;
  changed('Последний ход отменён.');
}
function toggleNotes() {
  if (!active()) return;
  noteMode = !noteMode;
  render();
  message(noteMode ? 'Заметки включены. Отметь возможные цифры.' : 'Заметки выключены. Вводи ответ в клетку.');
}
function check() {
  if (!active()) return;
  errors = new Set(state.board.flatMap((value, i) => value && value !== state.solution[i] ? [i] : []));
  render();
  message(errors.size ? `Ошибок в заполненных клетках — ${errors.size}. Они выделены цветом.` : 'Все заполненные клетки верны. Продолжай!');
}
function hint() {
  if (!active()) return;
  let index = selected;
  if (index < 0 || state.board[index] === state.solution[index]) index = state.board.findIndex((value, i) => value !== state.solution[i]);
  if (index < 0) return;
  selected = index;
  snapshot();
  const value = state.solution[index];
  state.board[index] = value;
  state.notes[index] = [];
  state.notes.forEach((notes, i) => {
    if (peers(i, index)) state.notes[i] = notes.filter(n => n !== value);
  });
  state.hints++;
  changed(`Открыта цифра ${value}. Подсказок использовано — ${state.hints}.`);
}
function setPaused(value) {
  tick();
  paused = value;
  lastTick = performance.now();
  save();
  render();
}
function closeDialog() {
  $('#dialog').close();
  lastTick = performance.now();
  render();
}
function openDialog(content) {
  tick();
  $('#dialog-content').innerHTML = content;
  $('#dialog').showModal();
  render();
}
function showVictory() {
  openDialog(`<div class="victory-symbol" aria-hidden="true">✳</div><h2>Всё получилось.</h2><p>81 клетка. И каждая на своём месте.</p><div class="result"><span>Время<strong>${formatTime(state.elapsed)}</strong></span><span>Подсказки<strong>${state.hints}</strong></span><span>Сложность<strong>${levels[state.level]}</strong></span></div><div class="dialog-actions"><button class="primary" id="play-again">Ещё одна партия</button><button class="secondary" id="view-board">Посмотреть поле</button></div>`);
  $('#play-again').onclick = () => { closeDialog(); startGame(state.level); };
  $('#view-board').onclick = closeDialog;
}
async function startGame(level) {
  if (generating) return;
  tick();
  generating = true;
  render();
  message('Готовим новую головоломку…');
  await new Promise(resolve => setTimeout(resolve, 25));
  const { puzzle, solution } = generatePuzzle(level);
  state = { version: 1, level, puzzle, solution, board: [...puzzle], notes: Array.from({ length: 81 }, () => []), history: [], hints: 0, elapsed: 0, won: false };
  selected = puzzle.findIndex(value => !value);
  noteMode = false;
  errors.clear();
  paused = false;
  generating = false;
  lastTick = performance.now();
  save();
  render();
  message('Выбери клетку, затем цифру.');
}
function requestGame(level) {
  if (generating) return;
  if (!state || state.won) { startGame(level); return; }
  openDialog(`<h2>Начать заново?</h2><p>Текущую партию заменит новое судоку. Сложность — «${levels[level]}».</p><div class="dialog-actions"><button class="primary" id="confirm-new">Начать игру</button><button class="secondary" id="cancel-new">Продолжить текущую</button></div>`);
  $('#confirm-new').onclick = () => { closeDialog(); startGame(level); };
  $('#cancel-new').onclick = closeDialog;
}
let boardRow;
for (let i = 0; i < 81; i++) {
  if (i % 9 === 0) {
    boardRow = document.createElement('div');
    boardRow.className = 'board-row';
    boardRow.setAttribute('role', 'row');
    $('#board').append(boardRow);
  }
  const cell = document.createElement('button');
  cell.type = 'button';
  cell.setAttribute('role', 'gridcell');
  cell.setAttribute('aria-rowindex', Math.floor(i / 9) + 1);
  cell.setAttribute('aria-colindex', i % 9 + 1);
  cell.onclick = () => { selected = i; render(); };
  cells.push(cell);
  boardRow.append(cell);
}
for (let digit = 1; digit <= 9; digit++) {
  const button = document.createElement('button');
  button.textContent = digit;
  button.setAttribute('aria-label', `Ввести ${digit}`);
  button.onclick = () => place(digit);
  $('#keypad').append(button);
}
$('#undo').onclick = undo;
$('#erase').onclick = erase;
$('#notes').onclick = toggleNotes;
$('#check').onclick = check;
$('#hint').onclick = hint;
$('#pause').onclick = () => setPaused(!paused);
$('#resume').onclick = () => setPaused(false);
$('#new-game').onclick = () => requestGame(state?.level ?? 'easy');
document.querySelectorAll('[data-level]').forEach(button => {
  button.onclick = () => { if (button.dataset.level !== state?.level) requestGame(button.dataset.level); };
});
$('#help').onclick = () => {
  openDialog('<h2>Одна клетка за другой.</h2><p>Заполни поле цифрами от 1 до 9. В каждой строке, столбце и квадрате 3×3 каждая цифра встречается один раз.</p><p>Выбери клетку и нажми цифру. «Заметки» помогают отметить варианты. «Проверить» выделяет ошибки, а «Подсказка» открывает выбранную клетку или ближайшую нерешённую.</p><p>На клавиатуре работают цифры, стрелки, Backspace, N для заметок и Ctrl / ⌘ + Z для отмены.</p><div class="dialog-actions"><button id="close-help" class="primary">Всё понятно</button></div>');
  $('#close-help').onclick = closeDialog;
};
$('#dialog').addEventListener('close', () => { lastTick = performance.now(); render(); });
document.addEventListener('keydown', event => {
  if (!active() || event.altKey) return;
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') { event.preventDefault(); undo(); return; }
  if (event.ctrlKey || event.metaKey) return;
  if (/^[1-9]$/.test(event.key)) { event.preventDefault(); place(Number(event.key)); }
  if (event.key === 'Backspace' || event.key === 'Delete' || event.key === '0') { event.preventDefault(); erase(); }
  if (event.key.toLowerCase() === 'n' || event.key.toLowerCase() === 'т') toggleNotes();
  const steps = { ArrowUp: -9, ArrowDown: 9, ArrowLeft: -1, ArrowRight: 1 };
  if (Object.hasOwn(steps, event.key)) {
    event.preventDefault();
    selected = Math.max(0, Math.min(80, selected + steps[event.key]));
    render();
    cells[selected].focus();
  }
});
document.addEventListener('visibilitychange', () => {
  // Account for time before hiding, then pause until the player returns.
  if (document.hidden && state && !state.won) setPaused(true);
  else lastTick = performance.now();
});
window.addEventListener('pagehide', () => { tick(); if (state) save(); });
setInterval(tick, 250);
setInterval(() => { if (active()) save(); }, 5000);
state = restore();
if (state) {
  selected = state.board.findIndex(value => !value);
  if (selected < 0) selected = 0;
  render();
  message(state.won ? 'Эта партия решена. Начнём новую?' : 'Твоя партия на месте. Продолжим?');
} else startGame('easy');

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').then(async registration => {
    const ready = await navigator.serviceWorker.ready;
    if (ready.active) $('#save-state').textContent = 'Сохранено на устройстве · доступно офлайн';
  }).catch(() => { $('#save-state').textContent = 'Прогресс сохраняется · офлайн пока недоступен'; });
}

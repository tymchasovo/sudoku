const DIGITS = [1, 2, 3, 4, 5, 6, 7, 8, 9];

function shuffle(values) {
  const result = [...values];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

export function peers(a, b) {
  return Math.floor(a / 9) === Math.floor(b / 9) || a % 9 === b % 9 ||
    (Math.floor(a / 27) === Math.floor(b / 27) && Math.floor(a % 9 / 3) === Math.floor(b % 9 / 3));
}

export function candidates(board, index) {
  return DIGITS.filter(digit => !board.some((value, other) => value === digit && peers(index, other)));
}

export function countSolutions(input, limit = 2) {
  const board = [...input];
  let count = 0;
  function search() {
    let index = -1;
    let options = DIGITS;
    for (let i = 0; i < 81; i++) {
      if (board[i]) continue;
      const available = candidates(board, i);
      if (!available.length) return;
      if (index === -1 || available.length < options.length) {
        index = i;
        options = available;
      }
      if (options.length === 1) break;
    }
    if (index === -1) {
      count++;
      return;
    }
    for (const value of options) {
      board[index] = value;
      search();
      if (count >= limit) break;
    }
    board[index] = 0;
  }
  search();
  return count;
}

export function generatePuzzle(difficulty = 'easy') {
  const groups = () => shuffle([0, 1, 2]).flatMap(group => shuffle([0, 1, 2]).map(i => group * 3 + i));
  const rows = groups();
  const columns = groups();
  const digits = shuffle(DIGITS);
  const solution = rows.flatMap(row => columns.map(col => digits[(row * 3 + Math.floor(row / 3) + col) % 9]));
  const puzzle = [...solution];
  const target = { easy: 42, medium: 34, hard: 27 }[difficulty] ?? 42;
  let clues = 81;
  for (const index of shuffle(Array.from({ length: 81 }, (_, i) => i))) {
    const opposite = 80 - index;
    const removed = index === opposite ? 1 : 2;
    if (!puzzle[index] || clues - removed < target) continue;
    const first = puzzle[index];
    const second = puzzle[opposite];
    puzzle[index] = puzzle[opposite] = 0;
    if (countSolutions(puzzle) === 1) clues -= removed;
    else {
      puzzle[index] = first;
      puzzle[opposite] = second;
    }
    if (clues === target) break;
  }
  return { puzzle, solution };
}

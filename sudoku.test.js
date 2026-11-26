import test from 'node:test';
import assert from 'node:assert/strict';
import { generatePuzzle, countSolutions } from './sudoku.js';

// Independent solver, using row/column/box masks to verify the generator.
function solveIndependently(input) {
  const board = [...input];
  const rows = Array(9).fill(0), columns = Array(9).fill(0), boxes = Array(9).fill(0);
  let count = 0;
  let solution;
  for (let i = 0; i < 81; i++) {
    if (!board[i]) continue;
    const row = Math.floor(i / 9), col = i % 9, box = Math.floor(row / 3) * 3 + Math.floor(col / 3);
    const bit = 1 << board[i];
    assert.equal((rows[row] | columns[col] | boxes[box]) & bit, 0);
    rows[row] |= bit; columns[col] |= bit; boxes[box] |= bit;
  }
  function search() {
    let chosen = -1, choices = 0, minimum = 10;
    for (let i = 0; i < 81; i++) {
      if (board[i]) continue;
      const row = Math.floor(i / 9), col = i % 9, box = Math.floor(row / 3) * 3 + Math.floor(col / 3);
      const available = 1022 & ~(rows[row] | columns[col] | boxes[box]);
      const size = available.toString(2).replaceAll('0', '').length;
      if (!size) return;
      if (size < minimum) { chosen = i; choices = available; minimum = size; }
    }
    if (chosen === -1) { count++; solution = [...board]; return; }
    const row = Math.floor(chosen / 9), col = chosen % 9, box = Math.floor(row / 3) * 3 + Math.floor(col / 3);
    for (let n = 1; n <= 9; n++) {
      const bit = 1 << n;
      if (!(choices & bit)) continue;
      board[chosen] = n;
      rows[row] |= bit; columns[col] |= bit; boxes[box] |= bit;
      search();
      board[chosen] = 0;
      rows[row] ^= bit; columns[col] ^= bit; boxes[box] ^= bit;
      if (count >= 2) return;
    }
  }
  search();
  return { count, solution };
}
for (const level of ['easy', 'medium', 'hard']) {
  test(`${level}: generated boards have exactly one valid solution`, () => {
    const seen = new Set();
    for (let iteration = 0; iteration < 12; iteration++) {
      const { puzzle, solution } = generatePuzzle(level);
      const result = solveIndependently(puzzle);
      assert.equal(result.count, 1);
      assert.deepEqual(result.solution, solution);
      assert.ok(puzzle.filter(Boolean).length >= { easy: 42, medium: 34, hard: 27 }[level]);
      assert.ok(puzzle.filter(Boolean).length < 50);
      puzzle.forEach((digit, i) => assert.equal(digit, puzzle[80 - i] ? solution[i] : 0));
      seen.add(puzzle.join(''));
    }
    assert.equal(seen.size, 12);
  });
}
test('solution counter stops at two for ambiguous boards', () => {
  assert.equal(countSolutions(Array(81).fill(0)), 2);
});

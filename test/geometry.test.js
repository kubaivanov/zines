import test from 'node:test';
import assert from 'node:assert/strict';
import { foldMarks, PAPERS, sheetLayout, toPixels } from '../src/geometry.js';

for (const [size, paper] of Object.entries(PAPERS)) {
  test(`${size}: stránky pokrývají arch a řez vede jen přes dva vnitřní panely`, () => {
    const { panels, cut } = sheetLayout(paper);
    assert.deepEqual(panels.map(panel => panel.page + 1), [7, 6, 5, 4, 8, 1, 2, 3]);
    assert.deepEqual(panels.map(panel => panel.rotated), [true, true, true, true, false, false, false, false]);
    for (const [index, panel] of panels.entries()) {
      assert.equal(panel.x, index % 4 * paper.width / 4);
      assert.equal(panel.y, Math.floor(index / 4) * paper.height / 2);
      assert.equal(panel.width * 4, paper.width);
      assert.equal(panel.height * 2, paper.height);
    }
    assert.deepEqual(cut, { x1: paper.width / 4, y1: paper.height / 2, x2: paper.width * 3 / 4, y2: paper.height / 2 });
    assert.equal(foldMarks(paper).length, 8);
  });
}

test('panel A4 se exportuje při nominálních 300 DPI', () => {
  assert.equal(toPixels(PAPERS.a4.width / 4), 877);
  assert.equal(toPixels(PAPERS.a4.height / 2), 1240);
});

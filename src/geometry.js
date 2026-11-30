export const PAPERS = {
  a4: { label: 'A4', width: 297, height: 210 },
  a3: { label: 'A3', width: 420, height: 297 },
  letter: { label: 'US Letter', width: 279.4, height: 215.9 },
};

// Coordinates on the printed sheet, with page indexes in reading order.
const rows = [[6, 5, 4, 3], [7, 0, 1, 2]];
export const SPREADS = [[1, 2], [3, 4], [5, 6]];
export const DPI = 300;
export const SAFE_MM = 5;

export function sheetLayout(paper) {
  const width = paper.width / 4;
  const height = paper.height / 2;
  const panels = rows.flatMap((pages, row) => pages.map((page, col) => ({
    page, x: col * width, y: row * height, width, height, rotated: row === 0,
  })));
  return {
    panels,
    cut: { x1: width, y1: height, x2: 3 * width, y2: height },
  };
}

export function toPixels(millimetres) {
  return Math.round(millimetres * DPI / 25.4);
}

export function foldMarks(paper) {
  const { width, height } = paper;
  const marks = [width / 4, width / 2, width * 3 / 4].flatMap(x => [
    { x1: x, y1: 3, x2: x, y2: 7 },
    { x1: x, y1: height - 7, x2: x, y2: height - 3 },
  ]);
  return marks.concat(
    { x1: 3, y1: height / 2, x2: 7, y2: height / 2 },
    { x1: width - 7, y1: height / 2, x2: width - 3, y2: height / 2 },
  );
}

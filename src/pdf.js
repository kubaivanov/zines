import { jsPDF } from 'jspdf';
import { DPI, foldMarks, sheetLayout, toPixels } from './geometry.js';
import { loadProjectFonts } from './fonts.js';
import { drawPanel, drawReverse, preparePhotos } from './render.js';
import { prepareStickers } from './stickers.js';

function panelImage(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(async blob => {
      try {
        if (!blob) throw new Error('Prohlížeč nedokázal vykreslit stránku.');
        resolve(new Uint8Array(await blob.arrayBuffer()));
      } catch (error) {
        reject(error);
      }
    }, 'image/png');
  });
}

function drawMarks(pdf, marks, dashes) {
  for (const [color, width] of [['#fffdf2', 0.85], ['#25231e', 0.35]]) {
    pdf.setDrawColor(color);
    pdf.setLineWidth(width);
    pdf.setLineDashPattern(color === '#fffdf2' ? [] : dashes, 0);
    for (const { x1, y1, x2, y2 } of marks) pdf.line(x1, y1, x2, y2);
  }
}

function drawTestPanel(ctx, panel, width, height) {
  ctx.save();
  if (panel.rotated) {
    ctx.translate(width, height);
    ctx.rotate(Math.PI);
  }
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = ctx.fillStyle = '#25231e';
  ctx.lineWidth = width * 0.004;
  ctx.strokeRect(width * 0.08, height * 0.06, width * 0.84, height * 0.88);
  ctx.textAlign = 'center';
  ctx.font = `bold ${width * 0.36}px sans-serif`;
  ctx.fillText(String(panel.page + 1), width / 2, height * 0.51);
  ctx.font = `${width * 0.067}px sans-serif`;
  ctx.fillText('↑  NAHOŘE  ↑', width / 2, height * 0.20);
  ctx.font = `${width * 0.075}px sans-serif`;
  ctx.fillText(panel.page === 0 ? 'Obálka' : panel.page === 7 ? 'Zadní obálka' : 'Testovací stránka', width / 2, height * 0.64);
  ctx.restore();
}

export async function makePdf(project, paper, test = false) {
  const reverse = project.reverse ?? null;
  const [photos, stickers] = test ? [] : await Promise.all([
    preparePhotos(project.pages, reverse ? [reverse] : []),
    prepareStickers(project.pages),
    loadProjectFonts(reverse ? [...project.pages, reverse] : project.pages, project.typography),
  ]);
  const pdf = new jsPDF({
    orientation: 'landscape', unit: 'mm', format: [paper.width, paper.height], compress: true, precision: 12,
  });
  pdf.setProperties({ title: test ? 'Zin - test skladu' : project.name, creator: `Zin | ${DPI} DPI` });
  const layout = sheetLayout(paper);
  const canvas = document.createElement('canvas');

  // Rasterize panels individually: an A3 canvas exceeds the canvas pixel
  // budget of some mobile browsers. PDF coordinates stay in physical mm.
  for (const panel of layout.panels) {
    canvas.width = toPixels(panel.width);
    canvas.height = toPixels(panel.height);
    const ctx = canvas.getContext('2d', { alpha: false });
    if (test) drawTestPanel(ctx, panel, canvas.width, canvas.height);
    else if (drawPanel(ctx, project, panel, canvas.width, canvas.height, paper, { photos, stickers })) {
      throw new Error(`Text na straně ${panel.page + 1} se nevejde. Zkrať ho nebo zvol jiné rozložení.`);
    }
    const image = await panelImage(canvas);
    pdf.addImage(image, 'PNG', panel.x, panel.y, panel.width, panel.height, `page-${panel.page}`, 'FAST');
  }
  if (!test && reverse) {
    canvas.width = toPixels(paper.width);
    canvas.height = toPixels(paper.height);
    const ctx = canvas.getContext('2d', { alpha: false });
    if (drawReverse(ctx, project, canvas.width, canvas.height, paper, { photos, stickers })) {
      throw new Error('Text na druhé straně se nevejde. Zkrať ho nebo zmenši písmo.');
    }
    const image = await panelImage(canvas);
    pdf.addPage([paper.width, paper.height], 'landscape');
    pdf.addImage(image, 'PNG', 0, 0, paper.width, paper.height, 'reverse', 'FAST');
  }
  canvas.width = canvas.height = 1;
  if (test) {
    drawMarks(pdf, foldMarks(paper), [0.7, 0.7]);
    drawMarks(pdf, [layout.cut], [2, 1.1]);
    pdf.setDrawColor('#25231e');
    pdf.setTextColor('#25231e');
    pdf.setFontSize(7);
    pdf.setLineDashPattern([], 0);
    const x = paper.width / 2 - 25;
    const y = paper.height - 11;
    pdf.line(x, y, x + 50, y);
    pdf.line(x, y - 1, x, y + 1);
    pdf.line(x + 50, y - 1, x + 50, y + 1);
    pdf.text('50 mm', x + 25, y - 1.4, { align: 'center' });
  }
  return pdf.output('blob');
}

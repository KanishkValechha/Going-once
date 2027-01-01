import type { jsPDF, TextOptionsLight } from 'jspdf';

/** The letters in the PDF's own Helvetica. It prints any other as a random symbol. */
const HELVETICA = /^[\t\r\n\x20-\x7e\xa0-\xff€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ]*$/;

/** Pixels per point. Text this sharp still looks printed on paper, at 288 dots per inch. */
const SHARPNESS = 4;

/** How much of a line comes before the point it is written at. */
const SHARE_BEFORE = { left: 0, justify: 0, center: 0.5, right: 1 };

/**
 * Makes everything written to `doc` come out right in any script. jsPDF can't join letters or reorder vowel signs, so
 * the browser draws each line that Helvetica can't, with the phone's or computer's own fonts, as on the screen.
 */
export function supportEveryScript(doc: jsPDF) {
  // Hundreds of small pictures are read back, which takes far longer from a canvas on the graphics card.
  const pen = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
  const { text: write, splitTextToSize, getStringUnitWidth } = doc;

  /** The size of a line in pixels. Leaves the pen set up to draw it. */
  function measure(line: string, baseline: CanvasTextBaseline = 'alphabetic') {
    pen.font = `${doc.getFont().fontStyle} ${doc.getFontSize() * SHARPNESS}px Helvetica, Arial, sans-serif`;
    pen.textBaseline = baseline;
    return pen.measureText(line);
  }

  function draw(line: string, x: number, y: number, { align, baseline }: TextOptionsLight = {}) {
    const size = measure(line, baseline);
    // Letters can reach past the width. In a line with Urdu and English, Firefox only reports the edges of one part.
    const left = Math.ceil(Math.max(size.actualBoundingBoxLeft, 0)) + 1;
    const top = Math.ceil(size.actualBoundingBoxAscent) + 1;
    pen.canvas.width = left + Math.ceil(Math.max(size.actualBoundingBoxRight, size.width)) + 1;
    pen.canvas.height = top + Math.ceil(size.actualBoundingBoxDescent) + 1;
    // A canvas forgets its font when its size changes.
    measure(line, baseline);
    pen.fillStyle = doc.getTextColor();
    pen.fillText(line, left, top);
    const before = size.width * SHARE_BEFORE[align ?? 'left'];
    doc.addImage(
      pen.canvas,
      'PNG',
      x - (before + left) / SHARPNESS,
      y - top / SHARPNESS,
      pen.canvas.width / SHARPNESS,
      pen.canvas.height / SHARPNESS,
      undefined,
      'FAST',
    );
  }

  /** Breaks a line at its spaces. A word that is too long on its own breaks between letters, never inside one. */
  function wrap(line: string, width: number) {
    const fits = (part: string) => measure(part).width <= width * SHARPNESS;
    const lines: string[] = [];
    let current = '';
    for (const word of line.split(' ')) {
      const longer = current ? `${current} ${word}` : word;
      if (fits(longer)) {
        current = longer;
        continue;
      }
      if (current) lines.push(current);
      current = '';
      for (const { segment } of new Intl.Segmenter().segment(word)) {
        if (current && !fits(current + segment)) {
          lines.push(current);
          current = '';
        }
        current += segment;
      }
    }
    return [...lines, current];
  }

  doc.text = (text: string | string[], x: number, y: number, options?: TextOptionsLight) => {
    [text].flat().forEach((line, index) => {
      const place = [x, y + index * doc.getLineHeight(), options] as const;
      if (HELVETICA.test(line)) write.call(doc, line, ...place);
      else draw(line, ...place);
    });
    return doc;
  };
  doc.splitTextToSize = (text: string | string[], width: number, options?: object) =>
    [text]
      .flat()
      .flatMap((line) => (HELVETICA.test(line) ? splitTextToSize.call(doc, line, width, options) : wrap(line, width)));
  doc.getStringUnitWidth = (text: string, options?: object) =>
    HELVETICA.test(text)
      ? getStringUnitWidth.call(doc, text, options)
      : measure(text).width / SHARPNESS / doc.getFontSize();
}

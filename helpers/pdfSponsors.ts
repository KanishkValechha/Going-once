import type { jsPDF } from 'jspdf';
import { inRows } from '@/components/sponsors/inRows';
import type { Sponsor } from '@/components/sponsors/SponsorsProvider';
import { fitLogo } from './logo';

/** Logos are measured in `em`, as in `SponsorSheet`. This is one of them, in points. */
const EM = 12;
const GAP = 1.2 * EM;
const TITLE_BOX: [number, number] = [22, 7];
const BOX: [number, number] = [9, 4.2];

/** Draws a label and its sponsors in centred rows, on a new page if they don't fit. Returns where they end. */
export async function drawSponsors(doc: jsPDF, label: string, sponsors: Sponsor[], top: number) {
  if (sponsors.length === 0) return top;
  const { width: pageWidth, height: pageHeight } = doc.internal.pageSize;
  const box = sponsors[0].isTitle ? TITLE_BOX : BOX;
  const rowHeight = box[1] * EM;
  const rows = inRows(sponsors, 4);

  let y = top;
  if (y + 20 + rows.length * (rowHeight + GAP) > pageHeight - 30) {
    doc.addPage();
    y = 56;
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor('#4d5c78');
  doc.text(label, pageWidth / 2, y, { align: 'center' });
  y += 12;

  for (const row of rows) {
    const cards = await Promise.all(
      row.map(async (sponsor) => {
        const logo = sponsor.logoUrl ? await loadLogo(sponsor.logoUrl) : null;
        return { sponsor, logo, ...fitLogo({ ...sponsor, logoUrl: logo && sponsor.logoUrl }, box) };
      }),
    );
    const rowWidth = cards.reduce((sum, card) => sum + card.width * EM, GAP * (row.length - 1));
    let x = (pageWidth - rowWidth) / 2;
    for (const { sponsor, logo, ...card } of cards) {
      const width = card.width * EM;
      const height = card.height * EM;
      drawSponsor(doc, sponsor, logo, {
        x,
        y: y + (rowHeight - height) / 2,
        width,
        height,
        padding: card.padding * EM,
      });
      x += width + GAP;
    }
    y += rowHeight + GAP;
  }
  return y + GAP;
}

/** Null if it doesn't load. The squads matter more than one logo, so the PDF shows the name instead. */
async function loadLogo(url: string) {
  try {
    const response = await fetch(url);
    return response.ok ? new Uint8Array(await response.arrayBuffer()) : null;
  } catch {
    return null;
  }
}

type Place = { x: number; y: number; width: number; height: number; padding: number };

/** The name in the middle of its place, smaller when it takes too many lines. */
function drawName(doc: jsPDF, name: string, { x, y, width, height }: Omit<Place, 'padding'>) {
  let size = 12;
  let lines: string[];
  do {
    doc.setFontSize(size);
    lines = doc.splitTextToSize(name, width);
    size--;
  } while (lines.length * doc.getLineHeight() > height);
  doc.setTextColor('#0a1b3d');
  const top = y + (height - (lines.length - 1) * doc.getLineHeight()) / 2;
  doc.text(lines, x + width / 2, top, { align: 'center', baseline: 'middle' });
}

function drawSponsor(
  doc: jsPDF,
  { name, logoColor = '#ffffff' }: Sponsor,
  logo: Uint8Array | null,
  { x, y, width, height, padding }: Place,
) {
  if (!logo) {
    drawName(doc, name, { x, y, width, height });
    return;
  }
  if (padding > 0) {
    doc.setFillColor(logoColor);
    doc.roundedRect(x, y, width, height, padding, padding, 'F');
  }
  doc.addImage(logo, 'JPEG', x + padding, y + padding, width - padding * 2, height - padding * 2);
}

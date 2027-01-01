import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { G, LOGO_BOX, LOGO_RATIO, ONE, WORDS } from '@/components/brand/paths';
import type { Sponsor } from '@/components/sponsors/SponsorsProvider';
import { formatAmount } from './format';
import { drawSponsors } from './pdfSponsors';
import { supportEveryScript } from './pdfText';

/** Shape returned by `api.exports.auctionSummary`. */
type AuctionSummary = {
  tournamentName: string;
  rosterSize: number;
  teams: {
    name: string;
    captainName: string | null;
    remainingBudget: number;
    spent: number;
    playerCount: number;
    roster: { name: string; role: string | null; price: number; isCaptain: boolean }[];
  }[];
  unsold: { name: string; role: string | null }[];
};

const INK = '#0a1b3d';
const MUTED = '#4d5c78';
const ACCENT: [number, number, number] = [15, 76, 214];

/** The white and yellow logo as a PNG, since jsPDF can't draw SVG paths. */
async function logoPng(): Promise<string> {
  const height = 240;
  const width = Math.round(height * LOGO_RATIO);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${LOGO_BOX}"><path fill="#fff" d="${G}${WORDS}"/><path fill="#ddf247" d="${ONE}"/></svg>`;
  const image = new Image();
  image.src = `data:image/svg+xml,${encodeURIComponent(svg)}`;
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  canvas.getContext('2d')?.drawImage(image, 0, 0);
  return canvas.toDataURL('image/png');
}

/** jspdf-autotable records where the last table ended. */
const tableEnd = (doc: jsPDF) => (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;

/**
 * Build and download the auction-results PDF: a blue heading, the title sponsor,
 * then one block per team (captain, spend, remaining budget, full roster table),
 * any unsold players and the other sponsors. English stays crisp and selectable.
 * `supportEveryScript` draws the names Helvetica can't.
 */
export async function downloadAuctionPdf(summary: AuctionSummary, sponsors: Sponsor[]) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  supportEveryScript(doc);
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 40;
  const textWidth = pageWidth - margin * 2;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(24);
  const title: string[] = doc.splitTextToSize(summary.tournamentName, textWidth);
  const bandHeight = 124 + title.length * 28;
  doc.setFillColor(...ACCENT);
  doc.rect(0, 0, pageWidth, bandHeight, 'F');
  doc.addImage(await logoPng(), 'PNG', margin, 32, 38 * LOGO_RATIO, 38);
  doc.setTextColor('#ffffff');
  doc.text(title, margin, 108);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.text(
    `Auction results · ${summary.teams.length} teams · squads of ${summary.rosterSize}`,
    margin,
    bandHeight - 20,
  );

  let cursorY = await drawSponsors(
    doc,
    'Title sponsor',
    sponsors.filter((s) => s.isTitle),
    bandHeight + 36,
  );

  for (const team of summary.teams) {
    const captain = team.captainName ? `Captain: ${team.captainName}` : 'No captain';
    const numbers = [
      `Players: ${team.playerCount}`,
      `Spent: ${formatAmount(team.spent)}`,
      `Left: ${formatAmount(team.remainingBudget)}`,
    ].join('     ');
    const oneLine = `${captain}     ${numbers}`;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    const details: string[] =
      doc.getTextWidth(oneLine) <= textWidth ? [oneLine] : [...doc.splitTextToSize(captain, textWidth), numbers];
    const extraDetailsHeight = (details.length - 1) * doc.getLineHeight();

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    const teamName: string[] = doc.splitTextToSize(team.name, textWidth);
    const extraNameHeight = (teamName.length - 1) * doc.getLineHeight();

    // Keep a team's heading with at least its first rows on the same page.
    if (cursorY + extraNameHeight + extraDetailsHeight > doc.internal.pageSize.getHeight() - 120) {
      doc.addPage();
      cursorY = 56;
    }

    doc.setTextColor(INK);
    doc.text(teamName, margin, cursorY);
    cursorY += extraNameHeight;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(MUTED);
    doc.text(details, margin, cursorY + 16);
    cursorY += extraDetailsHeight;

    autoTable(doc, {
      startY: cursorY + 26,
      margin: { left: margin, right: margin },
      head: [['#', 'Player', 'Role', 'Price']],
      body:
        team.roster.length > 0
          ? team.roster.map((p, i) => [
              String(i + 1),
              p.isCaptain ? `${p.name}  (C)` : p.name,
              p.role ?? '',
              formatAmount(p.price),
            ])
          : [['', 'No players bought', '', '']],
      foot: team.roster.length > 0 ? [['', 'Total', '', formatAmount(team.spent)]] : undefined,
      styles: { fontSize: 9, cellPadding: 4, textColor: INK },
      headStyles: { fillColor: ACCENT, textColor: '#ffffff', fontStyle: 'bold' },
      footStyles: { fillColor: '#e4ecfd', textColor: INK, fontStyle: 'bold' },
      columnStyles: {
        0: { cellWidth: 28, halign: 'right' },
        2: { cellWidth: 130 },
        3: { halign: 'right', cellWidth: 90 },
      },
      // Column alignment only reaches the body, so line the rest up with it.
      didParseCell: ({ section, column, cell }) => {
        if (section !== 'body' && column.index === 3) cell.styles.halign = 'right';
      },
      theme: 'striped',
    });

    cursorY = tableEnd(doc) + 26;
  }

  if (summary.unsold.length > 0) {
    if (cursorY > doc.internal.pageSize.getHeight() - 120) {
      doc.addPage();
      cursorY = 56;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(INK);
    doc.text('Unsold players', margin, cursorY);
    autoTable(doc, {
      startY: cursorY + 12,
      margin: { left: margin, right: margin },
      head: [['Player', 'Role']],
      body: summary.unsold.map((p) => [p.name, p.role ?? '']),
      styles: { fontSize: 9, cellPadding: 4, textColor: INK },
      headStyles: { fillColor: [77, 92, 120], textColor: '#ffffff', fontStyle: 'bold' },
      theme: 'striped',
    });
    cursorY = tableEnd(doc) + 26;
  }

  const others = sponsors.filter((s) => !s.isTitle);
  await drawSponsors(doc, others.length === 1 ? 'Sponsor' : 'Sponsors', others, cursorY + 10);

  // Footer page numbers.
  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(MUTED);
    doc.text(`Page ${i} of ${pageCount}`, pageWidth - margin, doc.internal.pageSize.getHeight() - 20, {
      align: 'right',
    });
  }

  // Keeps the two invisible joiners some Indian names need. Cut short, because most devices allow 255 bytes and an
  // Indian letter takes three.
  const safeName = summary.tournamentName
    .replace(/[^\p{L}\p{M}\p{N}\u200c\u200d_.-]+/gu, '-')
    .slice(0, 70)
    .replace(/^[^\p{L}\p{N}]+|[-\p{Cs}]+$/gu, '');
  doc.save(`${safeName || 'auction'}-results.pdf`);
}

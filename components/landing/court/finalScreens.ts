import { ONE, ONE_BOX } from '@/components/brand/paths';
import { TEAMS } from '@/components/landing/kit';
import { BALL, COURT, INK, type Builder } from '@/components/landing/court/builder';

/* The big screen and the scorer's phone, painted to match `LiveScore`, `ChampionBanner` and `CricketPad`. */

const RED = '#e0261b';
type Moment = { score: string; need: string; key: string };
const [batting, bowling] = TEAMS;
/** The chase as the app words it: before the 4, after it, and after the 6. `key` is the one just tapped. */
const CHASE: Moment[] = [
  { score: '88/5', need: 'Need 10 from 4 balls', key: '' },
  { score: '92/5', need: 'Need 6 from 3 balls', key: '4' },
  { score: '98/5', need: 'Royals win by 5 wickets', key: '6' },
];
/** The scorer's phone lies on the court. One unit is 100 pixels of its face. */
export const PHONE = { w: 8.7, d: 13.6, h: 0.8, z: 4 };
export const KEY = { w: 250, h: 226, left: 36, top: 556, gap: 24 };
export const RUNS = ['0', '1', '2', '3', '4', '6'];
export const keyAt = (i: number) => ({
  x: KEY.left + (i % 3) * (KEY.w + KEY.gap),
  y: KEY.top + Math.floor(i / 3) * (KEY.h + KEY.gap),
});

/** A team's bib, as the app draws it. */
function bib(
  { fontFamily }: Builder,
  c: CanvasRenderingContext2D,
  t: (typeof TEAMS)[number],
  x: number,
  y: number,
  size: number,
) {
  c.fillStyle = t.bg;
  c.beginPath();
  c.roundRect(x, y, size, size, size * 0.18);
  c.fill();
  c.fillStyle = t.fg;
  c.textAlign = 'center';
  c.font = `800 condensed ${size * 0.6}px ${fontFamily}`;
  c.fillText(t.code, x + size / 2, y + size * 0.72);
}

/** Paints one picture of the big screen, on blue with a dark edge. */
const bigScreen = ({ paint }: Builder, draw: (c: CanvasRenderingContext2D, w: number, h: number) => void) =>
  paint(1600, 900, (c, w, h) => {
    c.fillStyle = INK;
    c.fillRect(0, 0, w, h);
    c.fillStyle = COURT;
    c.fillRect(22, 22, w - 44, h - 44);
    draw(c, w, h);
  });

function paintLive(builder: Builder, { score, need }: Moment) {
  const { type, body } = builder;
  return bigScreen(builder, (c, w) => {
    c.fillStyle = '#fff';
    const middle = w / 2;
    // Live, in white, because red is hard to read on blue.
    c.beginPath();
    c.roundRect(middle - 190, 76, 172, 76, 12);
    c.fill();
    c.fillStyle = RED;
    c.textAlign = 'center';
    c.font = `700 54px ${body}`;
    c.fillText('Live', middle - 104, 133);
    c.fillStyle = '#fff';
    c.textAlign = 'left';
    c.font = `700 66px ${body}`;
    c.fillText('Final', middle + 14, 136);
    [batting, bowling].forEach((t, side) => {
      const left = side === 0;
      const edge = left ? 84 : w - 84;
      bib(builder, c, t, left ? edge : edge - 104, 196, 104);
      c.fillStyle = '#fff';
      c.textAlign = left ? 'left' : 'right';
      c.font = `900 88px ${body}`;
      c.fillText(t.short, left ? edge + 128 : edge - 128, 278);
      c.fillStyle = left ? BALL : '#fff';
      const text = left ? score : '97';
      type(c, text, left ? edge - 8 : edge + 8, 640, 400, left ? 860 : 520, 'condensed');
    });
    c.fillStyle = '#fff';
    c.textAlign = 'center';
    c.font = `800 104px ${body}`;
    c.fillText(need, middle, 806);
  });
}

function paintChampions(builder: Builder) {
  const { type, body } = builder;
  return bigScreen(builder, (c) => {
    // The same banner the app puts up: the logo's 1 on a yellow tile, beside the winner.
    c.fillStyle = BALL;
    c.beginPath();
    c.roundRect(90, 150, 430, 600, 60);
    c.fill();
    c.fillStyle = INK;
    const [x, y, wide, tall] = ONE_BOX.split(' ').map(Number);
    const k = 400 / tall;
    c.save();
    c.translate(90 + (430 - wide * k) / 2, 250);
    c.scale(k, k);
    c.translate(-x, -y);
    c.fill(new Path2D(ONE));
    c.restore();
    bib(builder, c, batting, 600, 205, 110);
    c.fillStyle = '#fff';
    c.textAlign = 'left';
    c.font = `700 92px ${body}`;
    c.fillText('Champions', 740, 292);
    c.fillStyle = BALL;
    type(c, batting.short, 592, 530, 260, 920, 'semi-condensed');
    c.fillStyle = '#fff';
    c.font = `700 92px ${body}`;
    c.fillText('Won by 5 wickets', 600, 690);
  });
}

function paintPad(builder: Builder, { score, need, key }: Moment) {
  const { paint, type, body } = builder;
  return paint(PHONE.w * 100, PHONE.d * 100, (c, w, h) => {
    c.fillStyle = INK;
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#fff';
    c.fillRect(18, 18, w - 36, h - 36);
    c.fillStyle = COURT;
    c.fillRect(18, 18, w - 36, 510);
    bib(builder, c, batting, 48, 48, 96);
    c.fillStyle = '#fff';
    c.textAlign = 'left';
    c.font = `900 68px ${body}`;
    c.fillText(batting.name, 168, 120);
    c.fillStyle = BALL;
    type(c, score, 42, 382, 290, w * 0.8, 'condensed');
    c.fillStyle = '#fff';
    c.font = `800 ${need.length > 20 ? 70 : 82}px ${body}`;
    c.fillText(need, 46, 486);
    const pad = (x: number, y: number, wide: number, tall: number, bg: string, edge: string) => {
      c.fillStyle = bg;
      c.strokeStyle = edge;
      c.lineWidth = 5;
      c.beginPath();
      c.roundRect(x, y, wide, tall, 26);
      c.fill();
      c.stroke();
    };
    RUNS.forEach((run, i) => {
      const { x, y } = keyAt(i);
      const four = i > 3;
      // The key just tapped stays pressed, so it reads from across the page.
      const down = run === key;
      const [face, digit] = four ? ['#e4ecfd', COURT] : ['#fff', INK];
      pad(x, y, KEY.w, KEY.h, down ? COURT : face, four ? COURT : '#8593ac');
      c.fillStyle = down ? '#fff' : digit;
      type(c, run, x + 30, y + 176, 180, KEY.w - 40, 'condensed');
    });
    ['Wide', 'No ball', 'Wicket'].forEach((word, i) => {
      const { x, y } = keyAt(6 + i);
      const out = i === 2;
      pad(x, y, KEY.w, 176, out ? '#fde8e6' : '#fff', out ? '#bf1d1d' : '#8593ac');
      c.fillStyle = out ? '#bf1d1d' : INK;
      c.textAlign = 'center';
      c.font = `700 66px ${body}`;
      c.fillText(word, x + KEY.w / 2, y + 110);
    });
    // The bar along the bottom of a phone.
    c.fillStyle = INK;
    c.beginPath();
    c.roundRect(w / 2 - 130, h - 60, 260, 16, 8);
    c.fill();
  });
}

/** The big screen and the phone at each moment of the chase. */
export const paintFinal = (builder: Builder) => ({
  live: CHASE.map((moment, i) => (i === CHASE.length - 1 ? paintChampions(builder) : paintLive(builder, moment))),
  pads: CHASE.map((moment) => paintPad(builder, moment)),
});

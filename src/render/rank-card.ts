// Carte image d'un changement de rang (rank up / derank).
import { tierName } from '../lib/tiers.ts';
import { rankIcon } from './assets.ts';
import { C, h, renderPng, tierColor } from './engine.ts';

export interface RankCardData {
  displayName: string;
  riotId: string;
  fromTier: number;
  toTier: number;
}

const W = 1000;
const H = 300;

const cond = (size: number, weight: number, color: string, extra: Record<string, string | number> = {}) => ({
  fontFamily: 'Barlow Condensed',
  fontSize: size,
  fontWeight: weight,
  color,
  ...extra,
});

export async function renderRankCard(d: RankCardData): Promise<Buffer> {
  const up = d.toTier > d.fromTier;
  const accent = up ? C.green : C.red;
  const glow = up ? 'rgba(63,214,143,0.30)' : 'rgba(255,70,85,0.30)';
  const [fromIcon, toIcon] = await Promise.all([rankIcon(d.fromTier), rankIcon(d.toTier)]);

  const el = h(
    'div',
    {
      style: {
        display: 'flex',
        width: W,
        height: H,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: C.bg,
        backgroundImage: `radial-gradient(circle at 18% 50%, ${glow}, rgba(15,25,35,0) 42%)`,
      },
    },
    h(
      'div',
      {
        style: {
          display: 'flex',
          alignItems: 'center',
          width: W - 64,
          height: H - 64,
          backgroundColor: 'rgba(22,34,45,0.85)',
          clipPath: 'polygon(0 0, calc(100% - 30px) 0, 100% 30px, 100% 100%, 30px 100%, 0 calc(100% - 30px))',
        },
      },
      h('div', { style: { width: 8, height: H - 64, backgroundColor: accent } }),
      // icônes : ancien rang (estompé) → nouveau rang
      h(
        'div',
        { style: { display: 'flex', alignItems: 'center', width: 380, justifyContent: 'center' } },
        fromIcon ? h('img', { src: fromIcon, width: 86, height: 86, style: { opacity: 0.4 } }) : null,
        h('div', { style: cond(56, 700, accent, { margin: '0 16px', lineHeight: 1 }) }, '»'),
        toIcon ? h('img', { src: toIcon, width: 170, height: 170 }) : null,
      ),
      // textes
      h(
        'div',
        { style: { display: 'flex', flexDirection: 'column', flexGrow: 1 } },
        h('div', { style: cond(22, 700, accent, { letterSpacing: 5 }) }, up ? 'RANK UP' : 'DERANK'),
        h('div', { style: cond(66, 700, C.white, { lineHeight: 1.05 }) }, d.displayName),
        h('div', { style: { fontFamily: 'Barlow', fontSize: 18, fontWeight: 500, color: C.grey, marginBottom: 14 } }, d.riotId),
        h(
          'div',
          { style: { display: 'flex', alignItems: 'center', ...cond(28, 700, C.white, { textTransform: 'uppercase', letterSpacing: 1 }) } },
          h('div', { style: { color: tierColor(d.fromTier), opacity: 0.6 } }, tierName(d.fromTier)),
          h('div', { style: { color: accent, margin: '0 14px' } }, '»'),
          h('div', { style: { color: tierColor(d.toTier) } }, tierName(d.toTier)),
        ),
      ),
    ),
  );
  return renderPng(el, W, H);
}

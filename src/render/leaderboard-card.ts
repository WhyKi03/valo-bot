// Carte image du classement.
import { tierName } from '../lib/tiers.ts';
import { rankIcon } from './assets.ts';
import { C, h, renderPng, tierColor, type El } from './engine.ts';

export interface LeaderboardCardRow {
  displayName: string; // pseudo Discord
  riotId: string;
  tier: number | null;
  rr: number | null;
  todayRr: number;
  todayGames: number;
  avatar?: string | null; // data URI de l'avatar Discord
}

export interface LeaderboardCardData {
  rows: LeaderboardCardRow[];
  dateLabel: string; // « vendredi 5 décembre »
  timeLabel: string; // « 14:20 »
  stale?: boolean; // API en panne : dernières données connues
}

const W = 1000;
const HEADER_H = 124;
const ROW_H = 92;
const ROW_GAP = 10;
const FOOTER_H = 64;
const PAD = 36;

const cond = (size: number, weight = 700, color: string = C.white, extra: Record<string, string | number> = {}) => ({
  fontFamily: 'Barlow Condensed',
  fontSize: size,
  fontWeight: weight,
  color,
  ...extra,
});

function header(d: LeaderboardCardData): El {
  return h(
    'div',
    { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', height: HEADER_H - 24, paddingBottom: 18 } },
    h(
      'div',
      { style: { display: 'flex', flexDirection: 'column' } },
      h('div', { style: cond(18, 600, C.red, { letterSpacing: 4 }) }, 'VALO BOT  //  TRACKER'),
      h('div', { style: cond(72, 700, C.white, { lineHeight: 1, letterSpacing: 1 }) }, 'CLASSEMENT'),
    ),
    h(
      'div',
      { style: { display: 'flex', flexDirection: 'column', alignItems: 'flex-end' } },
      h('div', { style: cond(22, 600, C.white, { textTransform: 'uppercase', letterSpacing: 2 }) }, d.dateLabel),
      h(
        'div',
        { style: cond(18, 500, d.stale ? C.red : C.grey, { letterSpacing: 2 }) },
        d.stale ? `API INDISPONIBLE · DONNÉES DE ${d.timeLabel}` : `MIS À JOUR À ${d.timeLabel}`,
      ),
    ),
  );
}

function rrBar(rr: number, color: string): El {
  const pct = Math.max(0, Math.min(100, rr));
  return h(
    'div',
    { style: { display: 'flex', width: 130, height: 6, backgroundColor: C.dim } },
    h('div', { style: { width: `${pct}%`, height: 6, backgroundColor: color } }),
  );
}

function todayPill(r: LeaderboardCardRow): El {
  if (r.todayGames === 0) {
    return h('div', { style: { display: 'flex', width: 110, justifyContent: 'center', ...cond(26, 600, C.dim) } }, '—');
  }
  const up = r.todayRr >= 0;
  return h(
    'div',
    { style: { display: 'flex', flexDirection: 'column', alignItems: 'center', width: 110 } },
    h(
      'div',
      {
        style: {
          display: 'flex',
          padding: '2px 14px',
          backgroundColor: up ? C.greenBg : C.redBg,
          ...cond(30, 700, up ? C.green : C.red),
        },
      },
      `${up ? '+' : ''}${r.todayRr}`,
    ),
    h('div', { style: cond(14, 600, C.grey, { letterSpacing: 2, marginTop: 4 }) }, `${r.todayGames} PARTIE${r.todayGames > 1 ? 'S' : ''}`),
  );
}

function row(r: LeaderboardCardRow, i: number, icon: string | null): El {
  const first = i === 0;
  const color = tierColor(r.tier);
  const ranked = r.tier != null && r.tier >= 3;
  return h(
    'div',
    {
      style: {
        display: 'flex',
        alignItems: 'center',
        height: ROW_H,
        marginBottom: ROW_GAP,
        backgroundColor: first ? C.panelHi : C.panel,
        // coin supérieur droit coupé en biseau
        clipPath: 'polygon(0 0, calc(100% - 22px) 0, 100% 22px, 100% 100%, 0 100%)',
      },
    },
    // barre d'accent
    h('div', { style: { width: 6, height: ROW_H, backgroundColor: first ? C.red : color, opacity: first ? 1 : 0.55 } }),
    // position
    h(
      'div',
      { style: { display: 'flex', width: 92, justifyContent: 'center', ...cond(46, 700, first ? C.red : i < 3 ? C.white : C.grey) } },
      String(i + 1).padStart(2, '0'),
    ),
    // icône de rang
    icon
      ? h('img', { src: icon, width: 66, height: 66, style: { marginRight: 22 } })
      : h('div', { style: { width: 66, height: 66, marginRight: 22 } }),
    // pseudo + Riot ID
    h(
      'div',
      { style: { display: 'flex', flexDirection: 'column', flexGrow: 1, minWidth: 0 } },
      h('div', { style: cond(32, 600, C.white, { lineHeight: 1.1 }) }, r.displayName),
      h('div', { style: { fontFamily: 'Barlow', fontSize: 17, fontWeight: 500, color: C.grey, marginTop: 2 } }, r.riotId),
    ),
    // rang + barre de RR
    h(
      'div',
      { style: { display: 'flex', flexDirection: 'column', width: 230 } },
      h('div', { style: cond(24, 700, ranked ? color : C.grey, { textTransform: 'uppercase', letterSpacing: 1 }) }, tierName(r.tier)),
      ranked
        ? h(
            'div',
            { style: { display: 'flex', alignItems: 'center', marginTop: 6 } },
            rrBar(r.rr ?? 0, color),
            h('div', { style: cond(18, 600, C.white, { marginLeft: 12, whiteSpace: 'nowrap' }) }, `${r.rr} RR`),
          )
        : null,
    ),
    // bilan du jour
    h('div', { style: { display: 'flex', marginRight: 22 } }, todayPill(r)),
  );
}

export async function renderLeaderboardCard(d: LeaderboardCardData): Promise<Buffer> {
  const icons = await Promise.all(d.rows.map((r) => rankIcon(r.tier)));
  const rowsH = Math.max(d.rows.length, 1) * (ROW_H + ROW_GAP);
  const height = PAD + HEADER_H + rowsH + FOOTER_H;

  const el = h(
    'div',
    {
      style: {
        display: 'flex',
        flexDirection: 'column',
        width: W,
        height,
        // pas de padding horizontal ici (il s'ajouterait à la largeur) : marges sur le conteneur intérieur
        paddingTop: PAD,
        alignItems: 'center',
        backgroundColor: C.bg,
        backgroundImage: 'radial-gradient(circle at 0% 0%, rgba(255,70,85,0.18), rgba(15,25,35,0) 45%)',
      },
    },
    h(
      'div',
      { style: { display: 'flex', flexDirection: 'column', width: W - 2 * PAD } },
    header(d),
    // séparateur rouge
    h('div', { style: { display: 'flex', height: 3, backgroundColor: C.red, marginBottom: 24, width: 140 } }),
    ...(d.rows.length
      ? d.rows.map((r, i) => row(r, i, icons[i] ?? null))
      : [h('div', { style: cond(28, 600, C.grey, { height: ROW_H }) }, 'Personne n’a encore lié de compte — /link Pseudo#TAG')]),
    h(
      'div',
      { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', height: FOOTER_H - 10, ...cond(15, 600, C.dim, { letterSpacing: 3 }) } },
      h('div', {}, 'COMPTES PRINCIPAUX · RANG PUIS RR'),
      h('div', {}, '« AUJOURD’HUI » = DEPUIS 6H'),
    ),
    ),
  );
  return renderPng(el, W, height);
}

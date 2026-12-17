// Carte image du récap de soirée.
import { rankIcon } from './assets.ts';
import { C, h, renderPng, type El } from './engine.ts';

export interface RecapCardAccount {
  riotId: string;
  tier: number | null;
  rr: number;
  wins: number;
  games: number;
}

export interface RecapCardPlayer {
  displayName: string;
  rr: number;
  wins: number;
  games: number;
  kills: number;
  deaths: number;
  assists: number;
  accounts: RecapCardAccount[];
}

export interface RecapCardData {
  title: string; // « RÉCAP DE LA SOIRÉE » ou « RÉCAP EN COURS »
  dateLabel: string;
  players: RecapCardPlayer[]; // triés par RR
}

const W = 1000;
const PAD = 36;
const INNER = W - 2 * PAD;
const HEADER_H = 124;
const STATS_H = 96;
const ROW_H = 96;
const ROW_GAP = 10;
const HIGHLIGHT_H = 118;
const FOOTER_H = 56;

const cond = (size: number, weight: number, color: string, extra: Record<string, string | number> = {}) => ({
  fontFamily: 'Barlow Condensed',
  fontSize: size,
  fontWeight: weight,
  color,
  ...extra,
});
const signed = (n: number) => (n > 0 ? `+${n}` : `${n}`);
const kd = (p: { kills: number; deaths: number }) => p.kills / Math.max(p.deaths, 1);
const kda = (p: { kills: number; deaths: number; assists: number }) => `${p.kills}/${p.deaths}/${p.assists}`;

function stat(label: string, value: string, color: string = C.white): El {
  return h(
    'div',
    { style: { display: 'flex', flexDirection: 'column', flexGrow: 1, paddingLeft: 22, borderLeft: `3px solid ${C.dim}` } },
    h('div', { style: cond(15, 600, C.grey, { letterSpacing: 3 }) }, label),
    h('div', { style: cond(44, 700, color, { lineHeight: 1.1 }) }, value),
  );
}

/** Petits carrés victoire/défaite (max 12 affichés) */
function winLossSquares(wins: number, games: number): El {
  const shown = Math.min(games, 12);
  const w = Math.round((wins / Math.max(games, 1)) * shown);
  return h(
    'div',
    { style: { display: 'flex', marginTop: 8 } },
    ...Array.from({ length: shown }, (_, i) =>
      h('div', { style: { width: 12, height: 12, marginRight: 4, backgroundColor: i < w ? C.green : C.red, opacity: i < w ? 0.9 : 0.75 } }),
    ),
  );
}

/** Libellés des comptes : sans le #tag si la ligne est trop longue pour la colonne (416 px) */
function accountLabels(accounts: RecapCardAccount[]): string[] {
  if (accounts.length === 1) return [accounts[0]!.riotId];
  const full = accounts.map((a) => `${a.riotId} ${signed(a.rr)}`);
  const width = full.reduce((n, l) => n + 42 + l.length * 8, 0); // icône + marges, puis ~8 px par caractère
  return width <= 416 ? full : accounts.map((a) => `${a.riotId.split('#')[0]} ${signed(a.rr)}`);
}

function playerRow(p: RecapCardPlayer, icons: (string | null)[]): El {
  const up = p.rr >= 0;
  const accounts = p.accounts.slice(0, 3);
  const labels = accountLabels(accounts);
  return h(
    'div',
    {
      style: {
        display: 'flex',
        alignItems: 'center',
        height: ROW_H,
        marginBottom: ROW_GAP,
        backgroundColor: C.panel,
        clipPath: 'polygon(0 0, calc(100% - 22px) 0, 100% 22px, 100% 100%, 0 100%)',
      },
    },
    h('div', { style: { width: 6, flexShrink: 0, height: ROW_H, backgroundColor: up ? C.green : C.red, opacity: 0.8 } }),
    // RR de la soirée
    h(
      'div',
      { style: { display: 'flex', width: 150, flexShrink: 0, justifyContent: 'center', ...cond(46, 700, up ? C.green : C.red) } },
      signed(p.rr),
    ),
    // pseudo + comptes
    h(
      'div',
      { style: { display: 'flex', flexDirection: 'column', flexGrow: 1, flexBasis: 0, minWidth: 0, overflow: 'hidden' } },
      h('div', { style: cond(32, 600, C.white, { lineHeight: 1.1, whiteSpace: 'nowrap' }) }, p.displayName),
      h(
        'div',
        { style: { display: 'flex', alignItems: 'center', marginTop: 4 } },
        ...accounts.flatMap((_, i) => [
          icons[i] ? h('img', { src: icons[i], width: 22, height: 22, style: { marginRight: 6, flexShrink: 0 } }) : null,
          h(
            'div',
            { style: { fontFamily: 'Barlow', fontSize: accounts.length > 2 ? 14 : 16, fontWeight: 500, color: C.grey, marginRight: accounts.length > 2 ? 10 : 14, whiteSpace: 'nowrap', flexShrink: 0 } },
            labels[i]!,
          ),
        ]),
      ),
    ),
    // K/D/A
    h(
      'div',
      { style: { display: 'flex', flexDirection: 'column', width: 132, flexShrink: 0, marginRight: 18 } },
      h('div', { style: cond(26, 700, C.white, { letterSpacing: 1 }) }, kda(p)),
      h('div', { style: cond(16, 600, C.grey, { letterSpacing: 1 }) }, `${kd(p).toFixed(2)} K/D`),
    ),
    // bilan V/D
    h(
      'div',
      { style: { display: 'flex', flexDirection: 'column', width: 192, flexShrink: 0, marginRight: 14 } },
      h(
        'div',
        { style: cond(26, 700, C.white, { letterSpacing: 1 }) },
        `${p.wins}V – ${p.games - p.wins}D`,
      ),
      winLossSquares(p.wins, p.games),
    ),
  );
}

function highlight(label: string, p: RecapCardPlayer, color: string, first: boolean): El {
  return h(
    'div',
    {
      style: {
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        width: (INNER - 16) / 2 - 52, // hors padding (content-box)
        flexShrink: 0,
        marginRight: first ? 16 : 0,
        height: HIGHLIGHT_H - 16,
        padding: '0 26px',
        backgroundColor: C.panel,
        borderTop: `4px solid ${color}`,
      },
    },
    h('div', { style: cond(16, 700, color, { letterSpacing: 4 }) }, label),
    h(
      'div',
      { style: { display: 'flex', alignItems: 'baseline', marginTop: 4, width: '100%' } },
      h('div', { style: cond(p.displayName.length > 10 ? 28 : 36, 700, C.white, { marginRight: 14, minWidth: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }) }, p.displayName),
      h('div', { style: cond(26, 600, C.grey, { whiteSpace: 'nowrap', flexShrink: 0 }) }, `${kd(p).toFixed(2)} K/D · ${kda(p)}`),
    ),
  );
}

export async function renderRecapCard(d: RecapCardData): Promise<Buffer> {
  const icons = await Promise.all(d.players.map((p) => Promise.all(p.accounts.slice(0, 3).map((a) => rankIcon(a.tier)))));
  const games = d.players.reduce((n, p) => n + p.games, 0);
  const wins = d.players.reduce((n, p) => n + p.wins, 0);
  const net = d.players.reduce((n, p) => n + p.rr, 0);
  const showHighlights = d.players.length >= 2;
  const byKd = [...d.players].sort((a, b) => kd(b) - kd(a));

  const height =
    PAD + HEADER_H + STATS_H + 24 + Math.max(d.players.length, 1) * (ROW_H + ROW_GAP) + (showHighlights ? HIGHLIGHT_H : 0) + FOOTER_H;

  const el = h(
    'div',
    {
      style: {
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        width: W,
        height,
        paddingTop: PAD,
        backgroundColor: C.bg,
        backgroundImage: 'radial-gradient(circle at 100% 0%, rgba(255,70,85,0.16), rgba(15,25,35,0) 45%)',
      },
    },
    h(
      'div',
      { style: { display: 'flex', flexDirection: 'column', width: INNER } },
      // en-tête
      h(
        'div',
        { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', height: HEADER_H - 24, paddingBottom: 18 } },
        h(
          'div',
          { style: { display: 'flex', flexDirection: 'column' } },
          h('div', { style: cond(18, 600, C.red, { letterSpacing: 4 }) }, 'VALO BOT  //  TRACKER'),
          h('div', { style: cond(64, 700, C.white, { lineHeight: 1, letterSpacing: 1 }) }, d.title),
        ),
        h('div', { style: cond(22, 600, C.white, { textTransform: 'uppercase', letterSpacing: 2 }) }, d.dateLabel),
      ),
      h('div', { style: { display: 'flex', height: 3, backgroundColor: C.red, marginBottom: 24, width: 140 } }),
      // chiffres clés
      h(
        'div',
        { style: { display: 'flex', height: STATS_H - 20, marginBottom: 20 } },
        stat('PARTIES', String(games)),
        stat('VICTOIRES', `${wins}/${games}`),
        stat('BILAN RR (TOUS)', signed(net), net >= 0 ? C.green : C.red),
        stat('JOUEURS', String(d.players.length)),
      ),
      ...(d.players.length
        ? d.players.map((p, i) => playerRow(p, icons[i] ?? []))
        : [h('div', { style: cond(28, 600, C.grey, { height: ROW_H }) }, 'Aucune partie classée aujourd’hui.')]),
      showHighlights
        ? h(
            'div',
            { style: { display: 'flex', justifyContent: 'space-between', marginTop: 8, height: HIGHLIGHT_H - 8 } },
            highlight('MEILLEUR K/D', byKd[0]!, C.green, true),
            highlight('PIRE K/D', byKd.at(-1)!, C.red, false),
          )
        : null,
      h(
        'div',
        { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', height: FOOTER_H, ...cond(15, 600, C.dim, { letterSpacing: 3 }) } },
        h('div', {}, 'PARTIES CLASSÉES · TOUS LES COMPTES'),
        h('div', {}, 'JOURNÉE DE 6H À 6H'),
      ),
    ),
  );
  return renderPng(el, W, height);
}

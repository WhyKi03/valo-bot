// Maquettes avec des données fictives : node src/render/preview.ts <dossier de sortie>
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderLeaderboardCard } from './leaderboard-card.ts';
import { renderRankCard } from './rank-card.ts';
import { renderRecapCard } from './recap-card.ts';

const out = process.argv[2] ?? '.';

async function save(name: string, render: () => Promise<Buffer>) {
  const t0 = performance.now();
  const png = await render();
  writeFileSync(join(out, name), png);
  console.log(`${name} : ${png.length} octets en ${Math.round(performance.now() - t0)} ms`);
}

await save('leaderboard.png', () =>
  renderLeaderboardCard({
    dateLabel: 'vendredi 5 décembre',
    timeLabel: '23:42',
    rows: [
      { displayName: 'WhyRoX_', riotId: 'Ice Cream#TEA', tier: 21, rr: 8, todayRr: 47, todayGames: 4 },
      { displayName: 'IZwoX_', riotId: 'IZwoX#PEACE', tier: 19, rr: 73, todayRr: 12, todayGames: 3 },
      { displayName: 'Kaïros', riotId: 'Kairos#EUW', tier: 17, rr: 41, todayRr: -18, todayGames: 2 },
      { displayName: 'Mehdi', riotId: 'mhd#0007', tier: 15, rr: 95, todayRr: 0, todayGames: 0 },
      { displayName: 'Lou', riotId: 'loulou#1234', tier: 12, rr: 22, todayRr: -36, todayGames: 5 },
      { displayName: 'Sami', riotId: 'Sam The Smurf#BOBA', tier: null, rr: null, todayRr: 0, todayGames: 0 },
    ],
  }),
);

await save('rankup.png', () => renderRankCard({ displayName: 'WhyRoX_', riotId: 'Ice Cream#TEA', fromTier: 20, toTier: 21 }));
await save('derank.png', () => renderRankCard({ displayName: 'Lou', riotId: 'loulou#1234', fromTier: 12, toTier: 11 }));

await save('recap.png', () =>
  renderRecapCard({
    title: 'RÉCAP DE LA SOIRÉE',
    dateLabel: 'vendredi 5 décembre',
    players: [
      {
        displayName: 'WhyRoX_', rr: 47, wins: 4, games: 5, kills: 98, deaths: 71, assists: 34,
        accounts: [
          { riotId: 'Ice Cream#TEA', tier: 21, rr: 33, wins: 3, games: 4 },
          { riotId: 'YummyX#BOBA', tier: 18, rr: 14, wins: 1, games: 1 },
        ],
      },
      { displayName: 'IZwoX_', rr: 12, wins: 2, games: 3, kills: 51, deaths: 47, assists: 22, accounts: [{ riotId: 'IZwoX#PEACE', tier: 19, rr: 12, wins: 2, games: 3 }] },
      { displayName: 'Kaïros', rr: -18, wins: 1, games: 3, kills: 40, deaths: 52, assists: 31, accounts: [{ riotId: 'Kairos#EUW', tier: 17, rr: -18, wins: 1, games: 3 }] },
      { displayName: 'Lou', rr: -36, wins: 1, games: 5, kills: 55, deaths: 84, assists: 104, accounts: [{ riotId: 'loulou#1234', tier: 12, rr: -36, wins: 1, games: 5 }] },
    ],
  }),
);

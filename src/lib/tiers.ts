// Rangs compétitifs (identiques à valorant-api.com/v1/competitivetiers, vérifié le 2026-12-05).
const DIVISIONS = ['Fer', 'Bronze', 'Argent', 'Or', 'Platine', 'Diamant', 'Ascendant', 'Immortel'];

export function tierName(tier: number | null | undefined): string {
  if (tier == null || tier < 3) return 'Non classé';
  if (tier >= 27) return 'Radiant';
  const division = DIVISIONS[Math.floor((tier - 3) / 3)];
  return `${division} ${((tier - 3) % 3) + 1}`;
}

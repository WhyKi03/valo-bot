// Images externes (valorant-api.com, sans clé), mises en cache en mémoire sous forme de data URI.
// En cas de panne : null, et la carte s'affiche sans l'image.

const cache = new Map<string, Promise<string | null>>();

async function toDataUri(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(8_000) });
    if (!res.ok) return null;
    const type = res.headers.get('content-type') ?? 'image/png';
    return `data:${type};base64,${Buffer.from(await res.arrayBuffer()).toString('base64')}`;
  } catch {
    return null;
  }
}

/** Télécharge une image une seule fois, puis la sert depuis le cache (un échec n'est pas mis en cache). */
export function cachedImage(url: string): Promise<string | null> {
  let p = cache.get(url);
  if (!p) {
    p = toDataUri(url).then((v) => {
      if (!v) cache.delete(url);
      return v;
    });
    cache.set(url, p);
  }
  return p;
}

let tierIcons: Promise<Map<number, string>> | null = null;

async function loadTierIcons(): Promise<Map<number, string>> {
  const res = await fetch('https://valorant-api.com/v1/competitivetiers', { signal: AbortSignal.timeout(10_000) });
  const episodes = ((await res.json()) as { data: { tiers: { tier: number; largeIcon: string | null }[] }[] }).data;
  return new Map((episodes.at(-1)?.tiers ?? []).filter((t) => t.largeIcon).map((t) => [t.tier, t.largeIcon!]));
}

/** Icône de rang (data URI) ou null */
export async function rankIcon(tier: number | null | undefined): Promise<string | null> {
  tierIcons ??= loadTierIcons().catch(() => {
    tierIcons = null; // on réessaiera la prochaine fois
    return new Map();
  });
  const url = (await tierIcons).get(tier != null && tier >= 3 ? tier : 0);
  return url ? cachedImage(url) : null;
}

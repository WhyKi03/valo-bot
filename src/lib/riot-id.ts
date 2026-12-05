export interface RiotId {
  name: string;
  tag: string;
}

/**
 * "Pseudo#TAG" → { name, tag }. Le pseudo peut contenir des espaces et des accents :
 * on coupe sur le dernier #. Pseudo : 3-16 caractères, tag : 3-5 lettres ou chiffres.
 */
export function parseRiotId(input: string): RiotId | null {
  const value = input.trim();
  const hash = value.lastIndexOf('#');
  if (hash === -1) return null;
  const name = value.slice(0, hash).trim();
  const tag = value.slice(hash + 1).trim();
  if (name.length < 3 || name.length > 16 || name.includes('#')) return null;
  if (!/^[\p{L}\p{N}]{3,5}$/u.test(tag)) return null;
  return { name, tag };
}

export const formatRiotId = (a: RiotId) => `${a.name}#${a.tag}`;

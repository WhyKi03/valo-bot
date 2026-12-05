// Moteur de rendu des cartes : arbre « HTML/CSS » → SVG (satori) → PNG (resvg).
import { readFileSync } from 'node:fs';
import { Resvg } from '@resvg/resvg-js';
import satori from 'satori';

export type Style = Record<string, string | number>;
export interface El {
  type: string;
  props: { style?: Style; children?: Child | Child[]; [key: string]: unknown };
}
type Child = El | string | number | null | undefined | false;

/** Petit équivalent de JSX : h('div', { style }, ...enfants) */
export function h(type: string, props: El['props'] | null, ...children: Child[]): El {
  const kids = children.flat().filter((c) => c !== null && c !== undefined && c !== false);
  return { type, props: { ...props, children: kids.length === 1 ? kids[0] : kids } };
}

const fontDir = new URL('../../assets/fonts/', import.meta.url);
const font = (file: string) => readFileSync(new URL(file, fontDir));
const FONTS = [
  { name: 'Barlow Condensed', data: font('BarlowCondensed-Medium.ttf'), weight: 500 as const, style: 'normal' as const },
  { name: 'Barlow Condensed', data: font('BarlowCondensed-SemiBold.ttf'), weight: 600 as const, style: 'normal' as const },
  { name: 'Barlow Condensed', data: font('BarlowCondensed-Bold.ttf'), weight: 700 as const, style: 'normal' as const },
  { name: 'Barlow', data: font('Barlow-Medium.ttf'), weight: 500 as const, style: 'normal' as const },
  { name: 'Barlow', data: font('Barlow-SemiBold.ttf'), weight: 600 as const, style: 'normal' as const },
];

/** Rend un élément en PNG. scale = 2 pour une image nette sur les écrans Retina. */
export async function renderPng(el: El, width: number, height: number, scale = 2): Promise<Buffer> {
  const svg = await satori(el as never, { width, height, fonts: FONTS });
  return new Resvg(svg, { fitTo: { mode: 'width', value: width * scale } }).render().asPng();
}

// Palette commune (celle de l'avatar)
export const C = {
  bg: '#0F1923',
  panel: '#16222D',
  panelHi: '#1C2A36',
  red: '#FF4655',
  white: '#ECE8E1',
  grey: '#8B97A3',
  dim: '#4A5763',
  green: '#3FD68F',
  greenBg: 'rgba(63, 214, 143, 0.14)',
  redBg: 'rgba(255, 70, 85, 0.14)',
};

/** Couleur d'accent par division (Fer → Radiant) */
export function tierColor(tier: number | null | undefined): string {
  if (tier == null || tier < 3) return C.grey;
  const colors = ['#9A9A9A', '#B8834C', '#D3DBE3', '#F0C94F', '#45C6CE', '#C496F5', '#41D795', '#F05A66'];
  return tier >= 27 ? '#FFF1A8' : (colors[Math.floor((tier - 3) / 3)] ?? C.grey);
}

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync('src/styles/tokens.css', 'utf8');

function color(name: string, mode: 'light' | 'dark'): string {
  const value = css.match(new RegExp(`--${name}: ([^;]+);`))?.[1];
  if (!value) throw new Error(`missing --${name}`);
  const [light, dark = light] = value.match(/#[0-9a-f]{6}/g) ?? [];
  return mode === 'light' ? light! : dark!;
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

function contrast(a: string, b: string): number {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (high! + 0.05) / (low! + 0.05);
}

const pairs = [
  ['ink', 'bg'],
  ['ink', 'panel'],
  ['ink', 'mark'],
  ['ink', 'hit'],
  ['blue', 'mark'],
  ['soft', 'bg'],
  ['soft', 'panel'],
  ['red', 'bg'],
  ['blue', 'bg'],
  ['on-accent', 'accent'],
] as const;

describe.each(['light', 'dark'] as const)('%s mode', (mode) => {
  it.each(pairs)('%s on %s is at least 4.5:1', (text, background) => {
    expect(contrast(color(text, mode), color(background, mode))).toBeGreaterThanOrEqual(4.5);
  });
});

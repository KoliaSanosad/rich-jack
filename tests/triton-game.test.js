import { describe, expect, it } from 'vitest';
import { GAMES, gameById } from '../src/games/registry.js';

describe('Triton UI registration', () => {
  it('registers Triton as the third independent slot without replacing existing games', () => {
    expect(GAMES.map((game) => game.id)).toEqual(['nebesny', 'western', 'triton']);
    expect(gameById('triton')).toMatchObject({ id: 'triton', category: 'slots' });
  });

  it('uses local SVG artwork for the lobby preview and game icon', () => {
    const triton = gameById('triton');
    expect(triton.icon).toContain('<svg');
    expect(triton.preview).toHaveLength(3);
    expect(triton.preview.every((markup) => markup.includes('<svg'))).toBe(true);
    expect(triton.preview.join('')).not.toContain('https://');
  });
});

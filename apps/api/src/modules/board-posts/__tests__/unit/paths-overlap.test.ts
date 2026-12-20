import { describe, expect, it } from 'bun:test';
import { pathsOverlap } from '../../service';

describe('pathsOverlap', () => {
  it('matches a path, what is under it and the whole repo, not a sibling with the same prefix', () => {
    expect(pathsOverlap('src/api', 'src/api')).toBe(true);
    expect(pathsOverlap('src/api/', './src/api/app.ts')).toBe(true);
    expect(pathsOverlap('src/api/app.ts', 'src/api')).toBe(true);
    expect(pathsOverlap('./', 'docs')).toBe(true);
    expect(pathsOverlap('src/api', 'src/apiv2')).toBe(false);
    expect(pathsOverlap('src/apiv2/x.ts', 'src/api')).toBe(false);
  });
});

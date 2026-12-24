import { describe, expect, it } from 'vitest';
import { withBase } from '../../src/lib/url';

describe('withBase', () => {
  it.each([
    ['/', '/ai-engineering', '/ai-engineering/'],
    ['', '/ai-engineering', '/ai-engineering/'],
    ['/toc/', '/ai-engineering', '/ai-engineering/toc/'],
    ['toc/', '/ai-engineering/', '/ai-engineering/toc/'],
    ['/toc/#part-8', '/ai-engineering', '/ai-engineering/toc/#part-8'],
    ['/toc/', '/', '/toc/'],
    ['/', '/', '/'],
  ])('path %j with base %j gives %j', (path, base, expected) => {
    expect(withBase(path, base)).toBe(expected);
  });
});

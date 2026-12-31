import { describe, it, expect } from 'vitest';
import { paginate } from '../src/lib/paginate.js';

describe('pagination', () => {
  const items = Array.from({ length: 20 }, (_, i) => i + 1);

  it('cuts the list and keeps the search in the links', () => {
    const p = paginate(items, { q: 'ali', page: '2' }, '/coordinator/users', 8);
    expect(p.items).toEqual([9, 10, 11, 12, 13, 14, 15, 16]);
    expect(p.prev).toBe('/coordinator/users?q=ali');
    expect(p.next).toBe('/coordinator/users?q=ali&page=3');
  });

  it('stays in range for a bad page number', () => {
    expect(paginate(items, { page: '99' }, '/x', 8).items).toEqual([17, 18, 19, 20]);
    expect(paginate(items, { page: 'abc' }, '/x', 8).items[0]).toBe(1);
  });
});

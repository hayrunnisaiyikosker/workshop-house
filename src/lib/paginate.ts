/** Cuts a list into pages and builds the links, keeping the other query parameters (search, filters). */
export function paginate<T>(items: T[], query: Record<string, unknown>, path: string, size: number) {
  const pages = Math.max(1, Math.ceil(items.length / size));
  const asked = Number(query['page']);
  const page = Number.isInteger(asked) && asked > 0 ? Math.min(asked, pages) : 1;

  const href = (n: number) => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) {
      if (key !== 'page' && typeof value === 'string' && value) params.set(key, value);
    }
    if (n > 1) params.set('page', String(n));
    const text = params.toString();
    return text ? `${path}?${text}` : path;
  };

  return {
    items: items.slice((page - 1) * size, page * size),
    total: items.length,
    first: items.length ? (page - 1) * size + 1 : 0,
    last: Math.min(page * size, items.length),
    pages,
    prev: page > 1 ? href(page - 1) : null,
    next: page < pages ? href(page + 1) : null,
    links: Array.from({ length: pages }, (_, i) => ({ n: i + 1, href: href(i + 1), current: i + 1 === page })),
  };
}

export function deriveCategory(title: string): string {
  const lower = title.toLowerCase();
  if (/knit|textile|sew|weave|fiber|embroider/.test(lower)) return 'Knitting & Textiles';
  if (/glass|ceramic|pottery|clay|mosaic/.test(lower)) return 'Glass & Ceramics';
  if (/paint|watercolor|acrylic|draw|sketch/.test(lower)) return 'Painting';
  return 'Other';
}

const PHOTOS: Record<string, string> = {
  'Knitting & Textiles': 'knitting.jpg',
  'Glass & Ceramics': 'stained-glass.jpg',
  Painting: 'painting.jpg',
  Other: 'other.jpg',
};

/** The course's own image if it has one, otherwise the category photo. */
export function sessionPhoto(title: string, courseImage: string, fallback: string): string {
  if (courseImage && courseImage !== fallback) return courseImage;
  return `/images/workshops/${PHOTOS[deriveCategory(title)] ?? 'other.jpg'}`;
}

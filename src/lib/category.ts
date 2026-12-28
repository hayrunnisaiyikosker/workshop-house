export function deriveCategory(title: string): string {
  const lower = title.toLowerCase();
  if (/children|kids/.test(lower)) return 'Children’s Crafts';
  if (/family/.test(lower)) return 'Family Workshops';
  if (/wreath|seasonal|winter|spring/.test(lower)) return 'Seasonal Workshops';
  if (/pottery|wheel/.test(lower)) return 'Pottery';
  if (/jewel|silver|bead/.test(lower)) return 'Jewellery Making';
  if (/wood|carv/.test(lower)) return 'Woodworking';
  if (/photo/.test(lower)) return 'Photography';
  if (/writing|story|poetry/.test(lower)) return 'Creative Writing';
  if (/knit|textile|sew|weave|fiber|embroider/.test(lower)) return 'Knitting & Textiles';
  if (/glass|ceramic|pottery|clay|mosaic/.test(lower)) return 'Glass & Ceramics';
  if (/paint|watercolor|acrylic|draw|sketch/.test(lower)) return 'Painting';
  return 'Other';
}

const PHOTOS: Record<string, string> = {
  'Knitting & Textiles': 'knitting.jpg',
  'Glass & Ceramics': 'stained-glass.jpg',
  Painting: 'painting.jpg',
  Pottery: 'pottery.jpg',
  Other: 'other.jpg',
};

/** The course's own image if it has one, otherwise the category photo. */
export function sessionPhoto(title: string, courseImage: string, fallback: string): string {
  if (courseImage && courseImage !== fallback) return courseImage;
  return `/images/workshops/${PHOTOS[deriveCategory(title)] ?? 'other.jpg'}`;
}

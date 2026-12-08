/**
 * The JM Masala product catalogue: the only product names the app accepts (products, buyers' interests, inquiries, quotations) and the
 * category of each. Names and categories only; everything commercial (grades, purity, GST, prices) is entered per product record and
 * only when verified. Black Pepper and Curry Leaf are deliberately not in the list. Keep it in step with api/src/catalogue.ts.
 */
export const APPROVED_PRODUCT_NAMES = [
  'Cumin Seeds',
  'Coriander Seeds',
  'Fennel Seeds',
  'Fenugreek Seeds',
  'Mustard Seeds',
  'Sesame Seeds',
  'Ajwain Seeds',
  'Psyllium Husk (Isabgol)',
  'Turmeric',
  'Turmeric Powder',
  'Red Chili Powder',
  'Dry Ginger Slices',
  'Dry Ginger Powder',
  'Nigella Seeds',
  'Red Chili Whole',
  'Cumin Powder',
  'Coriander Powder',
  'Fenugreek Powder',
  'Dehydrated Red Onion',
  'Dehydrated White Onion',
  'Garlic Flakes',
  'Cardamom',
  'Fennel Powder',
  // added 2026-12-08 so every product on the website's quote form exists in the CRM (owner decision); base records with no grades, GST % or HS code until verified
  'Dehydrated Pink Onion Flakes',
  'Dehydrated White Onion Chopped',
  'Dehydrated White Onion Granules',
  'Dehydrated White Onion Powder',
  'Dehydrated Garlic Chopped',
  'Fried Onion',
  'Psyllium Seeds',
  // added 2026-12-09: the website lists every dehydrated form (owner confirmed all forms are made); base records with no grades, GST % or HS code until verified
  'Dehydrated White Onion Minced',
  'Dehydrated Garlic Minced',
  'Dehydrated Garlic Granules',
  'Dehydrated Garlic Powder',
] as const;

export type ProductName = (typeof APPROVED_PRODUCT_NAMES)[number];

/** The category of each product (the API sets the same one on the record). */
export const PRODUCT_CATEGORY: Record<ProductName, string> = {
  'Cumin Seeds': 'Whole Spices',
  'Coriander Seeds': 'Whole Spices',
  'Fennel Seeds': 'Whole Spices',
  'Fenugreek Seeds': 'Whole Spices',
  'Mustard Seeds': 'Whole Spices',
  'Sesame Seeds': 'Oilseeds',
  'Ajwain Seeds': 'Whole Spices',
  'Psyllium Husk (Isabgol)': 'Seeds & Plant Products',
  'Turmeric': 'Whole Spices',
  'Turmeric Powder': 'Ground Spices',
  'Red Chili Powder': 'Ground Spices',
  'Dry Ginger Slices': 'Dried Spices',
  'Dry Ginger Powder': 'Ground Spices',
  'Nigella Seeds': 'Whole Spices',
  'Red Chili Whole': 'Whole Spices',
  'Cumin Powder': 'Ground Spices',
  'Coriander Powder': 'Ground Spices',
  'Fenugreek Powder': 'Ground Spices',
  'Dehydrated Red Onion': 'Dehydrated Products',
  'Dehydrated White Onion': 'Dehydrated Products',
  'Garlic Flakes': 'Dehydrated Products',
  'Cardamom': 'Whole Spices',
  'Fennel Powder': 'Ground Spices',
  'Dehydrated Pink Onion Flakes': 'Dehydrated Products',
  'Dehydrated White Onion Chopped': 'Dehydrated Products',
  'Dehydrated White Onion Granules': 'Dehydrated Products',
  'Dehydrated White Onion Powder': 'Dehydrated Products',
  'Dehydrated Garlic Chopped': 'Dehydrated Products',
  'Fried Onion': 'Dehydrated Products',
  'Psyllium Seeds': 'Seeds & Plant Products',
  'Dehydrated White Onion Minced': 'Dehydrated Products',
  'Dehydrated Garlic Minced': 'Dehydrated Products',
  'Dehydrated Garlic Granules': 'Dehydrated Products',
  'Dehydrated Garlic Powder': 'Dehydrated Products',
};

/**
 * Whether the text is a catalogue product: matched without case, exactly first, then without one trailing note in brackets
 * ("Cumin Seeds (Europe)" counts as Cumin Seeds; "Psyllium Husk (Isabgol)" is itself).
 */
export const isApprovedProduct = (name: string) => {
  const find = (s: string) => APPROVED_PRODUCT_NAMES.some((approved) => approved.toLocaleLowerCase() === s.trim().toLocaleLowerCase());
  return find(name) || find(name.replace(/\s*\([^()]*\)\s*$/, ''));
};

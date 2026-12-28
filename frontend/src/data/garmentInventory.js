// Comprehensive Fashion Inventory with Size Chart Measurements & Color Variants

export const SIZE_CHART_SPECS = {
  Tops: {
    XS: { shoulderCm: 46, chestCm: 108, waistCm: 92,  lengthCm: 69, sleeveCm: 22, scaleMultiplier: 1.15, fitLabel: 'Slim / Form-Fitting' },
    S:  { shoulderCm: 49, chestCm: 116, waistCm: 100, lengthCm: 73, sleeveCm: 24, scaleMultiplier: 1.30, fitLabel: 'Tailored Fit' },
    M:  { shoulderCm: 52, chestCm: 124, waistCm: 108, lengthCm: 77, sleeveCm: 26, scaleMultiplier: 1.45, fitLabel: 'Regular Fit (Standard)' },
    L:  { shoulderCm: 55, chestCm: 132, waistCm: 116, lengthCm: 81, sleeveCm: 28, scaleMultiplier: 1.62, fitLabel: 'Comfort / Loose Fit' },
    XL: { shoulderCm: 58, chestCm: 140, waistCm: 124, lengthCm: 85, sleeveCm: 30, scaleMultiplier: 1.80, fitLabel: 'Relaxed / Oversized' },
  },
  Bottoms: {
    XS: { waistCm: 66, hipCm: 88,  inseamCm: 74, lengthCm: 96,  scaleMultiplier: 1.15, fitLabel: 'Fitted' },
    S:  { waistCm: 72, hipCm: 94,  inseamCm: 76, lengthCm: 99,  scaleMultiplier: 1.30, fitLabel: 'Tailored' },
    M:  { waistCm: 80, hipCm: 102, inseamCm: 78, lengthCm: 102, scaleMultiplier: 1.45, fitLabel: 'Regular Fit' },
    L:  { waistCm: 88, hipCm: 110, inseamCm: 80, lengthCm: 105, scaleMultiplier: 1.62, fitLabel: 'Relaxed' },
    XL: { waistCm: 96, hipCm: 118, inseamCm: 82, lengthCm: 108, scaleMultiplier: 1.80, fitLabel: 'Wide / Roomy' },
  },
  Dresses: {
    XS: { shoulderCm: 37, bustCm: 84,  waistCm: 66, hipCm: 90,  lengthCm: 108, scaleMultiplier: 1.15, fitLabel: 'Fitted' },
    S:  { shoulderCm: 39, bustCm: 90,  waistCm: 72, hipCm: 96,  lengthCm: 112, scaleMultiplier: 1.30, fitLabel: 'Tailored' },
    M:  { shoulderCm: 42, bustCm: 98,  waistCm: 80, hipCm: 104, lengthCm: 116, scaleMultiplier: 1.45, fitLabel: 'Regular Fit' },
    L:  { shoulderCm: 45, bustCm: 106, waistCm: 88, hipCm: 112, lengthCm: 120, scaleMultiplier: 1.62, fitLabel: 'Flowy' },
    XL: { shoulderCm: 48, bustCm: 114, waistCm: 96, hipCm: 120, lengthCm: 124, scaleMultiplier: 1.80, fitLabel: 'Relaxed' },
  }
};

export const INVENTORY_ITEMS = [
  {
    id: 'inv-tee-pink',
    shortName: 'Crew tee',
    name: 'Fitted Crewneck Cotton Tee',
    category: 'Tops',
    type: 'short_sleeve',
    price: '$28.00',
    model3dUrl: '/models/cad_tshirt.glb',
    description: '100% premium combed organic cotton with tailored contour silhouette and ribbed collar.',
    defaultColor: 'Pastel Pink',
    defaultSize: 'M',
    colors: [
      {
        name: 'Pastel Pink',
        hex: '#f472b6',
        image: 'http://127.0.0.1:8000/catalog/inv-tee-pink/f472b6.png',
        stock: { XS: 6, S: 12, M: 18, L: 8, XL: 4 }
      },
      {
        name: 'Crisp White',
        hex: '#f8fafc',
        image: 'http://127.0.0.1:8000/catalog/inv-tee-pink/f8fafc.png',
        stock: { XS: 10, S: 15, M: 22, L: 14, XL: 7 }
      },
      {
        name: 'French Navy',
        hex: '#1e3a8a',
        image: 'http://127.0.0.1:8000/catalog/inv-tee-pink/1e3a8a.png',
        stock: { XS: 4, S: 9, M: 14, L: 6, XL: 2 }
      },
      {
        name: 'Onyx Black',
        hex: '#0f172a',
        image: 'http://127.0.0.1:8000/catalog/inv-tee-pink/0f172a.png',
        stock: { XS: 8, S: 11, M: 20, L: 10, XL: 5 }
      }
    ]
  },
  {
    id: 'inv-shirt-blue',
    shortName: 'Oxford',
    name: 'Tailored Oxford Dress Shirt',
    category: 'Tops',
    type: 'long_sleeve',
    price: '$45.00',
    description: 'Crisp stretch-cotton weave with structured spread collar, button placket, and adjustable cuffs.',
    defaultColor: 'Sky Blue',
    defaultSize: 'M',
    colors: [
      {
        name: 'Sky Blue',
        hex: '#38bdf8',
        image: 'http://127.0.0.1:8000/catalog/inv-shirt-blue/38bdf8.png',
        stock: { XS: 5, S: 8, M: 15, L: 9, XL: 3 }
      },
      {
        name: 'Classic White',
        hex: '#ffffff',
        image: 'http://127.0.0.1:8000/catalog/inv-shirt-blue/ffffff.png',
        stock: { XS: 7, S: 14, M: 19, L: 12, XL: 6 }
      },
      {
        name: 'Sage Olive',
        hex: '#4d7c0f',
        image: 'http://127.0.0.1:8000/catalog/inv-shirt-blue/4d7c0f.png',
        stock: { XS: 3, S: 6, M: 10, L: 4, XL: 2 }
      }
    ]
  },
  {
    id: 'inv-jacket-denim',
    shortName: 'Denim',
    name: 'Vintage Trucker Denim Jacket',
    category: 'Tops',
    type: 'jacket',
    price: '$68.00',
    description: 'Durable heavyweight denim with metallic shank buttons, chest flap pockets, and waist adjusters.',
    defaultColor: 'Washed Indigo',
    defaultSize: 'M',
    colors: [
      {
        name: 'Washed Indigo',
        hex: '#2563eb',
        image: 'http://127.0.0.1:8000/catalog/inv-jacket-denim/2563eb.png',
        stock: { XS: 4, S: 7, M: 12, L: 8, XL: 5 }
      },
      {
        name: 'Charcoal Black',
        hex: '#334155',
        image: 'http://127.0.0.1:8000/catalog/inv-jacket-denim/334155.png',
        stock: { XS: 2, S: 5, M: 9, L: 6, XL: 1 }
      }
    ]
  },
  {
    id: 'inv-hoodie-red',
    shortName: 'Hoodie',
    name: 'Urban Heavyweight Hoodie',
    category: 'Tops',
    type: 'hoodie',
    price: '$52.00',
    description: 'Plush brushed fleece interior with double-lined hood, kangaroo pocket, and ribbed trims.',
    defaultColor: 'Crimson Red',
    defaultSize: 'L',
    colors: [
      {
        name: 'Crimson Red',
        hex: '#dc2626',
        image: 'http://127.0.0.1:8000/catalog/inv-hoodie-red/dc2626.png',
        stock: { XS: 3, S: 8, M: 16, L: 14, XL: 6 }
      },
      {
        name: 'Heather Gray',
        hex: '#94a3b8',
        image: 'http://127.0.0.1:8000/catalog/inv-hoodie-red/94a3b8.png',
        stock: { XS: 5, S: 10, M: 18, L: 12, XL: 8 }
      },
      {
        name: 'Forest Green',
        hex: '#205a44',
        image: 'http://127.0.0.1:8000/catalog/inv-hoodie-red/205a44.png',
        stock: { XS: 4, S: 8, M: 12, L: 8, XL: 4 }
      }
    ]
  },
  {
    id: 'inv-dress-summer',
    shortName: 'Wrap',
    name: 'Summer Silhouette Wrap Dress',
    category: 'Dresses',
    type: 'dress',
    price: '$58.00',
    model3dUrl: '/models/dress_floral.glb',
    description: 'Breezy lightweight chiffon with wrap V-neckline, self-tie belt, and flowy pleated midi skirt.',
    defaultColor: 'Floral Blush',
    defaultSize: 'S',
    colors: [
      {
        name: 'Floral Blush',
        hex: '#f43f5e',
        image: 'http://127.0.0.1:8000/catalog/inv-dress-summer/f43f5e.png',
        stock: { XS: 4, S: 10, M: 12, L: 7, XL: 2 }
      },
      {
        name: 'Emerald Garden',
        hex: '#059669',
        image: 'http://127.0.0.1:8000/catalog/inv-dress-summer/059669.png',
        stock: { XS: 2, S: 6, M: 9, L: 5, XL: 1 }
      }
    ]
  },
  {
    id: 'inv-dress-evening',
    shortName: 'Slip',
    name: 'Silk Satin Evening Slip Dress',
    category: 'Dresses',
    type: 'dress',
    price: '$68.00',
    description: 'Lustrous bias-cut satin drape with delicate cowl neckline and adjustable criss-cross straps.',
    defaultColor: 'Ruby Burgundy',
    defaultSize: 'M',
    colors: [
      {
        name: 'Ruby Burgundy',
        hex: '#881337',
        image: 'http://127.0.0.1:8000/catalog/inv-dress-evening/881337.png',
        stock: { XS: 5, S: 8, M: 14, L: 6, XL: 3 }
      },
      {
        name: 'Midnight Black',
        hex: '#0f172a',
        image: 'http://127.0.0.1:8000/catalog/inv-dress-evening/0f172a.png',
        stock: { XS: 7, S: 12, M: 18, L: 10, XL: 4 }
      },
      {
        name: 'Deep Teal',
        hex: '#11635f',
        image: 'http://127.0.0.1:8000/catalog/inv-dress-evening/11635f.png',
        stock: { XS: 4, S: 8, M: 12, L: 8, XL: 4 }
      }
    ]
  },
  {
    id: 'inv-dress-boho',
    shortName: 'Maxi',
    name: 'Bohemian Tiered Ruffle Maxi',
    category: 'Dresses',
    type: 'dress',
    price: '$64.00',
    description: 'Tiered flowy flounce silhouette with puff sleeves, smocked elastic bodice, and ruffled hem.',
    defaultColor: 'Sunburst Mustard',
    defaultSize: 'M',
    colors: [
      {
        name: 'Sunburst Mustard',
        hex: '#eab308',
        image: 'http://127.0.0.1:8000/catalog/inv-dress-boho/eab308.png',
        stock: { XS: 3, S: 9, M: 15, L: 8, XL: 2 }
      },
      {
        name: 'Sage Mist',
        hex: '#84cc16',
        image: 'http://127.0.0.1:8000/catalog/inv-dress-boho/84cc16.png',
        stock: { XS: 4, S: 7, M: 11, L: 5, XL: 2 }
      }
    ]
  },
  {
    id: 'inv-dress-linen',
    shortName: 'Shirt dress',
    name: 'Classic Linen Button Shirt Dress',
    category: 'Dresses',
    type: 'dress',
    price: '$54.00',
    description: 'Breathable washed pure linen featuring pointed lapel collar, chest pocket, and tie sash belt.',
    defaultColor: 'Sky Blue',
    defaultSize: 'S',
    colors: [
      {
        name: 'Sky Blue',
        hex: '#38bdf8',
        image: 'http://127.0.0.1:8000/catalog/inv-dress-linen/38bdf8.png',
        stock: { XS: 6, S: 11, M: 16, L: 9, XL: 4 }
      },
      {
        name: 'Pure White',
        hex: '#f8fafc',
        image: 'http://127.0.0.1:8000/catalog/inv-dress-linen/f8fafc.png',
        stock: { XS: 8, S: 14, M: 20, L: 12, XL: 5 }
      }
    ]
  },
  {
    id: 'inv-pant-palazzo',
    shortName: 'Palazzo',
    name: 'Flowy Pleated Palazzo Trousers',
    category: 'Bottoms',
    type: 'trousers',
    price: '$42.00',
    description: 'High-waisted silhouette with elasticated waistband, wide flared legs, and side slant pockets.',
    defaultColor: 'Deep Navy',
    defaultSize: 'M',
    colors: [
      {
        name: 'Deep Navy',
        hex: '#1e293b',
        image: 'http://127.0.0.1:8000/catalog/inv-pant-palazzo/1e293b.png',
        stock: { XS: 5, S: 11, M: 14, L: 9, XL: 3 }
      },
      {
        name: 'Cream Linen',
        hex: '#fef08a',
        image: 'http://127.0.0.1:8000/catalog/inv-pant-palazzo/fef08a.png',
        stock: { XS: 3, S: 8, M: 12, L: 6, XL: 2 }
      }
    ]
  },
  {
    id: 'inv-pant-denim',
    shortName: 'Jeans',
    name: 'Classic Straight-Leg Denim Jeans',
    category: 'Bottoms',
    type: 'jeans',
    price: '$48.00',
    description: 'Structured 12oz authentic cotton denim with high-rise waist, 5-pocket styling, and clean straight hem.',
    defaultColor: 'Vintage Indigo',
    defaultSize: 'M',
    colors: [
      {
        name: 'Vintage Indigo',
        hex: '#1e3a8a',
        image: 'http://127.0.0.1:8000/catalog/inv-pant-denim/1e3a8a.png',
        stock: { XS: 6, S: 14, M: 20, L: 11, XL: 5 }
      },
      {
        name: 'Washed Charcoal',
        hex: '#334155',
        image: 'http://127.0.0.1:8000/catalog/inv-pant-denim/334155.png',
        stock: { XS: 4, S: 9, M: 15, L: 8, XL: 3 }
      }
    ]
  },
  {
    id: 'inv-skirt-pleated',
    shortName: 'Skirt',
    name: 'High-Waisted A-Line Pleated Skirt',
    category: 'Bottoms',
    type: 'skirt',
    price: '$38.00',
    model3dUrl: '/models/skirt_trouser.glb',
    description: 'Flattering knife-pleat midi construction with concealed side zipper and comfortable lining.',
    defaultColor: 'Muted Terracotta',
    defaultSize: 'S',
    colors: [
      {
        name: 'Muted Terracotta',
        hex: '#c2410c',
        image: 'http://127.0.0.1:8000/catalog/inv-skirt-pleated/c2410c.png',
        stock: { XS: 5, S: 10, M: 12, L: 7, XL: 2 }
      },
      {
        name: 'Emerald Forest',
        hex: '#047857',
        image: 'http://127.0.0.1:8000/catalog/inv-skirt-pleated/047857.png',
        stock: { XS: 3, S: 7, M: 9, L: 6, XL: 2 }
      }
    ]
  },
  {
    id: 'inv-pant-chino',
    shortName: 'Chinos',
    name: 'Tailored Slim-Fit Chino Trousers',
    category: 'Bottoms',
    type: 'trousers',
    price: '$45.00',
    description: 'Cotton-twill stretch weave with comfortable mid-rise waist, tailored tapered leg, and buttoned welt pockets.',
    defaultColor: 'Khaki Beige',
    defaultSize: 'L',
    colors: [
      {
        name: 'Khaki Beige',
        hex: '#d4a373',
        image: 'http://127.0.0.1:8000/catalog/inv-pant-chino/d4a373.png',
        stock: { XS: 4, S: 8, M: 16, L: 12, XL: 6 }
      },
      {
        name: 'Slate Gray',
        hex: '#475569',
        image: 'http://127.0.0.1:8000/catalog/inv-pant-chino/475569.png',
        stock: { XS: 6, S: 11, M: 14, L: 9, XL: 4 }
      },
      {
        name: 'Jet Black',
        hex: '#202127',
        image: 'http://127.0.0.1:8000/catalog/inv-pant-chino/202127.png',
        stock: { XS: 4, S: 8, M: 12, L: 8, XL: 4 }
      }
    ]
  }
];

export const getGarmentVariant = (garmentId, colorName, size, catalog = INVENTORY_ITEMS) => {
  const item = catalog.find((g) => g.id === garmentId) || INVENTORY_ITEMS[0];
  const color = item.colors.find((c) => c.name === colorName) || item.colors[0];
  const stock = color.stock[size] ?? 5;
  const specs = SIZE_CHART_SPECS[item.category]?.[size] || SIZE_CHART_SPECS.Tops[size];
  
  return {
    garmentId: item.id,
    name: item.name,
    category: item.category,
    type: item.type,
    price: item.price,
    model3dUrl: item.model3dUrl || (item.category === 'Dresses' ? '/models/dress_floral.glb' : (item.type === 'skirt' || item.category === 'Bottoms') ? '/models/skirt_trouser.glb' : '/models/cad_tshirt.glb'),
    description: item.description,
    colorName: color.name,
    colorHex: color.hex,
    image: color.image,
    size: size,
    stock: stock,
    isAvailable: stock > 0,
    measurements: specs,
    scaleMultiplier: specs.scaleMultiplier,
    fitLabel: specs.fitLabel
  };
};

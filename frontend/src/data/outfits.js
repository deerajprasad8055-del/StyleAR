import {INVENTORY_ITEMS} from './garmentInventory.js';

function variant(id,shade){
  const item=INVENTORY_ITEMS.find(entry=>entry.id===id);
  const color=item?.colors.find(entry=>entry.name===shade);
  if(!color)throw new Error('Unknown outfit variant '+id+' / '+shade);
  return {item,color};
}

export const outfits=[
  ['White Oxford','inv-shirt-blue','Classic White','inv-pant-chino','Jet Black'],
  ['Pink tee','inv-tee-pink','Pastel Pink','inv-pant-denim','Vintage Indigo'],
  ['Denim jacket','inv-jacket-denim','Washed Indigo','inv-pant-denim','Washed Charcoal'],
  ['Green hoodie','inv-hoodie-red','Forest Green','inv-pant-chino','Khaki Beige'],
  ['Navy tee','inv-tee-pink','French Navy','inv-skirt-pleated','Muted Terracotta'],
  ['Blue Oxford','inv-shirt-blue','Sky Blue','inv-pant-palazzo','Cream Linen'],
].map(([name,top,shade,bottom,tone])=>({
  name,top:variant(top,shade),bottom:variant(bottom,tone)
}));

export function outfitBottom({bottom:{item,color}},size='M'){
  return {image:color.image,name:item.name+' · '+color.name,size};
}

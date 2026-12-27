import test from 'node:test';
import assert from 'node:assert/strict';
import {outfits,outfitBottom} from './data/outfits.js';
import {INVENTORY_ITEMS,getGarmentVariant} from './data/garmentInventory.js';

test('each outfit has a distinct pair and selectable variants across five sizes',()=>{
  assert.equal(outfits.length,6);
  const pairs=new Set();
  for(const look of outfits){
    assert.equal(look.top.item.category,'Tops');
    assert.equal(look.bottom.item.category,'Bottoms');
    pairs.add(look.top.color.image+' '+look.bottom.color.image);
    for(const size of ['XS','S','M','L','XL']){
      for(const {item,color} of [look.top,look.bottom]){
        const variant=getGarmentVariant(item.id,color.name,size);
        assert.equal(variant.image,color.image);
        assert.ok(variant.isAvailable);
      }
      const lower=outfitBottom(look,size);
      assert.equal(lower.size,size);
      assert.equal(lower.image,look.bottom.color.image);
      assert.equal(lower.name,look.bottom.item.name+' · '+look.bottom.color.name);
    }
    assert.equal(outfitBottom(look).size,'M');
  }
  assert.equal(pairs.size,outfits.length);
});

test('catalog tiles have distinct short names and every category has four styles',()=>{
  assert.equal(new Set(INVENTORY_ITEMS.map(i=>i.shortName)).size,12);
  for(const category of ['Tops','Bottoms','Dresses']){
    const items=INVENTORY_ITEMS.filter(i=>i.category===category);
    assert.equal(items.length,4);
    for(const item of items)assert.ok(item.shortName && item.shortName.length<=12);
  }
});

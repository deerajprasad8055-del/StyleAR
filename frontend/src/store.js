import axios from 'axios';

export const storeURL = import.meta.env.VITE_STORE_API || 'http://127.0.0.1:8000';

export function storeClient(token) {
  return axios.create({
    baseURL: storeURL,
    headers: {Authorization: 'Bearer ' + token},
  });
}

// Admin additions are local to this browser, like the existing inventory editor.
export function publishedInventory() {
  const items = JSON.parse(localStorage.getItem('admin_garments') || '[]');
  return items.map(item=>({
    ...item,
    shortName:item.name,
    category:item.category==='Outerwear' ? 'Tops' : item.category,
    price:'$'+Number(item.price || 0).toFixed(2),
    colors:[{name:'Original',hex:'#64748b',image:item.image,stock:{}}],
  }));
}

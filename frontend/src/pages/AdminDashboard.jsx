import React, { useState, useEffect } from 'react';
import axios from 'axios';
import {
  LayoutDashboard,
  PlusCircle,
  ShoppingCart,
  LogOut,
  Package,
  TrendingUp,
  Users,
  Search,
  MoreVertical,
  ChevronRight,
  Filter,
  Trash2,
  ImageOff,
  Sun,
  Moon
} from 'lucide-react';

const AdminDashboard = ({ onLogout, theme: propTheme, setTheme: propSetTheme }) => {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [localTheme, setLocalTheme] = useState(() => localStorage.getItem('theme') || 'light');
  const theme = propTheme || localTheme;
  const setTheme = propSetTheme || setLocalTheme;
  const isDark = theme === 'dark';
  const [stats, setStats] = useState([
    { label: 'Total Sales', value: '$0.00', icon: <TrendingUp size={20} className="text-green-500" />, change: '0%' },
    { label: 'Active Orders', value: '0', icon: <ShoppingCart size={20} className="text-blue-500" />, change: '0%' },
    { label: 'Total Products', value: '0', icon: <Package size={20} className="text-purple-500" />, change: 'Updated' },
    { label: 'Customers', value: '0', icon: <Users size={20} className="text-amber-500" />, change: '0%' },
  ]);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const garments = JSON.parse(localStorage.getItem('admin_garments') || '[]');
        const response = await axios.get('http://127.0.0.1:8000/admin/orders');
        const orders = (response.data.orders || []).map(o => ({
          ...o,
          items: typeof o.items === 'string' ? JSON.parse(o.items) : o.items,
          address: typeof o.address === 'string' ? JSON.parse(o.address) : o.address
        }));

        const totalSales = orders.reduce((sum, order) => {
          const priceStr = (order.total_price || order.totalPrice || '$0').replace('$', '');
          const price = parseFloat(priceStr);
          return sum + (isNaN(price) ? 0 : price);
        }, 0).toFixed(2);

        const uniqueCustomers = new Set(orders.map(o => o.customer_email || o.customerEmail)).size;

        setStats([
          { label: 'Total Sales', value: `$${totalSales}`, icon: <TrendingUp size={20} className="text-green-500" />, change: orders.length > 0 ? '+100%' : '0%' },
          { label: 'Active Orders', value: orders.length.toString(), icon: <ShoppingCart size={20} className="text-blue-500" />, change: orders.length > 0 ? 'Live' : '0%' },
          { label: 'Total Products', value: garments.length.toString(), icon: <Package size={20} className="text-purple-500" />, change: 'Updated' },
          { label: 'Customers', value: uniqueCustomers.toString(), icon: <Users size={20} className="text-amber-500" />, change: uniqueCustomers > 0 ? 'Live' : '0%' },
        ]);
      } catch (err) {
        console.error("Dashboard data fetch failed:", err);
      }
    };

    fetchData();
  }, [activeTab]);

  return (
    <div className={`min-h-screen flex transition-colors duration-300 ${isDark ? 'bg-[#0f172a] text-slate-200' : 'bg-gray-100 text-slate-800'}`}>
      {/* Sidebar */}
      <aside className={`w-64 border-r flex flex-col sticky top-0 h-screen transition-colors duration-300 ${isDark ? 'border-slate-800 bg-slate-900/80' : 'border-gray-200 bg-white shadow-lg'}`}>
        <div className={`p-6 border-b ${isDark ? 'border-slate-800' : 'border-gray-200'}`}>
          <div className="flex items-center gap-2">
            <div className="bg-purple-600 p-1.5 rounded-lg shadow-lg shadow-purple-600/20">
              <LayoutDashboard className="text-white" size={20} />
            </div>
            <h1 className="text-xl font-bold tracking-tight">Admin<span className="text-purple-500">Panel</span></h1>
          </div>
        </div>

        <nav className="flex-1 p-4 space-y-2 mt-4">
          <SidebarLink icon={<LayoutDashboard size={20} />} label="Dashboard" active={activeTab === 'dashboard'} onClick={() => setActiveTab('dashboard')} isDark={isDark} />
          <SidebarLink icon={<PlusCircle size={20} />} label="Clothes Management" active={activeTab === 'add'} onClick={() => setActiveTab('add')} isDark={isDark} />
          <SidebarLink icon={<Package size={20} />} label="Inventory" active={activeTab === 'inventory'} onClick={() => setActiveTab('inventory')} isDark={isDark} />
          <SidebarLink icon={<ShoppingCart size={20} />} label="Orders" active={activeTab === 'orders'} onClick={() => setActiveTab('orders')} isDark={isDark} />
        </nav>

        <div className={`p-4 border-t ${isDark ? 'border-slate-800' : 'border-gray-200'}`}>
          <button
            onClick={onLogout}
            className={`flex items-center gap-3 w-full px-4 py-3 rounded-xl transition-all font-medium ${isDark ? 'text-slate-400 hover:text-red-400 hover:bg-red-500/10' : 'text-slate-500 hover:text-red-500 hover:bg-red-50'}`}
          >
            <LogOut size={20} />
            Logout
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto">
        {/* Header */}
        <header className={`h-20 border-b px-8 flex items-center justify-between sticky top-0 z-30 backdrop-blur-md transition-colors duration-300 ${isDark ? 'border-slate-800 bg-slate-900/20' : 'border-gray-200 bg-white/80'}`}>
          <h2 className={`text-2xl font-bold capitalize ${isDark ? 'text-white' : 'text-slate-800'}`}>{activeTab.replace('-', ' ')}</h2>
          <div className="flex items-center gap-4">
            <div className="relative hidden md:block">
              <Search className={`absolute left-3 top-1/2 -translate-y-1/2 ${isDark ? 'text-slate-500' : 'text-slate-400'}`} size={16} />
              <input
                type="text"
                placeholder="Search..."
                className={`border rounded-full py-2 pl-10 pr-4 text-sm outline-none transition-all w-64 ${isDark ? 'bg-slate-800/50 border-slate-700 focus:border-purple-500 text-white' : 'bg-gray-100 border-gray-300 focus:border-purple-400 text-slate-800'}`}
              />
            </div>
            {/* Theme Toggle */}
            <button
              onClick={() => setTheme(isDark ? 'light' : 'dark')}
              title={`Switch to ${isDark ? 'Light' : 'Dark'} Mode`}
              className={`p-2.5 rounded-xl transition-all border ${isDark ? 'bg-slate-800 border-slate-700 text-yellow-400 hover:bg-slate-700' : 'bg-gray-200 border-gray-300 text-slate-600 hover:bg-gray-300'}`}
            >
              {isDark ? <Sun size={18} /> : <Moon size={18} />}
            </button>
            <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-purple-600 to-indigo-600 flex items-center justify-center text-white font-bold shadow-lg shadow-purple-600/20">
              A
            </div>
          </div>
        </header>

        <div className="p-8">
          {/* Stats Overview */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
            {stats.map((stat, idx) => (
              <div key={idx} className={`p-6 rounded-3xl border transition-all ${isDark ? 'bg-slate-800/30 border-slate-800 hover:border-slate-700' : 'bg-white border-gray-200 hover:border-purple-300 shadow-sm hover:shadow-md'}`}>
                <div className="flex justify-between items-start mb-4">
                  <div className={`p-3 rounded-2xl ${isDark ? 'bg-slate-800/50' : 'bg-purple-50'}`}>
                    {stat.icon}
                  </div>
                  <span className="text-xs font-medium text-green-500 px-2 py-1 rounded-full bg-green-500/10">
                    {stat.change}
                  </span>
                </div>
                <h3 className={`text-sm font-medium mb-1 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>{stat.label}</h3>
                <p className={`text-2xl font-bold ${isDark ? 'text-white' : 'text-slate-800'}`}>{stat.value}</p>
              </div>
            ))}
          </div>

          {/* Dynamic Content Based on Tab */}
          <div className={`rounded-[32px] overflow-hidden border ${isDark ? 'glass border-slate-800' : 'bg-white border-gray-200 shadow-sm'}`}>
            {activeTab === 'dashboard' && <DashboardHome stats={stats} isDark={isDark} />}
            {activeTab === 'inventory' && <InventoryTable isDark={isDark} />}
            {activeTab === 'add' && <AddClothesForm isDark={isDark} />}
            {activeTab === 'orders' && <OrdersList isDark={isDark} />}
          </div>
        </div>
      </main>
    </div>
  );
};

const DashboardHome = ({ stats }) => {
  const [garments, setGarments] = React.useState([]);
  const [orders, setOrders] = React.useState([]);

  useEffect(() => {
    const fetchHomeData = async () => {
      try {
        setGarments(JSON.parse(localStorage.getItem('admin_garments') || '[]'));
        const response = await axios.get('http://127.0.0.1:8000/admin/orders');
        const parsedOrders = (response.data.orders || []).map(o => ({
          ...o,
          items: typeof o.items === 'string' ? JSON.parse(o.items) : o.items,
          address: typeof o.address === 'string' ? JSON.parse(o.address) : o.address
        }));
        setOrders(parsedOrders);
      } catch (err) {
        console.error("Home data fetch failed:", err);
      }
    };
    fetchHomeData();
  }, []);

  // Calculate Category Distribution for Pie Chart
  const categoryData = garments.reduce((acc, g) => {
    const cat = g.category || 'Tops';
    acc[cat] = (acc[cat] || 0) + 1;
    return acc;
  }, {});

  const totalGarments = garments.length || 1;
  const categories = Object.entries(categoryData);
  const colors = ['#a855f7', '#3b82f6', '#f59e0b', '#10b981', '#ef4444'];

  // Calculate Sales by Category for Bar Chart
  const salesByCategory = orders.reduce((acc, order) => {
    order.items?.forEach(item => {
      const cat = item.category || 'Tops';
      const price = parseFloat((item.price || '$49.99').replace('$', ''));
      acc[cat] = (acc[cat] || 0) + price;
    });
    return acc;
  }, {});

  const maxSales = Math.max(...Object.values(salesByCategory), 100);

  return (
    <div className="p-8">
      <div className="text-center mb-10">
        <div className="w-16 h-16 bg-purple-600/20 rounded-full flex items-center justify-center mx-auto mb-4">
          <TrendingUp size={32} className="text-purple-400" />
        </div>
        <h3 className="text-2xl font-bold text-white mb-1">Welcome back, Admin</h3>
        <p className="text-slate-400 text-sm">Here is what's happening with your store today.</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 mb-8">
        {/* Pie Chart: Product Distribution */}
        <div className="bg-slate-800/20 border border-slate-700/50 rounded-[32px] p-8 flex flex-col items-center">
          <h4 className="text-sm font-bold text-slate-400 uppercase tracking-widest mb-8 self-start">Product Categories</h4>
          <div className="relative w-48 h-48 mb-8">
            <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
              {categories.length === 0 ? (
                <circle cx="50" cy="50" r="40" fill="transparent" stroke="#1e293b" strokeWidth="20" />
              ) : (
                categories.map(([cat, count], i) => {
                  let offset = 0;
                  for (let j = 0; j < i; j++) {
                    offset += (categories[j][1] / totalGarments) * 100;
                  }
                  const percentage = (count / totalGarments) * 100;
                  return (
                    <circle
                      key={cat}
                      cx="50"
                      cy="50"
                      r="40"
                      fill="transparent"
                      stroke={colors[i % colors.length]}
                      strokeWidth="20"
                      strokeDasharray={`${percentage} ${100 - percentage}`}
                      strokeDashoffset={-offset}
                      className="transition-all duration-1000"
                    />
                  );
                })
              )}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-2xl font-bold text-white">{garments.length}</span>
              <span className="text-[10px] text-slate-500 font-bold uppercase">Items</span>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-x-8 gap-y-2 w-full max-w-sm">
            {categories.map(([cat, count], i) => (
              <div key={cat} className="flex items-center gap-2">
                <div className="w-2 h-2 rounded-full" style={{ backgroundColor: colors[i % colors.length] }}></div>
                <span className="text-xs text-slate-400 truncate">{cat}</span>
                <span className="ml-auto text-xs font-bold text-white">{count}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Bar Chart: Sales Performance */}
        <div className="bg-slate-800/20 border border-slate-700/50 rounded-[32px] p-8">
          <h4 className="text-sm font-bold text-slate-400 uppercase tracking-widest mb-8">Revenue by Category</h4>
          <div className="h-64 flex items-end gap-4 px-4 pb-4 border-b border-l border-slate-800/50">
            {categories.map(([cat, count], i) => {
              const sales = salesByCategory[cat] || 0;
              const barHeight = (sales / maxSales) * 100;
              return (
                <div key={cat} className="flex-1 flex flex-col items-center group relative h-full justify-end">
                  <div className="absolute -top-6 opacity-0 group-hover:opacity-100 transition-opacity bg-slate-800 text-white text-[10px] font-bold px-2 py-1 rounded shadow-xl whitespace-nowrap z-10">
                    ${sales.toFixed(2)}
                  </div>
                  <div 
                    className="w-full bg-gradient-to-t from-purple-600 to-indigo-500 rounded-t-lg transition-all duration-1000 transform origin-bottom hover:scale-x-110"
                    style={{ height: `${Math.max(barHeight, 5)}%` }}
                  ></div>
                  <div className="absolute -bottom-6 rotate-45 origin-left mt-2">
                    <span className="text-[10px] text-slate-500 font-bold uppercase tracking-tighter whitespace-nowrap">{cat}</span>
                  </div>
                </div>
              );
            })}
            {categories.length === 0 && <p className="w-full text-center text-slate-600 text-xs italic mb-20">No sales data yet</p>}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-2xl mx-auto">
        <div className="p-5 bg-slate-800/40 border border-slate-700/50 rounded-2xl flex justify-between items-center">
          <p className="text-[10px] uppercase font-bold text-slate-500 tracking-widest">Total Revenue</p>
          <p className="text-xl font-bold text-white">{stats[0].value}</p>
        </div>
        <div className="p-5 bg-slate-800/40 border border-slate-700/50 rounded-2xl flex justify-between items-center">
          <p className="text-[10px] uppercase font-bold text-slate-500 tracking-widest">Total Customers</p>
          <p className="text-xl font-bold text-white">{stats[3].value}</p>
        </div>
      </div>
    </div>
  );
};

const SidebarLink = ({ icon, label, active, onClick }) => (
  <button
    onClick={onClick}
    className={`flex items-center gap-3 w-full px-4 py-3 rounded-xl transition-all font-medium ${active
        ? 'bg-purple-600 text-white shadow-lg shadow-purple-600/20'
        : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
      }`}
  >
    {icon}
    {label}
  </button>
);

const InventoryTable = ({ isDark }) => {
  const [garments, setGarments] = useState([]);

  const loadGarments = () => {
    try {
      const stored = JSON.parse(localStorage.getItem('admin_garments') || '[]');
      setGarments(stored);
    } catch {
      setGarments([]);
    }
  };

  React.useEffect(() => {
    loadGarments();
  }, []);

  const handleDelete = (id) => {
    if (!window.confirm('Delete this garment? It will also be removed from the customer view.')) return;
    const updated = garments.filter((g) => g.id !== id);
    localStorage.setItem('admin_garments', JSON.stringify(updated));
    setGarments(updated);
  };

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h3 className="text-lg font-bold">Clothes Management</h3>
          <p className="text-xs text-slate-500 mt-0.5">{garments.length} garment{garments.length !== 1 ? 's' : ''} added by admin</p>
        </div>
        <div className="flex gap-2">
          <button onClick={loadGarments} className="p-2 bg-slate-800 rounded-lg hover:bg-slate-700 transition-colors" title="Refresh">
            <Filter size={18} />
          </button>
        </div>
      </div>

      {garments.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <ImageOff size={48} className="text-slate-700 mb-4" />
          <h4 className="text-slate-400 font-semibold mb-1">No garments added yet</h4>
          <p className="text-slate-600 text-sm">Go to "Add Clothes" to upload your first garment.</p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="text-slate-400 text-sm border-b border-slate-800">
                <th className="pb-4 font-medium">Product</th>
                <th className="pb-4 font-medium">Category</th>
                <th className="pb-4 font-medium">Description</th>
                <th className="pb-4 font-medium">Price</th>
                <th className="pb-4 font-medium text-right">Actions</th>
      </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/50">
              {garments.map((garment) => (
                <tr key={garment.id} className="group hover:bg-slate-800/30 transition-colors">
                  <td className="py-4">
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-14 rounded-lg bg-slate-800 border border-slate-700 overflow-hidden shrink-0">
                        {garment.image && (
                          <img src={garment.image} alt={garment.name} className="w-full h-full object-cover" />
                        )}
                      </div>
                      <span className="font-semibold text-sm">{garment.name}</span>
                    </div>
                  </td>
                  <td className="py-4">
                    <span className="text-xs px-2 py-1 rounded-full bg-purple-500/10 text-purple-400 font-medium">
                      {garment.category || '—'}
                    </span>
                  </td>
                  <td className="py-4 text-sm text-slate-500 max-w-[200px] truncate">
                    {garment.description || <span className="italic text-slate-700">No description</span>}
                  </td>
                  <td className="py-4">
                    <span className={`text-sm font-semibold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                      {garment.price ? `$${garment.price}` : '—'}
                    </span>
                  </td>
                  <td className="py-4 text-right">
            <button
                      onClick={() => handleDelete(garment.id)}
                      className="p-2 text-slate-500 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition-all"
                      title="Delete garment"
                    >
                      <Trash2 size={18} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

const AddClothesForm = ({ isDark }) => {
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Tops');
  const [description, setDescription] = useState('');
  const [imagePreview, setImagePreview] = useState(null);
  const [imageDataUrl, setImageDataUrl] = useState(null);
  const [price, setPrice] = useState('');
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState('');
  const fileInputRef = React.useRef(null);

  // Real-time duplicate check
  const existingGarments = JSON.parse(localStorage.getItem('admin_garments') || '[]');
  const isDuplicateName = name.trim() && existingGarments.some(g => g.name.trim().toLowerCase() === name.trim().toLowerCase());

  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onloadend = () => {
      setImagePreview(reader.result);
      setImageDataUrl(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleSave = (e) => {
    e.preventDefault();
    setError('');

    if (!name.trim() || !imageDataUrl) {
      setError('Please provide a garment name and upload an image.');
      return;
    }

    const existing = JSON.parse(localStorage.getItem('admin_garments') || '[]');

    // Final duplicate check
    const isDuplicate = existing.some(g => g.name.trim().toLowerCase() === name.trim().toLowerCase());
    if (isDuplicate) {
      setError(`Duplicate Name Error: A garment named "${name.trim()}" already exists. Each garment must have a unique name.`);
      return;
    }

    const newGarment = {
      id: `admin_${Date.now()}`,
      name: name.trim(),
      category,
      description,
      price,
      image: imageDataUrl,
    };

    existing.push(newGarment);
    localStorage.setItem('admin_garments', JSON.stringify(existing));

    // Reset form
    setName('');
    setCategory('Tops');
    setDescription('');
    setPrice('');
    setImagePreview(null);
    setImageDataUrl(null);
    setSuccess(true);
    setTimeout(() => setSuccess(false), 3000);
  };

  return (
    <div className="p-8 max-w-2xl mx-auto">
      <h3 className="text-xl font-bold mb-8">Add New Garment</h3>

      {success && (
        <div className="mb-6 px-4 py-3 bg-green-500/10 border border-green-500/30 text-green-400 rounded-xl text-sm font-medium animate-in fade-in slide-in-from-top-1">
          ✅ Garment saved successfully!
        </div>
      )}

      {error && (
        <div className="mb-6 px-4 py-3 bg-red-500/10 border border-red-500/30 text-red-400 rounded-xl text-sm font-medium animate-in fade-in shake">
          ⚠️ {error}
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-6">
        <div className="grid grid-cols-2 gap-6">
          <div className="space-y-2">
            <div className="flex justify-between items-center">
              <label className="text-sm font-medium text-slate-400">Garment Name</label>
              {isDuplicateName && (
                <span className="text-[10px] text-red-400 font-bold uppercase animate-pulse">Name Already Taken</span>
              )}
            </div>
            <input
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (error) setError('');
              }}
              required
              placeholder="e.g. Blue Floral Dress"
              className={`w-full ${isDark ? 'bg-slate-900 text-white' : 'bg-white text-slate-900'} border ${isDuplicateName ? 'border-red-500/50 focus:border-red-500' : 'border-slate-700 focus:border-purple-500'} rounded-xl px-4 py-3 outline-none placeholder-slate-500 transition-all`}
            />
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium text-slate-400">Category</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className={`w-full ${isDark ? 'bg-slate-900 text-white' : 'bg-white text-slate-900'} border border-slate-700 rounded-xl px-4 py-3 focus:border-purple-500 outline-none`}
            >
              <option>Tops</option>
              <option>Bottoms</option>
              <option>Dresses</option>
              <option>Outerwear</option>
            </select>
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium text-slate-400">Price ($)</label>
            <input
              type="number"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              placeholder="e.g. 29.99"
              step="0.01"
              min="0"
              className={`w-full ${isDark ? 'bg-slate-900 text-white' : 'bg-white text-slate-900'} border border-slate-700 rounded-xl px-4 py-3 focus:border-purple-500 outline-none placeholder-slate-500`}
            />
          </div>
        </div>

        <div className="space-y-2">
          <label className="text-sm font-medium text-slate-400">Description</label>
          <textarea
            rows="3"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Optional description..."
            className={`w-full ${isDark ? 'bg-slate-900 text-white' : 'bg-white text-slate-900'} border border-slate-700 rounded-xl px-4 py-3 focus:border-purple-500 outline-none placeholder-slate-500 resize-none`}
          />
        </div>

        <div
          onClick={() => fileInputRef.current.click()}
          className="border-2 border-dashed border-slate-700 rounded-2xl p-8 text-center hover:border-purple-500 transition-colors group cursor-pointer relative overflow-hidden"
        >
          {imagePreview ? (
            <div className="flex flex-col items-center gap-3">
              <img
                src={imagePreview}
                alt="Preview"
                className="h-48 object-contain rounded-xl shadow-lg shadow-purple-900/20"
              />
              <p className="text-xs text-purple-400 font-medium">Click to change image</p>
            </div>
          ) : (
            <>
              <PlusCircle size={36} className="mx-auto text-slate-500 group-hover:text-purple-500 mb-3 transition-colors" />
              <p className="text-slate-400 font-medium">Click to upload product image</p>
              <p className="text-xs text-slate-600 mt-1">JPG, PNG supported</p>
            </>
          )}
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileChange}
            accept="image/*"
            className="hidden"
          />
        </div>

        <button
          type="submit"
          className="w-full bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white font-bold py-4 rounded-xl shadow-lg shadow-purple-600/20 transition-all transform hover:scale-[1.02] active:scale-[0.98]"
        >
          Save & Publish Garment
        </button>
      </form>
    </div>
  );
};


const OrdersList = ({ isDark }) => {
  const [orders, setOrders] = useState([]);
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 5;

  useEffect(() => {
    const fetchOrders = async () => {
      try {
        const response = await axios.get('http://127.0.0.1:8000/admin/orders');
        const parsedOrders = (response.data.orders || []).map(o => ({
          ...o,
          items: typeof o.items === 'string' ? JSON.parse(o.items) : o.items,
          address: typeof o.address === 'string' ? JSON.parse(o.address) : o.address
        }));
        setOrders(parsedOrders);
      } catch (err) {
        console.error("Orders fetch failed:", err);
      }
    };
    fetchOrders();
  }, []);

  const handleDeleteOrder = (id) => {
    // Backend delete logic could be added here if needed
    if (!window.confirm('Delete this order record?')) return;
    const updated = orders.filter(o => o.id !== id);
    setOrders(updated);
  };

  const handleStatusChange = async (id, newStatus) => {
    try {
      await axios.post('http://127.0.0.1:8000/admin/update-order', { id, status: newStatus });
      setOrders(prev => prev.map(o => o.id === id ? { ...o, status: newStatus } : o));
    } catch (err) {
      alert("Failed to update status.");
    }
  };

  const totalPages = Math.ceil(orders.length / itemsPerPage);
  const paginatedOrders = orders.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h3 className="text-lg font-bold">Recent Orders</h3>
          <p className="text-xs text-slate-500 mt-0.5">{orders.length} order{orders.length !== 1 ? 's' : ''} placed by customers</p>
        </div>
      </div>

      {orders.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <ShoppingCart size={40} className="text-slate-700 mb-4 opacity-50" />
          <h4 className="text-slate-400 font-semibold mb-1">No orders yet</h4>
          <p className="text-slate-600 text-sm">When customers buy products, they will appear here.</p>
        </div>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="text-slate-400 text-sm border-b border-slate-800">
                  <th className="pb-4 font-medium">Order ID</th>
                  <th className="pb-4 font-medium">Customer</th>
                  <th className="pb-4 font-medium">Items</th>
                  <th className="pb-4 font-medium">Total Price</th>
                  <th className="pb-4 font-medium">Status</th>
                  <th className="pb-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/50">
                {paginatedOrders.map((order) => (
                  <tr key={order.id} className="group hover:bg-slate-800/30 transition-colors">
                    <td className="py-4">
                      <span className="font-mono text-sm text-blue-400">{order.id}</span>
                    </td>
                    <td className="py-4">
                      <div className="flex flex-col">
                        <span className="text-sm font-semibold text-white">{order.address?.fullName || 'N/A'}</span>
                        <span className="text-[10px] text-slate-500">{order.customerEmail}</span>
                      </div>
                    </td>
                    <td className="py-4">
                      <div className="flex -space-x-2">
                        {order.items?.map((item, i) => (
                          <div key={i} className="w-8 h-10 rounded border border-slate-700 overflow-hidden bg-slate-900 shadow-sm" title={item.name}>
                            <img src={item.previewImage} alt={item.name} className="w-full h-full object-cover" />
                          </div>
                        ))}
                        {order.items?.length > 3 && (
                          <div className="w-8 h-10 rounded border border-slate-700 bg-slate-800 flex items-center justify-center text-[10px] text-slate-400">
                            +{order.items.length - 3}
                          </div>
                        )}
                      </div>
                    </td>
                    <td className="py-4">
                      <span className="text-sm font-bold text-white">{order.totalPrice}</span>
                    </td>
                    <td className="py-4">
                      <select
                        value={order.status}
                        onChange={(e) => handleStatusChange(order.id, e.target.value)}
                        className={`text-[10px] px-2 py-1 rounded-lg font-bold ${isDark ? 'bg-slate-800/50' : 'bg-white'} border border-slate-700 outline-none cursor-pointer hover:${isDark ? 'bg-slate-800' : 'bg-slate-50'} transition-all ${order.status === 'Processing' ? 'text-blue-400' :
                            order.status === 'Shipped' ? 'text-amber-400' : 'text-green-400'
                          }`}
                      >
                        <option value="Processing" className="bg-slate-900">Processing</option>
                        <option value="Shipped" className="bg-slate-900">Shipped</option>
                        <option value="Delivered" className="bg-slate-900">Delivered</option>
                      </select>
                    </td>
                    <td className="py-4 text-right">
                      <button
                        onClick={() => handleDeleteOrder(order.id)}
                        className="p-2 text-slate-500 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition-all"
                        title="Remove record"
                      >
                        <Trash2 size={18} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-4 mt-8 pt-6 border-t border-slate-800">
              <button
                disabled={currentPage === 1}
                onClick={() => setCurrentPage(p => p - 1)}
                className="px-4 py-2 bg-slate-800 border border-slate-700 rounded-lg text-sm font-bold text-white disabled:opacity-50 transition-all hover:bg-slate-700"
              >
                Previous
              </button>
              <span className="text-slate-400 text-sm font-bold">
                Page {currentPage} of {totalPages}
              </span>
              <button
                disabled={currentPage === totalPages}
                onClick={() => setCurrentPage(p => p + 1)}
                className="px-4 py-2 bg-slate-800 border border-slate-700 rounded-lg text-sm font-bold text-white disabled:opacity-50 transition-all hover:bg-slate-700"
              >
                Next
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
};



export default AdminDashboard;

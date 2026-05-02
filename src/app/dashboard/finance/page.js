'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

const AUTO_REFRESH_MS = 15000;
const TX_TYPES = ['expense', 'donation', 'procurement'];

export default function FinanceDashboard() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState('overview');
  const [budgetByDisaster, setBudgetByDisaster] = useState([]);
  const [stats, setStats] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [filterType, setFilterType] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [newTx, setNewTx] = useState({ type: 'expense', amount: '', description: '' });

  const inputClass = 'bg-gray-700 border border-gray-600 rounded-lg px-4 py-2 text-white placeholder-gray-400 focus:outline-none focus:border-yellow-500 w-full';
  const btnPrimary = 'bg-yellow-600 hover:bg-yellow-700 px-4 py-2 rounded-lg text-sm transition font-medium';
  const btnGray = 'bg-gray-800 hover:bg-gray-700 px-4 py-2 rounded-lg text-sm transition';

  const notify = (msg) => { setMessage(msg); setTimeout(() => setMessage(''), 3000); };

  useEffect(() => { fetchDashboard(); }, []);
  useEffect(() => {
    if (activeTab === 'transactions') fetchTransactions();
    if (activeTab === 'budget') fetchBudgetByDisaster();
  }, [activeTab]);
  useEffect(() => {
    const timer = setInterval(() => {
      if (activeTab === 'overview') fetchDashboard();
      if (activeTab === 'transactions') fetchTransactions(filterType);
    }, AUTO_REFRESH_MS);
    return () => clearInterval(timer);
  }, [activeTab, filterType]);

  async function apiRequest(url, options = {}) {
    const res = await fetch(url, options);
    const data = await res.json().catch(() => ({}));
    if (res.status === 401) { router.push('/'); throw new Error('Unauthorized'); }
    if (!res.ok) throw new Error(data.error || 'Request failed');
    return data;
  }

  async function fetchDashboard() {
    try {
      const data = await apiRequest('/api/finance/dashboard');
      setStats(data.stats);
    } catch (err) {
      if (err.message !== 'Unauthorized') notify(`❌ ${err.message}`);
    } finally { setLoading(false); }
  }

  async function fetchTransactions(type = '') {
    try {
      const params = type ? `?type=${type}` : '';
      const data = await apiRequest(`/api/finance/transactions${params}`);
      setTransactions(data.transactions || []);
    } catch (err) {
      if (err.message !== 'Unauthorized') notify(`❌ ${err.message}`);
    }
  }

  async function fetchBudgetByDisaster() {
    try {
      const data = await apiRequest('/api/finance/transactions');
      const grouped = {};
      (data.transactions || []).forEach((t) => {
        const key = t.report_id ? `Emergency #${t.report_id}` : 'General';
        if (!grouped[key]) grouped[key] = { label: key, expense: 0, donation: 0, procurement: 0 };
        grouped[key][t.type] = (grouped[key][t.type] || 0) + Number(t.amount);
      });
      setBudgetByDisaster(Object.values(grouped));
    } catch (err) {
      if (err.message !== 'Unauthorized') notify(`❌ ${err.message}`);
    }
  }

  async function handleAddTx() {
    if (!newTx.amount || !newTx.description) { notify('❌ Fill all fields.'); return; }
    if (Number(newTx.amount) <= 0) { notify('❌ Amount must be positive.'); return; }
    try {
      await apiRequest('/api/finance/transactions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newTx),
      });
      notify('✅ Transaction recorded!');
      setShowAdd(false);
      setNewTx({ type: 'expense', amount: '', description: '' });
      fetchTransactions(filterType);
      fetchDashboard();
    } catch (err) { notify(`❌ ${err.message}`); }
  }

  const tabs = [
    { key: 'overview', label: '📊 Overview' },
    { key: 'transactions', label: '💳 Transactions' },
    { key: 'budget', label: '  Budget by Disaster' },
  ];

  if (loading) return (
    <div className="min-h-screen bg-gray-950 flex items-center justify-center">
      <p className="text-gray-400">Loading...</p>
    </div>
  );

  return (
    <div className="min-h-screen bg-gray-950 text-white">
      <div className="border-b border-gray-800 px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 bg-yellow-600 rounded-lg flex items-center justify-center text-sm">💰</div>
          <h1 className="font-semibold text-lg">Finance Officer</h1>
        </div>
        <button onClick={() => { fetch('/api/auth/logout', { method: 'POST' }); router.push('/'); }}
          className="text-sm text-gray-400 hover:text-white transition">Logout</button>
      </div>

      <div className="border-b border-gray-800 px-6 flex gap-1">
        {tabs.map(t => (
          <button key={t.key} onClick={() => setActiveTab(t.key)}
            className={`px-4 py-3 text-sm transition border-b-2 ${activeTab === t.key ? 'border-yellow-500 text-yellow-400' : 'border-transparent text-gray-400 hover:text-white'}`}>
            {t.label}
          </button>
        ))}
      </div>

      {message && (
        <div className="mx-6 mt-4 px-4 py-2 rounded-lg bg-gray-800 text-sm">{message}</div>
      )}

      <div className="p-6 space-y-6">

        {activeTab === 'overview' && stats && (
          <div className="space-y-6">
            <h2 className="text-lg font-semibold">Financial Summary</h2>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {[
                { label: 'Total Donations', value: `Rs. ${Number(stats.totalDonations).toLocaleString()}`, color: 'text-green-400' },
                { label: 'Total Expenses', value: `Rs. ${Number(stats.totalExpenses).toLocaleString()}`, color: 'text-red-400' },
                { label: 'Total Procurement', value: `Rs. ${Number(stats.totalProcurement).toLocaleString()}`, color: 'text-blue-400' },
                { label: 'Total Records', value: stats.totalCount, color: 'text-yellow-400' },
              ].map(card => (
                <div key={card.label} className="bg-gray-900 border border-gray-800 rounded-xl p-4">
                  <p className="text-xs text-gray-400 mb-1">{card.label}</p>
                  <p className={`text-xl font-semibold ${card.color}`}>{card.value}</p>
                </div>
              ))}
            </div>
            <div className="bg-gray-900 border border-gray-800 rounded-xl p-4">
              <p className="text-xs text-gray-400 mb-1">Net Balance (Donations − Expenses − Procurement)</p>
              <p className={`text-2xl font-semibold ${(Number(stats.totalDonations) - Number(stats.totalExpenses) - Number(stats.totalProcurement)) >= 0 ? 'text-green-400' : 'text-red-400'}`}>
                Rs. {(Number(stats.totalDonations) - Number(stats.totalExpenses) - Number(stats.totalProcurement)).toLocaleString()}
              </p>
            </div>
          </div>
        )}

        {activeTab === 'transactions' && (
          <div className="bg-gray-900 border border-gray-800 rounded-2xl p-6">
            <div className="flex flex-wrap justify-between items-center gap-3 mb-4">
              <h2 className="text-lg font-semibold">Transactions</h2>
              <div className="flex gap-2">
                <select value={filterType} onChange={(e) => { setFilterType(e.target.value); fetchTransactions(e.target.value); }} className={btnGray + ' text-white'}>
                  <option value="">All Types</option>
                  {TX_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                </select>
                <button onClick={() => setShowAdd(!showAdd)} className={btnPrimary}>
                  {showAdd ? 'Cancel' : '+ Record Transaction'}
                </button>
              </div>
            </div>

            {showAdd && (
              <div className="bg-gray-800 border border-gray-700 rounded-xl p-5 mb-5 grid grid-cols-1 md:grid-cols-2 gap-4">
                <select value={newTx.type} onChange={(e) => setNewTx({ ...newTx, type: e.target.value })} className={inputClass}>
                  <option value="expense">Expense</option>
                  <option value="donation">Donation</option>
                  <option value="procurement">Procurement</option>
                </select>
                <input placeholder="Amount (Rs.)" type="number" value={newTx.amount}
                  onChange={(e) => setNewTx({ ...newTx, amount: e.target.value })} className={inputClass} />
                <input placeholder="Description" value={newTx.description}
                  onChange={(e) => setNewTx({ ...newTx, description: e.target.value })}
                  className={`md:col-span-2 ${inputClass}`} />
                <button onClick={handleAddTx} className={`md:col-span-2 ${btnPrimary} w-full py-2`}>
                  Record Transaction
                </button>
              </div>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-800">
                    {['Type', 'Amount', 'Description', 'Date'].map(h => (
                      <th key={h} className="text-left py-3 px-4 text-gray-400">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {transactions.length === 0 ? (
                    <tr><td colSpan={4} className="py-6 text-center text-gray-500">No transactions yet.</td></tr>
                  ) : transactions.map((t) => (
                    <tr key={t.transaction_id} className="border-b border-gray-800 hover:bg-gray-800 transition">
                      <td className="py-3 px-4">
                        <span className={`text-xs px-2 py-1 rounded-full ${
                          t.type === 'donation' ? 'bg-green-900 text-green-400' :
                          t.type === 'expense' ? 'bg-red-900 text-red-400' :
                          'bg-blue-900 text-blue-400'}`}>{t.type}</span>
                      </td>
                      <td className="py-3 px-4 font-medium">Rs. {Number(t.amount).toLocaleString()}</td>
                      <td className="py-3 px-4 text-gray-400">{t.description}</td>
                      <td className="py-3 px-4 text-gray-400">{new Date(t.created_at).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === 'budget' && (
          <div className="bg-gray-900 border border-gray-800 rounded-2xl p-6">
            <h2 className="text-lg font-semibold mb-4">Budget Tracking by Disaster Event</h2>
            {budgetByDisaster.length === 0 ? (
              <p className="text-gray-500 text-sm">No transactions linked to disaster events yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-gray-800">
                      {['Disaster Event', 'Donations', 'Expenses', 'Procurement', 'Net'].map(h => (
                        <th key={h} className="text-left py-3 px-4 text-gray-400">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {budgetByDisaster.map((row) => {
                      const net = (row.donation || 0) - (row.expense || 0) - (row.procurement || 0);
                      return (
                        <tr key={row.label} className="border-b border-gray-800 hover:bg-gray-800 transition">
                          <td className="py-3 px-4 font-medium">{row.label}</td>
                          <td className="py-3 px-4 text-green-400">Rs. {(row.donation || 0).toLocaleString()}</td>
                          <td className="py-3 px-4 text-red-400">Rs. {(row.expense || 0).toLocaleString()}</td>
                          <td className="py-3 px-4 text-blue-400">Rs. {(row.procurement || 0).toLocaleString()}</td>
                          <td className={`py-3 px-4 font-semibold ${net >= 0 ? 'text-green-400' : 'text-red-400'}`}>
                            Rs. {net.toLocaleString()}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

      </div>
    </div>
  );
}
'use client';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { BarChart, Bar, XAxis, YAxis, Tooltip, PieChart, Pie, Cell, ResponsiveContainer, Legend } from 'recharts';

const ROLES = ['admin', 'emergency_operator', 'field_officer', 'warehouse_manager', 'finance_officer'];
const SEVERITY = ['low', 'medium', 'high', 'critical'];
const DISASTER_TYPES = ['flood', 'earthquake', 'fire', 'other'];
const EMERGENCY_STATUSES = ['pending', 'assigned', 'in_progress', 'resolved'];
const TEAM_STATUSES = ['available', 'assigned', 'busy', 'completed'];
const COLORS = ['#ef4444', '#f97316', '#eab308', '#22c55e', '#3b82f6', '#8b5cf6'];
const AUTO_REFRESH_MS = 15000;

export default function AdminDashboard() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState('overview');
  const [stats, setStats] = useState(null);
  const [users, setUsers] = useState([]);
  const [logs, setLogs] = useState([]);
  const [emergencies, setEmergencies] = useState([]);
  const [teams, setTeams] = useState([]);
  const [resources, setResources] = useState([]);
  const [warehouses, setWarehouses] = useState([]);
  const [hospitals, setHospitals] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [approvals, setApprovals] = useState([]);
  const [misData, setMisData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [resourceThreshold, setResourceThreshold] = useState(50);
  const [misDrilldown, setMisDrilldown] = useState({ chart: '', value: '' });
  const [approvalFilter, setApprovalFilter] = useState('all');

  const [filterSeverity, setFilterSeverity] = useState('');
  const [filterType, setFilterType] = useState('');
  const [filterStatus, setFilterStatus] = useState('');

  const [showAddUser, setShowAddUser] = useState(false);
  const [showAddEmergency, setShowAddEmergency] = useState(false);
  const [showAssignTeam, setShowAssignTeam] = useState(false);
  const [showAddResource, setShowAddResource] = useState(false);
  const [showAddHospital, setShowAddHospital] = useState(false);
  const [showAddTransaction, setShowAddTransaction] = useState(false);

  const [newUser, setNewUser] = useState({ username: '', password: '', full_name: '', role: 'field_officer' });
  const [newEmergency, setNewEmergency] = useState({ location: '', disaster_type: 'flood', severity: 'medium' });
  const [newAssignment, setNewAssignment] = useState({ emergency_id: '', team_id: '' });
  const [newResource, setNewResource] = useState({ resource_name: '', resource_type: 'food', quantity: '', warehouse_id: '' });
  // FIX 4: updated hospital state
  const [newHospital, setNewHospital] = useState({ name: '', location: '', total_beds: '', available_beds: '' });
  // FIX 5: updated transaction state
  const [newTransaction, setNewTransaction] = useState({ type: 'expense', amount: '', description: '' });

  useEffect(() => { fetchDashboard(); }, []);
  useEffect(() => {
    if (activeTab === 'audit') fetchAuditLog();
    if (activeTab === 'emergencies') { fetchEmergencies(); fetchTeams(); }
    if (activeTab === 'resources') { fetchResources(); fetchWarehouses(); }
    if (activeTab === 'hospitals') fetchHospitals();
    if (activeTab === 'finance') fetchTransactions();
    if (activeTab === 'approvals') fetchApprovals();
    if (activeTab === 'mis') { fetchMis(); fetchEmergencies(); fetchTransactions(); fetchResources(); }
    if (activeTab === 'teams') fetchTeams();
  }, [activeTab]);

  useEffect(() => {
    const timer = setInterval(() => {
      refreshActiveTab(true);
    }, AUTO_REFRESH_MS);
    return () => clearInterval(timer);
  }, [activeTab, filterSeverity, filterType, filterStatus]);

  const notify = (msg) => { setMessage(msg); setTimeout(() => setMessage(''), 3000); };
  const validateRequired = (pairs) => pairs.every((value) => String(value ?? '').trim() !== '');

  const parseJsonSafe = async (res) => {
    try { return await res.json(); } catch { return {}; }
  };

  const apiRequest = async (url, options = {}) => {
    const res = await fetch(url, options);
    const data = await parseJsonSafe(res);
    if (res.status === 401) { router.push('/'); throw new Error('Unauthorized'); }
    if (!res.ok) { throw new Error(data.error || 'Request failed'); }
    return data;
  };

  async function refreshActiveTab(silent = false) {
    if (!silent) setIsRefreshing(true);
    try {
      if (activeTab === 'overview' || activeTab === 'users') await fetchDashboard();
      if (activeTab === 'audit') await fetchAuditLog();
      if (activeTab === 'emergencies') await Promise.all([fetchEmergencies(filterSeverity, filterType, filterStatus), fetchTeams()]);
      if (activeTab === 'resources') await Promise.all([fetchResources(), fetchWarehouses()]);
      if (activeTab === 'hospitals') await fetchHospitals();
      if (activeTab === 'finance') await fetchTransactions();
      if (activeTab === 'approvals') await fetchApprovals();
      if (activeTab === 'mis') await Promise.all([fetchMis(), fetchEmergencies(), fetchTransactions(), fetchResources()]);
      if (activeTab === 'teams') await fetchTeams();
    } catch (err) {
      if (!silent) notify(`❌ ${err.message}`);
    } finally {
      if (!silent) setIsRefreshing(false);
    }
  }

  async function fetchDashboard() {
    try {
      const data = await apiRequest('/api/admin/dashboard');
      setStats(data.stats); setUsers(data.users || []);
    } catch (err) {
      if (err.message !== 'Unauthorized') notify(`❌ ${err.message}`);
    } finally { setLoading(false); }
  }
  async function fetchAuditLog() {
    try {
      const data = await apiRequest('/api/admin/audit');
      setLogs(data.logs || []);
    } catch (err) { if (err.message !== 'Unauthorized') notify(`❌ ${err.message}`); }
  }
  async function fetchEmergencies(severity = '', disaster_type = '', status = '') {
    try {
      const params = new URLSearchParams();
      if (severity) params.append('severity', severity);
      if (disaster_type) params.append('disaster_type', disaster_type);
      if (status) params.append('status', status);
      const data = await apiRequest(`/api/admin/emergencies?${params.toString()}`);
      setEmergencies(data.emergencies || []);
    } catch (err) { if (err.message !== 'Unauthorized') notify(`❌ ${err.message}`); }
  }
  async function fetchTeams() {
    try {
      const data = await apiRequest('/api/admin/teams');
      setTeams(data.teams || []);
    } catch (err) { if (err.message !== 'Unauthorized') notify(`❌ ${err.message}`); }
  }
  async function fetchResources() {
    try {
      const data = await apiRequest('/api/admin/resources');
      setResources(data.resources || []);
    } catch (err) { if (err.message !== 'Unauthorized') notify(`❌ ${err.message}`); }
  }
  async function fetchWarehouses() {
    const data = await apiRequest('/api/admin/warehouses');
    setWarehouses(data.warehouses || []);
  }
  async function fetchHospitals() {
    try {
      const data = await apiRequest('/api/admin/hospitals');
      setHospitals(data.hospitals || []);
    } catch (err) { if (err.message !== 'Unauthorized') notify(`❌ ${err.message}`); }
  }
  async function fetchTransactions() {
    try {
      const data = await apiRequest('/api/admin/transactions');
      setTransactions(data.transactions || []);
    } catch (err) { if (err.message !== 'Unauthorized') notify(`❌ ${err.message}`); }
  }
  async function fetchApprovals() {
    try {
      const data = await apiRequest('/api/admin/approvals');
      setApprovals(data.requests || []);
    } catch (err) { if (err.message !== 'Unauthorized') notify(`❌ ${err.message}`); }
  }
  async function fetchMis() {
    try {
      const data = await apiRequest('/api/admin/mis');
      setMisData(data);
    } catch (err) { if (err.message !== 'Unauthorized') notify(`❌ ${err.message}`); }
  }

  const handleAddUser = async () => {
    if (!validateRequired([newUser.username, newUser.password, newUser.full_name])) { notify('❌ Fill all user fields.'); return; }
    try {
      await apiRequest('/api/admin/users', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(newUser) });
      notify('✅ User added!'); setShowAddUser(false);
      setNewUser({ username: '', password: '', full_name: '', role: 'field_officer' });
      fetchDashboard();
    } catch (err) { if (err.message !== 'Unauthorized') notify(`❌ ${err.message}`); }
  };
  const handleDeleteUser = async (user_id) => {
    if (!confirm('Delete this user?')) return;
    try {
      await apiRequest('/api/admin/users', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ user_id }) });
      notify('✅ User deleted!'); fetchDashboard();
    } catch (err) { if (err.message !== 'Unauthorized') notify(`❌ ${err.message}`); }
  };
  const handleAddEmergency = async () => {
    if (!validateRequired([newEmergency.location, newEmergency.disaster_type, newEmergency.severity])) { notify('❌ Fill all emergency fields.'); return; }
    try {
      await apiRequest('/api/admin/emergencies', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(newEmergency) });
      notify('✅ Emergency reported!'); setShowAddEmergency(false); fetchEmergencies();
    } catch (err) { if (err.message !== 'Unauthorized') notify(`❌ ${err.message}`); }
  };
  const handleAssignTeam = async () => {
    if (!validateRequired([newAssignment.emergency_id, newAssignment.team_id])) { notify('❌ Select emergency and team.'); return; }
    try {
      await apiRequest('/api/admin/teams', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(newAssignment) });
      notify('✅ Team assigned!'); setShowAssignTeam(false); fetchTeams();
    } catch (err) { if (err.message !== 'Unauthorized') notify(`❌ ${err.message}`); }
  };
  const handleAddResource = async () => {
    if (!validateRequired([newResource.resource_name, newResource.resource_type, newResource.quantity, newResource.warehouse_id])) { notify('❌ Fill all resource fields.'); return; }
    if (Number(newResource.quantity) < 0) { notify('❌ Quantity cannot be negative.'); return; }
    try {
      await apiRequest('/api/admin/resources', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(newResource) });
      notify('✅ Resource added!'); setShowAddResource(false);
      setNewResource({ resource_name: '', resource_type: 'food', quantity: '', warehouse_id: '' });
      fetchResources();
    } catch (err) { if (err.message !== 'Unauthorized') notify(`❌ ${err.message}`); }
  };
  // FIX 4: updated hospital validation and reset
  const handleAddHospital = async () => {
    if (!validateRequired([newHospital.name, newHospital.location, newHospital.total_beds, newHospital.available_beds])) { notify('❌ Fill all hospital fields.'); return; }
    try {
      await apiRequest('/api/admin/hospitals', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(newHospital) });
      notify('✅ Hospital added!'); setShowAddHospital(false);
      setNewHospital({ name: '', location: '', total_beds: '', available_beds: '' });
      fetchHospitals();
    } catch (err) { if (err.message !== 'Unauthorized') notify(`❌ ${err.message}`); }
  };
  // FIX 5: updated transaction handler to use 'type'
  const handleAddTransaction = async () => {
    if (!validateRequired([newTransaction.type, newTransaction.amount, newTransaction.description])) { notify('❌ Fill all transaction fields.'); return; }
    if (Number(newTransaction.amount) <= 0) { notify('❌ Amount must be greater than zero.'); return; }
    try {
      await apiRequest('/api/admin/transactions', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(newTransaction) });
      notify('✅ Transaction recorded!'); setShowAddTransaction(false);
      setNewTransaction({ type: 'expense', amount: '', description: '' });
      fetchTransactions(); fetchMis();
    } catch (err) { if (err.message !== 'Unauthorized') notify(`❌ ${err.message}`); }
  };
  const handleApproval = async (request_id, status) => {
    try {
      await apiRequest('/api/admin/approvals', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ request_id, status }) });
      notify(`✅ Request ${status}!`); fetchApprovals();
    } catch (err) { if (err.message !== 'Unauthorized') notify(`❌ ${err.message}`); }
  };
  const handleEmergencyStatus = async (report_id, status) => {
    try {
      await apiRequest('/api/admin/emergencies/status', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ report_id, status }) });
      notify('✅ Status updated!'); fetchEmergencies(filterSeverity, filterType, filterStatus); fetchMis();
    } catch (err) { if (err.message !== 'Unauthorized') notify(`❌ ${err.message}`); }
  };
  const handleTeamStatus = async (team_id, status) => {
    try {
      await apiRequest('/api/admin/teams/status', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ team_id, status }) });
      notify('✅ Team status updated!'); fetchTeams();
    } catch (err) { if (err.message !== 'Unauthorized') notify(`❌ ${err.message}`); }
  };
  const handleLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/');
  };

  const inputClass = "bg-gray-700 border border-gray-600 rounded-lg px-4 py-2 text-white placeholder-gray-400 focus:outline-none focus:border-red-500 w-full";
  const btnRed = "bg-red-600 hover:bg-red-700 px-4 py-2 rounded-lg text-sm transition font-medium";
  const btnGray = "bg-gray-800 hover:bg-gray-700 px-4 py-2 rounded-lg text-sm transition";
  const btnGreen = "bg-green-700 hover:bg-green-600 px-3 py-1 rounded-lg text-xs transition font-medium";
  const btnRedSm = "bg-red-700 hover:bg-red-600 px-3 py-1 rounded-lg text-xs transition font-medium";

  const TABS = [
    { key: 'overview', label: '📊 Overview' },
    { key: 'emergencies', label: '🔥 Emergencies' },
    { key: 'teams', label: '🚒 Teams' },
    { key: 'approvals', label: '✅ Approvals' },
    { key: 'users', label: '👥 Users' },
    { key: 'resources', label: '📦 Resources' },
    { key: 'hospitals', label: '🏥 Hospitals' },
    { key: 'finance', label: '💰 Finance' },
    { key: 'mis', label: '📈 MIS Report' },
    { key: 'audit', label: '📋 Audit Log' },
  ];

  const severityColor = (s) => s === 'critical' ? 'bg-red-900 text-red-400' : s === 'high' ? 'bg-orange-900 text-orange-400' : s === 'medium' ? 'bg-yellow-900 text-yellow-400' : 'bg-green-900 text-green-400';
  const statusColor = (s) => s === 'active' || s === 'pending' ? 'bg-yellow-900 text-yellow-400' : s === 'resolved' || s === 'completed' || s === 'approved' ? 'bg-green-900 text-green-400' : s === 'rejected' ? 'bg-red-900 text-red-400' : 'bg-blue-900 text-blue-400';

  const lowStockResources = useMemo(() => resources.filter((r) => Number(r.quantity ?? 0) <= Number(resourceThreshold)), [resources, resourceThreshold]);
  const resourceWorkflowRows = useMemo(() => resources.map((r) => {
    const current = Number(r.quantity ?? 0);
    const dispatched = Number(r.dispatched_quantity ?? r.dispatched ?? 0);
    const consumed = Number(r.consumed_quantity ?? r.consumed ?? 0);
    return { ...r, current, dispatched, consumed };
  }), [resources]);
  const hasResourceWorkflowFields = useMemo(() => resourceWorkflowRows.some((r) => r.dispatched > 0 || r.consumed > 0), [resourceWorkflowRows]);
  const hospitalLoad = useMemo(() => hospitals.map((h) => {
    const total = Number(h.total_beds ?? 0);
    const available = Number(h.available_beds ?? 0);
    const admitted = total - available;
    const loadPct = total > 0 ? Math.min(100, Math.round((admitted / total) * 100)) : 0;
    return { ...h, admitted, available, loadPct };
  }).sort((a, b) => b.loadPct - a.loadPct), [hospitals]);

  const misDrillRows = useMemo(() => {
    if (!misDrilldown.chart || !misDrilldown.value) return [];
    if (misDrilldown.chart === 'type') return emergencies.filter((e) => e.disaster_type === misDrilldown.value);
    if (misDrilldown.chart === 'severity') return emergencies.filter((e) => e.severity === misDrilldown.value);
    if (misDrilldown.chart === 'status') return emergencies.filter((e) => e.status === misDrilldown.value);
    if (misDrilldown.chart === 'transaction') return transactions.filter((t) => (t.type ?? '') === misDrilldown.value);
    if (misDrilldown.chart === 'resource') return resources.filter((r) => r.resource_type === misDrilldown.value);
    return [];
  }, [misDrilldown, emergencies, transactions, resources]);

  // GAP 3: response time rows — open emergencies sorted oldest first
  const responseTimeRows = useMemo(() => {
    return emergencies
      .filter((e) => e.status !== 'resolved')
      .map((e) => ({
        ...e,
        minutesOpen: Math.round((Date.now() - new Date(e.reported_at).getTime()) / 60000),
      }))
      .sort((a, b) => b.minutesOpen - a.minutesOpen);
  }, [emergencies]);

  const filteredApprovals = useMemo(() => {
    if (approvalFilter === 'all') return approvals;
    return approvals.filter((a) => a.status === approvalFilter);
  }, [approvals, approvalFilter]);

  if (loading) return (
    <div className="min-h-screen bg-gray-950 flex items-center justify-center">
      <p className="text-white text-xl">Loading...</p>
    </div>
  );

  return (
    <div className="min-h-screen bg-gray-950 text-white">
      <nav className="bg-gray-900 border-b border-gray-800 px-6 py-4 flex justify-between items-center">
        <div className="flex items-center gap-3">
          <span className="text-2xl">🚨</span>
          <span className="text-xl font-bold">DisasterMIS</span>
          <span className="bg-red-600 text-white text-xs px-2 py-1 rounded-full ml-2">Admin</span>
        </div>
        <button onClick={handleLogout} className={btnGray}>Logout</button>
      </nav>

      <div className="p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
          <h1 className="text-2xl font-bold">Admin Dashboard</h1>
          <div className="flex items-center gap-2">
            <span className="text-xs text-gray-400">Auto refresh: 15s</span>
            <button onClick={() => refreshActiveTab(false)} disabled={isRefreshing} className={`${btnGray} disabled:opacity-60 disabled:cursor-not-allowed`}>
              {isRefreshing ? 'Refreshing...' : 'Refresh Now'}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-2 mb-6 border-b border-gray-800 pb-2">
          {TABS.map((tab) => (
            <button key={tab.key} onClick={() => setActiveTab(tab.key)}
              className={`px-4 py-2 text-sm font-medium rounded-lg transition ${activeTab === tab.key ? 'bg-red-600 text-white' : 'text-gray-400 hover:text-white hover:bg-gray-800'}`}>
              {tab.label}
            </button>
          ))}
        </div>

        {message && <div className="mb-4 px-4 py-3 bg-gray-800 border border-gray-700 rounded-xl text-sm">{message}</div>}

        {/* OVERVIEW */}
        {activeTab === 'overview' && (
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            {[
              { label: 'Total Users', value: stats?.totalUsers ?? 0, icon: '👥', color: 'bg-blue-600' },
              { label: 'Active Emergencies', value: stats?.activeEmergencies ?? 0, icon: '🔥', color: 'bg-red-600' },
              { label: 'Rescue Teams', value: stats?.rescueTeams ?? 0, icon: '🚒', color: 'bg-yellow-600' },
              { label: 'Resources', value: stats?.totalResources ?? 0, icon: '📦', color: 'bg-green-600' },
            ].map((card) => (
              <div key={card.label} className="bg-gray-900 border border-gray-800 rounded-2xl p-5">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-2xl">{card.icon}</span>
                  <span className={`${card.color} text-white text-xs px-2 py-1 rounded-full`}>Live</span>
                </div>
                <p className="text-3xl font-bold">{card.value}</p>
                <p className="text-gray-400 text-sm mt-1">{card.label}</p>
              </div>
            ))}
          </div>
        )}

        {/* EMERGENCIES */}
        {activeTab === 'emergencies' && (
          <div className="space-y-4">
            <div className="flex gap-3">
              <button onClick={() => setShowAddEmergency(!showAddEmergency)} className={btnRed}>{showAddEmergency ? 'Cancel' : '+ Report Emergency'}</button>
              <button onClick={() => setShowAssignTeam(!showAssignTeam)} className={btnGray}>{showAssignTeam ? 'Cancel' : '🚒 Assign Team'}</button>
            </div>
            {showAddEmergency && (
              <div className="bg-gray-900 border border-gray-800 rounded-2xl p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
                <input placeholder="Location" value={newEmergency.location} onChange={(e) => setNewEmergency({ ...newEmergency, location: e.target.value })} className={inputClass} />
                <select value={newEmergency.disaster_type} onChange={(e) => setNewEmergency({ ...newEmergency, disaster_type: e.target.value })} className={inputClass}>
                  {DISASTER_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                </select>
                <select value={newEmergency.severity} onChange={(e) => setNewEmergency({ ...newEmergency, severity: e.target.value })} className={inputClass}>
                  {SEVERITY.map(s => <option key={s} value={s}>{s}</option>)}
                </select>
                <button onClick={handleAddEmergency} className={`md:col-span-2 ${btnRed} w-full py-2`}>Submit Emergency</button>
              </div>
            )}
            {showAssignTeam && (
              <div className="bg-gray-900 border border-gray-800 rounded-2xl p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
                <select value={newAssignment.emergency_id} onChange={(e) => setNewAssignment({ ...newAssignment, emergency_id: e.target.value })} className={inputClass}>
                  <option value="">Select Emergency</option>
                  {emergencies.map(e => <option key={e.report_id} value={e.report_id}>{e.location} - {e.disaster_type}</option>)}
                </select>
                <select value={newAssignment.team_id} onChange={(e) => setNewAssignment({ ...newAssignment, team_id: e.target.value })} className={inputClass}>
                  <option value="">Select Team</option>
                  {teams.map(t => <option key={t.team_id} value={t.team_id}>{t.team_name}</option>)}
                </select>
                <button onClick={handleAssignTeam} className={`md:col-span-2 ${btnRed} w-full py-2`}>Assign Team</button>
              </div>
            )}
            <div className="bg-gray-900 border border-gray-800 rounded-2xl p-6">
              <div className="flex flex-wrap gap-3 mb-4 items-center justify-between">
                <h2 className="text-lg font-semibold">All Emergencies</h2>
                <div className="flex gap-2 flex-wrap">
                  <select value={filterSeverity} onChange={(e) => { setFilterSeverity(e.target.value); fetchEmergencies(e.target.value, filterType, filterStatus); }} className="bg-gray-700 border border-gray-600 rounded-lg px-3 py-1.5 text-white text-xs focus:outline-none focus:border-red-500">
                    <option value="">All Severities</option>
                    {SEVERITY.map(s => <option key={s} value={s}>{s}</option>)}
                  </select>
                  <select value={filterType} onChange={(e) => { setFilterType(e.target.value); fetchEmergencies(filterSeverity, e.target.value, filterStatus); }} className="bg-gray-700 border border-gray-600 rounded-lg px-3 py-1.5 text-white text-xs focus:outline-none focus:border-red-500">
                    <option value="">All Types</option>
                    {DISASTER_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                  </select>
                  <select value={filterStatus} onChange={(e) => { setFilterStatus(e.target.value); fetchEmergencies(filterSeverity, filterType, e.target.value); }} className="bg-gray-700 border border-gray-600 rounded-lg px-3 py-1.5 text-white text-xs focus:outline-none focus:border-red-500">
                    <option value="">All Statuses</option>
                    {EMERGENCY_STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
                  </select>
                  <button onClick={() => { setFilterSeverity(''); setFilterType(''); setFilterStatus(''); fetchEmergencies(); }} className="bg-gray-700 hover:bg-gray-600 px-3 py-1.5 rounded-lg text-xs transition">Clear Filters</button>
                </div>
              </div>
              {emergencies.length === 0 ? <p className="text-gray-500 text-sm">No emergencies found.</p> : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-gray-800">
                        {['Location', 'Type', 'Severity', 'Status', 'Reported At', 'Update Status'].map(h => (
                          <th key={h} className="text-left py-3 px-4 text-gray-400">{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {emergencies.map((e) => (
                        <tr key={e.report_id} className="border-b border-gray-800 hover:bg-gray-800 transition">
                          <td className="py-3 px-4 font-medium">{e.location}</td>
                          <td className="py-3 px-4 text-gray-400">{e.disaster_type}</td>
                          <td className="py-3 px-4"><span className={`text-xs px-2 py-1 rounded-full ${severityColor(e.severity)}`}>{e.severity}</span></td>
                          <td className="py-3 px-4"><span className={`text-xs px-2 py-1 rounded-full ${statusColor(e.status)}`}>{e.status}</span></td>
                          <td className="py-3 px-4 text-gray-400">{new Date(e.reported_at).toLocaleString()}</td>
                          <td className="py-3 px-4">
                            <select value={e.status} onChange={(ev) => handleEmergencyStatus(e.report_id, ev.target.value)} className="bg-gray-700 border border-gray-600 rounded-lg px-2 py-1 text-white text-xs focus:outline-none focus:border-red-500">
                              {EMERGENCY_STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
                            </select>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TEAMS */}
        {activeTab === 'teams' && (
          <div className="bg-gray-900 border border-gray-800 rounded-2xl p-6">
            <h2 className="text-lg font-semibold mb-4">Rescue Teams</h2>
            {teams.length === 0 ? <p className="text-gray-500 text-sm">No teams found.</p> : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-gray-800">
                      {['Team Name', 'Type', 'Location', 'Status', 'Update Status'].map(h => (
                        <th key={h} className="text-left py-3 px-4 text-gray-400">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {teams.map((t) => (
                      <tr key={t.team_id} className="border-b border-gray-800 hover:bg-gray-800 transition">
                        <td className="py-3 px-4 font-medium">{t.team_name}</td>
                        <td className="py-3 px-4 text-gray-400">{t.team_type}</td>
                        <td className="py-3 px-4 text-gray-400">{t.current_location}</td>
                        <td className="py-3 px-4"><span className={`text-xs px-2 py-1 rounded-full ${statusColor(t.status)}`}>{t.status}</span></td>
                        <td className="py-3 px-4">
                          <select value={t.status} onChange={(ev) => handleTeamStatus(t.team_id, ev.target.value)} className="bg-gray-700 border border-gray-600 rounded-lg px-2 py-1 text-white text-xs focus:outline-none focus:border-red-500">
                            {TEAM_STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* APPROVALS */}
        {activeTab === 'approvals' && (
          <div className="bg-gray-900 border border-gray-800 rounded-2xl p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <h2 className="text-lg font-semibold">Approval Requests</h2>
              <select value={approvalFilter} onChange={(e) => setApprovalFilter(e.target.value)} className="bg-gray-700 border border-gray-600 rounded-lg px-3 py-1.5 text-white text-xs focus:outline-none focus:border-red-500">
                <option value="all">All</option>
                <option value="pending">Pending</option>
                <option value="approved">Approved</option>
                <option value="rejected">Rejected</option>
              </select>
            </div>
            {filteredApprovals.length === 0 ? <p className="text-gray-500 text-sm">No requests for this filter.</p> : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-gray-800">
                      {['Requested By', 'Role', 'Type', 'Remarks', 'Status', 'Requested At', 'Actions'].map(h => (
                        <th key={h} className="text-left py-3 px-4 text-gray-400">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {filteredApprovals.map((a) => (
                      <tr key={a.request_id} className="border-b border-gray-800 hover:bg-gray-800 transition">
                        <td className="py-3 px-4 font-medium">{a.requester_name}</td>
                        <td className="py-3 px-4 text-gray-400">{a.requester_role}</td>
                        <td className="py-3 px-4 text-gray-400">{a.request_type}</td>
                        <td className="py-3 px-4 text-gray-400">{a.remarks ?? '-'}</td>
                        <td className="py-3 px-4"><span className={`text-xs px-2 py-1 rounded-full ${statusColor(a.status)}`}>{a.status}</span></td>
                        <td className="py-3 px-4 text-gray-400">{a.requested_at ? new Date(a.requested_at).toLocaleString() : '-'}</td>
                        <td className="py-3 px-4">
                          {a.status === 'pending' && (
                            <div className="flex gap-2">
                              <button onClick={() => handleApproval(a.request_id, 'approved')} className={btnGreen}>Approve</button>
                              <button onClick={() => handleApproval(a.request_id, 'rejected')} className={btnRedSm}>Reject</button>
                            </div>
                          )}
                          {a.status !== 'pending' && <span className="text-gray-500 text-xs">Reviewed</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* USERS */}
        {activeTab === 'users' && (
          <div className="bg-gray-900 border border-gray-800 rounded-2xl p-6">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-lg font-semibold">System Users</h2>
              <button onClick={() => setShowAddUser(!showAddUser)} className={btnRed}>{showAddUser ? 'Cancel' : '+ Add User'}</button>
            </div>
            {showAddUser && (
              <div className="bg-gray-800 border border-gray-700 rounded-xl p-5 mb-5 grid grid-cols-1 md:grid-cols-2 gap-4">
                <input placeholder="Full Name" value={newUser.full_name} onChange={(e) => setNewUser({ ...newUser, full_name: e.target.value })} className={inputClass} />
                <input placeholder="Username" value={newUser.username} onChange={(e) => setNewUser({ ...newUser, username: e.target.value })} className={inputClass} />
                <input placeholder="Password" type="password" value={newUser.password} onChange={(e) => setNewUser({ ...newUser, password: e.target.value })} className={inputClass} />
                <select value={newUser.role} onChange={(e) => setNewUser({ ...newUser, role: e.target.value })} className={inputClass}>
                  {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
                </select>
                <button onClick={handleAddUser} className={`md:col-span-2 ${btnRed} w-full py-2`}>Create User</button>
              </div>
            )}
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-800">
                    {['Name', 'Username', 'Role', 'Action'].map(h => <th key={h} className="text-left py-3 px-4 text-gray-400">{h}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {users.map((user) => (
                    <tr key={user.user_id} className="border-b border-gray-800 hover:bg-gray-800 transition">
                      <td className="py-3 px-4 font-medium">{user.full_name}</td>
                      <td className="py-3 px-4 text-gray-400">{user.username}</td>
                      <td className="py-3 px-4"><span className="bg-gray-700 text-gray-300 text-xs px-2 py-1 rounded-full">{user.role}</span></td>
                      <td className="py-3 px-4">
                        <button onClick={() => handleDeleteUser(user.user_id)} className="text-red-400 hover:text-red-300 text-xs border border-red-800 hover:border-red-600 px-3 py-1 rounded-lg transition">Delete</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* RESOURCES */}
        {activeTab === 'resources' && (
          <div className="bg-gray-900 border border-gray-800 rounded-2xl p-6">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-lg font-semibold">Resources</h2>
              <button onClick={() => setShowAddResource(!showAddResource)} className={btnRed}>{showAddResource ? 'Cancel' : '+ Add Resource'}</button>
            </div>
            <div className="bg-gray-800 border border-gray-700 rounded-xl p-4 mb-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold">Low Stock Alerts</p>
                  <p className="text-xs text-gray-400">Track items that require restocking.</p>
                </div>
                <div className="flex items-center gap-2">
                  <label className="text-xs text-gray-400">Threshold</label>
                  <input type="number" min="0" value={resourceThreshold} onChange={(e) => setResourceThreshold(Number(e.target.value || 0))} className="w-24 bg-gray-700 border border-gray-600 rounded-lg px-3 py-1.5 text-sm" />
                </div>
              </div>
              <div className="mt-3">
                {lowStockResources.length === 0 ? (
                  <p className="text-xs text-green-400">All resources are above threshold.</p>
                ) : (
                  <p className="text-xs text-yellow-400">{lowStockResources.length} resource(s) at or below threshold.</p>
                )}
              </div>
            </div>
            {showAddResource && (
              <div className="bg-gray-800 border border-gray-700 rounded-xl p-5 mb-5 grid grid-cols-1 md:grid-cols-2 gap-4">
                <input placeholder="Resource Name" value={newResource.resource_name} onChange={(e) => setNewResource({ ...newResource, resource_name: e.target.value })} className={inputClass} />
                <select value={newResource.resource_type} onChange={(e) => setNewResource({ ...newResource, resource_type: e.target.value })} className={inputClass}>
                  <option value="food">food</option>
                  <option value="water">water</option>
                  <option value="medicine">medicine</option>
                  <option value="shelter">shelter</option>
                </select>
                <input placeholder="Quantity" type="number" value={newResource.quantity} onChange={(e) => setNewResource({ ...newResource, quantity: e.target.value })} className={inputClass} />
                <select value={newResource.warehouse_id} onChange={(e) => setNewResource({ ...newResource, warehouse_id: e.target.value })} className={inputClass}>
                  <option value="">Select Warehouse</option>
                  {warehouses.map((w) => (
                    <option key={w.warehouse_id} value={w.warehouse_id}>{w.name} — {w.location}</option>
                  ))}
                </select>
                <button onClick={handleAddResource} className={`md:col-span-2 ${btnRed} w-full py-2`}>Add Resource</button>
              </div>
            )}
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-800">
                    {['Name', 'Type', 'Current', 'Dispatched', 'Consumed', 'Warehouse', 'Stock Alert'].map(h => <th key={h} className="text-left py-3 px-4 text-gray-400">{h}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {resourceWorkflowRows.length === 0 ? (
                    <tr><td colSpan={7} className="py-6 text-center text-gray-500">No resources found.</td></tr>
                  ) : resourceWorkflowRows.map((r) => (
                    <tr key={r.resource_id} className="border-b border-gray-800 hover:bg-gray-800 transition">
                      <td className="py-3 px-4 font-medium">{r.resource_name}</td>
                      <td className="py-3 px-4 text-gray-400">{r.resource_type}</td>
                      <td className="py-3 px-4">{r.current}</td>
                      <td className="py-3 px-4">{r.dispatched}</td>
                      <td className="py-3 px-4">{r.consumed}</td>
                      <td className="py-3 px-4 text-gray-400">{r.warehouse_location ?? r.warehouse_id}</td>
                      <td className="py-3 px-4">
                        {Number(r.current ?? 0) <= Number(resourceThreshold) ? (
                          <span className="text-xs px-2 py-1 rounded-full bg-yellow-900 text-yellow-400">Low Stock</span>
                        ) : (
                          <span className="text-xs px-2 py-1 rounded-full bg-green-900 text-green-400">Healthy</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!hasResourceWorkflowFields && (
              <p className="mt-3 text-xs text-gray-500">Note: dispatched/consumed are shown as 0 because these fields are not available from current backend data.</p>
            )}
          </div>
        )}

        {/* HOSPITALS */}
        {activeTab === 'hospitals' && (
          <div className="bg-gray-900 border border-gray-800 rounded-2xl p-6">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-lg font-semibold">Hospitals</h2>
              <button onClick={() => setShowAddHospital(!showAddHospital)} className={btnRed}>{showAddHospital ? 'Cancel' : '+ Add Hospital'}</button>
            </div>
            {showAddHospital && (
              <div className="bg-gray-800 border border-gray-700 rounded-xl p-5 mb-5 grid grid-cols-1 md:grid-cols-2 gap-4">
                <input placeholder="Hospital Name" value={newHospital.name} onChange={(e) => setNewHospital({ ...newHospital, name: e.target.value })} className={inputClass} />
                <input placeholder="Location" value={newHospital.location} onChange={(e) => setNewHospital({ ...newHospital, location: e.target.value })} className={inputClass} />
                {/* FIX 4: total_beds and available_beds */}
                <input placeholder="Total Beds" type="number" value={newHospital.total_beds} onChange={(e) => setNewHospital({ ...newHospital, total_beds: e.target.value })} className={inputClass} />
                <input placeholder="Available Beds" type="number" value={newHospital.available_beds} onChange={(e) => setNewHospital({ ...newHospital, available_beds: e.target.value })} className={inputClass} />
                <button onClick={handleAddHospital} className={`md:col-span-2 ${btnRed} w-full py-2`}>Add Hospital</button>
              </div>
            )}
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-800">
                    {/* FIX 4: updated headers */}
                    {['Name', 'Location', 'Total Beds', 'Available Beds', 'Admitted', 'Load'].map(h => <th key={h} className="text-left py-3 px-4 text-gray-400">{h}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {hospitalLoad.length === 0 ? (
                    <tr><td colSpan={6} className="py-6 text-center text-gray-500">No hospitals found.</td></tr>
                  ) : hospitalLoad.map((h) => (
                    <tr key={h.hospital_id} className="border-b border-gray-800 hover:bg-gray-800 transition">
                      <td className="py-3 px-4 font-medium">{h.name}</td>
                      <td className="py-3 px-4 text-gray-400">{h.location}</td>
                      <td className="py-3 px-4">{h.total_beds}</td>
                      <td className="py-3 px-4">{h.available_beds}</td>
                      <td className="py-3 px-4">{h.admitted}</td>
                      <td className="py-3 px-4">
                        <span className={`text-xs px-2 py-1 rounded-full ${h.loadPct >= 85 ? 'bg-red-900 text-red-400' : h.loadPct >= 60 ? 'bg-yellow-900 text-yellow-400' : 'bg-green-900 text-green-400'}`}>
                          {h.loadPct}% Load
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* FINANCE */}
        {activeTab === 'finance' && (
          <div className="bg-gray-900 border border-gray-800 rounded-2xl p-6">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-lg font-semibold">Transactions</h2>
              <button onClick={() => setShowAddTransaction(!showAddTransaction)} className={btnRed}>{showAddTransaction ? 'Cancel' : '+ Record Transaction'}</button>
            </div>
            {showAddTransaction && (
              <div className="bg-gray-800 border border-gray-700 rounded-xl p-5 mb-5 grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* FIX 5: use 'type' and correct ENUM values */}
                <select value={newTransaction.type} onChange={(e) => setNewTransaction({ ...newTransaction, type: e.target.value })} className={inputClass}>
                  <option value="expense">Expense</option>
                  <option value="donation">Donation</option>
                  <option value="procurement">Procurement</option>
                </select>
                <input placeholder="Amount" type="number" value={newTransaction.amount} onChange={(e) => setNewTransaction({ ...newTransaction, amount: e.target.value })} className={inputClass} />
                <input placeholder="Description" value={newTransaction.description} onChange={(e) => setNewTransaction({ ...newTransaction, description: e.target.value })} className={`md:col-span-2 ${inputClass}`} />
                <button onClick={handleAddTransaction} className={`md:col-span-2 ${btnRed} w-full py-2`}>Record Transaction</button>
              </div>
            )}
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-800">
                    {['Type', 'Amount', 'Description', 'Date'].map(h => <th key={h} className="text-left py-3 px-4 text-gray-400">{h}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {transactions.length === 0 ? (
                    <tr><td colSpan={4} className="py-6 text-center text-gray-500">No transactions yet.</td></tr>
                  ) : transactions.map((t) => (
                    <tr key={t.transaction_id} className="border-b border-gray-800 hover:bg-gray-800 transition">
                      <td className="py-3 px-4">
                        {/* FIX 5: use t.type instead of t.transaction_type */}
                        <span className={`text-xs px-2 py-1 rounded-full ${t.type === 'donation' ? 'bg-green-900 text-green-400' : t.type === 'expense' ? 'bg-red-900 text-red-400' : 'bg-blue-900 text-blue-400'}`}>{t.type}</span>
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

        {/* MIS REPORT */}
        {activeTab === 'mis' && (
          <div className="space-y-6">
            <h2 className="text-lg font-semibold">MIS Reports & Analytics</h2>
            {!misData ? <p className="text-gray-500 text-sm">Loading charts...</p> : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="bg-gray-900 border border-gray-800 rounded-2xl p-5">
                  <h3 className="text-sm font-semibold text-gray-300 mb-4">Emergencies by Type</h3>
                  <ResponsiveContainer width="100%" height={220}>
                    <BarChart data={misData.emergenciesByType}>
                      <XAxis dataKey="disaster_type" stroke="#9ca3af" fontSize={12} />
                      <YAxis stroke="#9ca3af" fontSize={12} />
                      <Tooltip contentStyle={{ backgroundColor: '#1f2937', border: 'none', color: '#fff' }} />
                      <Bar dataKey="count" fill="#ef4444" radius={[4, 4, 0, 0]} onClick={(p) => p?.disaster_type && setMisDrilldown({ chart: 'type', value: p.disaster_type })} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <div className="bg-gray-900 border border-gray-800 rounded-2xl p-5">
                  <h3 className="text-sm font-semibold text-gray-300 mb-4">Emergencies by Severity</h3>
                  <ResponsiveContainer width="100%" height={220}>
                    <PieChart>
                      <Pie data={misData.emergenciesBySeverity} dataKey="count" nameKey="severity" cx="50%" cy="50%" outerRadius={80} label onClick={(p) => p?.severity && setMisDrilldown({ chart: 'severity', value: p.severity })}>
                        {misData.emergenciesBySeverity.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                      </Pie>
                      <Tooltip contentStyle={{ backgroundColor: '#1f2937', border: 'none', color: '#fff' }} />
                      <Legend />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="bg-gray-900 border border-gray-800 rounded-2xl p-5">
                  <h3 className="text-sm font-semibold text-gray-300 mb-4">Emergency Status Breakdown</h3>
                  <ResponsiveContainer width="100%" height={220}>
                    <BarChart data={misData.emergenciesByStatus}>
                      <XAxis dataKey="status" stroke="#9ca3af" fontSize={12} />
                      <YAxis stroke="#9ca3af" fontSize={12} />
                      <Tooltip contentStyle={{ backgroundColor: '#1f2937', border: 'none', color: '#fff' }} />
                      <Bar dataKey="count" fill="#3b82f6" radius={[4, 4, 0, 0]} onClick={(p) => p?.status && setMisDrilldown({ chart: 'status', value: p.status })} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <div className="bg-gray-900 border border-gray-800 rounded-2xl p-5">
                  <h3 className="text-sm font-semibold text-gray-300 mb-4">Financial Summary</h3>
                  <ResponsiveContainer width="100%" height={220}>
                    {/* FIX 5: use 'type' as dataKey */}
                    <BarChart data={misData.financialSummary}>
                      <XAxis dataKey="type" stroke="#9ca3af" fontSize={12} />
                      <YAxis stroke="#9ca3af" fontSize={12} />
                      <Tooltip contentStyle={{ backgroundColor: '#1f2937', border: 'none', color: '#fff' }} />
                      <Bar dataKey="total" fill="#22c55e" radius={[4, 4, 0, 0]} onClick={(p) => p?.type && setMisDrilldown({ chart: 'transaction', value: p.type })} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <div className="bg-gray-900 border border-gray-800 rounded-2xl col-span-1 md:col-span-2 p-5">
                  <h3 className="text-sm font-semibold text-gray-300 mb-4">Resource Utilization by Type</h3>
                  <ResponsiveContainer width="100%" height={220}>
                    <BarChart data={misData.resourceSummary}>
                      <XAxis dataKey="resource_type" stroke="#9ca3af" fontSize={12} />
                      <YAxis stroke="#9ca3af" fontSize={12} />
                      <Tooltip contentStyle={{ backgroundColor: '#1f2937', border: 'none', color: '#fff' }} />
                      <Bar dataKey="total" fill="#8b5cf6" radius={[4, 4, 0, 0]} onClick={(p) => p?.resource_type && setMisDrilldown({ chart: 'resource', value: p.resource_type })} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                {/* GAP 3: Response Time Analysis */}
                <div className="bg-gray-900 border border-gray-800 rounded-2xl col-span-1 md:col-span-2 p-5">
                  <h3 className="text-sm font-semibold text-gray-300 mb-4">⏱ Response Time Analysis (Open Incidents)</h3>
                  {responseTimeRows.length === 0 ? (
                    <p className="text-xs text-green-400">No open incidents — all emergencies resolved.</p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="border-b border-gray-800">
                            {['ID', 'Location', 'Type', 'Severity', 'Status', 'Reported At', 'Time Open'].map(h => (
                              <th key={h} className="text-left py-2 px-3 text-gray-400">{h}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {responseTimeRows.slice(0, 10).map((e) => (
                            <tr key={e.report_id} className="border-b border-gray-800 hover:bg-gray-800 transition">
                              <td className="py-2 px-3 text-gray-400">#{e.report_id}</td>
                              <td className="py-2 px-3 font-medium">{e.location}</td>
                              <td className="py-2 px-3 text-gray-400">{e.disaster_type}</td>
                              <td className="py-2 px-3">
                                <span className={`text-xs px-2 py-0.5 rounded-full ${severityColor(e.severity)}`}>{e.severity}</span>
                              </td>
                              <td className="py-2 px-3">
                                <span className={`text-xs px-2 py-0.5 rounded-full ${statusColor(e.status)}`}>{e.status}</span>
                              </td>
                              <td className="py-2 px-3 text-gray-400">{new Date(e.reported_at).toLocaleString()}</td>
                              <td className={`py-2 px-3 font-semibold ${e.minutesOpen > 120 ? 'text-red-400' : e.minutesOpen > 60 ? 'text-yellow-400' : 'text-green-400'}`}>
                                {e.minutesOpen >= 60
                                  ? `${Math.floor(e.minutesOpen / 60)}h ${e.minutesOpen % 60}m`
                                  : `${e.minutesOpen}m`}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                <div className="bg-gray-900 border border-gray-800 rounded-2xl col-span-1 md:col-span-2 p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                    <h3 className="text-sm font-semibold text-gray-300">Drill-down Results</h3>
                    <button onClick={() => setMisDrilldown({ chart: '', value: '' })} className="bg-gray-800 hover:bg-gray-700 px-3 py-1.5 rounded-lg text-xs">Clear Drill-down</button>
                  </div>
                  {!misDrilldown.chart ? (
                    <p className="text-xs text-gray-400">Click a chart segment/bar to drill down.</p>
                  ) : (
                    <>
                      <p className="text-xs text-gray-400 mb-3">Filter: <span className="text-white">{misDrilldown.chart}</span> = <span className="text-white">{misDrilldown.value}</span></p>
                      <p className="text-xs text-gray-400">Matched rows: {misDrillRows.length}</p>
                      <div className="mt-3 overflow-x-auto">
                        <table className="w-full text-xs">
                          <thead>
                            <tr className="border-b border-gray-800">
                              <th className="text-left py-2 px-3 text-gray-400">Preview</th>
                              <th className="text-left py-2 px-3 text-gray-400">Details</th>
                            </tr>
                          </thead>
                          <tbody>
                            {misDrillRows.slice(0, 8).map((row, idx) => (
                              <tr key={`${misDrilldown.chart}-${idx}`} className="border-b border-gray-800">
                                <td className="py-2 px-3 text-gray-300">{row.location || row.resource_name || row.description || row.type || row.status || '-'}</td>
                                <td className="py-2 px-3 text-gray-500">{row.disaster_type || row.severity || row.resource_type || row.amount || row.created_at || row.reported_at || '-'}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* AUDIT LOG */}
        {activeTab === 'audit' && (
          <div className="bg-gray-900 border border-gray-800 rounded-2xl p-6">
            <h2 className="text-lg font-semibold mb-4">Audit Log</h2>
            {logs.length === 0 ? <p className="text-gray-500 text-sm">No audit logs yet.</p> : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-gray-800">
                      {['Table', 'Action', 'Logged At'].map(h => <th key={h} className="text-left py-3 px-4 text-gray-400">{h}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {logs.map((log) => (
                      <tr key={log.log_id} className="border-b border-gray-800 hover:bg-gray-800 transition">
                        <td className="py-3 px-4 font-medium">{log.table_name}</td>
                        <td className="py-3 px-4">
                          <span className={`text-xs px-2 py-1 rounded-full ${log.action === 'INSERT' ? 'bg-green-900 text-green-400' : log.action === 'UPDATE' ? 'bg-yellow-900 text-yellow-400' : 'bg-red-900 text-red-400'}`}>{log.action}</span>
                        </td>
                        {/* FIX 6: use logged_at */}
                        <td className="py-3 px-4 text-gray-400">
                          {log.logged_at ? new Date(log.logged_at).toLocaleString() : '-'}
                        </td>
                      </tr>
                    ))}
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
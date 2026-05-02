'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';

const AUTO_REFRESH_MS = 10000;

export default function WarehouseDashboard() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState('overview');
  const [stats, setStats] = useState(null);
  const [resources, setResources] = useState([]);
  const [allocations, setAllocations] = useState([]);
  const [movements, setMovements] = useState([]);
  const [requests, setRequests] = useState([]);
  const [emergencies, setEmergencies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');

  const [threshold, setThreshold] = useState(50);
  const [resourceTypeFilter, setResourceTypeFilter] = useState('');
  const [lowOnly, setLowOnly] = useState(false);
const [warehouses, setWarehouses] = useState([]);

  const [newResource, setNewResource] = useState({ resource_name: '', resource_type: '', quantity: '', warehouse_id: '' });
  const [newAllocation, setNewAllocation] = useState({ resource_id: '', emergency_id: '', quantity: '', note: '' });
  const [newMovement, setNewMovement] = useState({ resource_id: '', movement_type: 'restock', quantity: '', note: '' });
  const [newRequest, setNewRequest] = useState({ request_type: 'resource_distribution', description: '' });

  const [showAddResource, setShowAddResource] = useState(false);
  const [showAllocation, setShowAllocation] = useState(false);
  const [showMovement, setShowMovement] = useState(false);
  const [showRequest, setShowRequest] = useState(false);

  const inputClass = 'bg-gray-700 border border-gray-600 rounded-lg px-4 py-2 text-white placeholder-gray-400 focus:outline-none focus:border-amber-500 w-full';
  const btnPrimary = 'bg-amber-600 hover:bg-amber-700 px-4 py-2 rounded-lg text-sm transition font-medium';
  const btnGray = 'bg-gray-800 hover:bg-gray-700 px-4 py-2 rounded-lg text-sm transition';

  const lowStockRows = useMemo(
    () => resources.filter((r) => Number(r.quantity ?? 0) <= Number(threshold)),
    [resources, threshold]
  );

  const resourceTypes = useMemo(
    () => Array.from(new Set(resources.map((r) => r.resource_type).filter(Boolean))).sort(),
    [resources]
  );

  const notify = (msg) => {
    setMessage(msg);
    setTimeout(() => setMessage(''), 3000);
  };

  async function parseJsonSafe(res) {
    try {
      return await res.json();
    } catch {
      return {};
    }
  }

  async function apiRequest(url, options = {}) {
    const res = await fetch(url, options);
    const data = await parseJsonSafe(res);
    if (res.status === 401) {
      router.push('/');
      throw new Error('Unauthorized');
    }
    if (!res.ok) throw new Error(data.error || 'Request failed');
    return data;
  }

  async function fetchOverview() {
    const data = await apiRequest('/api/warehouse/dashboard');
    setStats(data.stats || {});
  }

  async function fetchResources() {
    const params = new URLSearchParams();
    if (resourceTypeFilter) params.append('resource_type', resourceTypeFilter);
    params.append('threshold', String(threshold));
    params.append('low_only', String(lowOnly));
    const data = await apiRequest(`/api/warehouse/resources?${params.toString()}`);
    setResources(data.resources || []);
  }

  async function fetchAllocations() {
    const data = await apiRequest('/api/warehouse/allocations');
    setAllocations(data.allocations || []);
  }

  async function fetchMovements() {
    const data = await apiRequest('/api/warehouse/movements');
    setMovements(data.movements || []);
  }

  async function fetchRequests() {
    const data = await apiRequest('/api/warehouse/requests');
    setRequests(data.requests || []);
  }

  async function fetchEmergencies() {
    const data = await apiRequest('/api/operator/emergencies');
    setEmergencies(data.emergencies || []);
  }

  async function fetchWarehouses() {
  const data = await apiRequest('/api/admin/warehouses');
  setWarehouses(data.warehouses || []);
}

  async function refreshActive() {
    if (activeTab === 'overview') await fetchOverview();
    if (activeTab === 'inventory') await fetchResources();
    if (activeTab === 'allocations') await Promise.all([fetchAllocations(), fetchResources(), fetchEmergencies()]);
    if (activeTab === 'movements') await Promise.all([fetchMovements(), fetchResources()]);
    if (activeTab === 'requests') await fetchRequests();
  }

  async function handleTabChange(tab) {
    setActiveTab(tab);
    try {
      if (tab === 'overview') await fetchOverview();
      if (tab === 'inventory') await fetchResources();
      if (tab === 'allocations') await Promise.all([fetchAllocations(), fetchResources(), fetchEmergencies()]);
      if (tab === 'movements') await Promise.all([fetchMovements(), fetchResources()]);
      if (tab === 'requests') await fetchRequests();
    } catch {
      // request helpers already provide errors
    }
  }

  async function handleAddResource() {
    const qty = Number(newResource.quantity);
    if (!newResource.resource_name || !newResource.resource_type || !newResource.warehouse_id || !Number.isFinite(qty) || qty < 0) {
      return notify('❌ Fill resource fields correctly.');
    }
    try {
      await apiRequest('/api/warehouse/resources', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...newResource, quantity: qty }),
      });
      notify('✅ Resource added.');
      setNewResource({ resource_name: '', resource_type: '', quantity: '', warehouse_id: '' });
      setShowAddResource(false);
      await fetchResources();
      await fetchOverview();
    } catch (err) {
      if (err.message !== 'Unauthorized') notify(`❌ ${err.message}`);
    }
  }

  async function handleCreateAllocation() {
    const qty = Number(newAllocation.quantity);
    if (!newAllocation.resource_id || !newAllocation.emergency_id || !Number.isFinite(qty) || qty <= 0) {
      return notify('❌ Fill allocation fields correctly.');
    }
    try {
      await apiRequest('/api/warehouse/allocations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...newAllocation, quantity: qty }),
      });
      notify('✅ Allocation request submitted for approval.');
      setNewAllocation({ resource_id: '', emergency_id: '', quantity: '', note: '' });
      setShowAllocation(false);
      await fetchAllocations();
      await fetchRequests();
      await fetchOverview();
    } catch (err) {
      if (err.message !== 'Unauthorized') notify(`❌ ${err.message}`);
    }
  }

  async function handleCreateMovement() {
    const qty = Number(newMovement.quantity);
    if (!newMovement.resource_id || !newMovement.movement_type || !Number.isFinite(qty) || qty <= 0) {
      return notify('❌ Fill movement fields correctly.');
    }
    try {
      await apiRequest('/api/warehouse/resources', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...newMovement, quantity: qty }),
      });
      notify('✅ Stock movement recorded.');
      setNewMovement({ resource_id: '', movement_type: 'restock', quantity: '', note: '' });
      setShowMovement(false);
      await Promise.all([fetchResources(), fetchMovements(), fetchOverview()]);
    } catch (err) {
      if (err.message !== 'Unauthorized') notify(`❌ ${err.message}`);
    }
  }

  async function handleCreateRequest() {
    if (!newRequest.request_type || !newRequest.description.trim()) {
      return notify('❌ Add a valid approval request.');
    }
    try {
      await apiRequest('/api/warehouse/requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newRequest),
      });
      notify('✅ Approval request submitted.');
      setNewRequest({ request_type: 'resource_distribution', description: '' });
      setShowRequest(false);
      await fetchRequests();
      await fetchOverview();
    } catch (err) {
      if (err.message !== 'Unauthorized') notify(`❌ ${err.message}`);
    }
  }

  async function handleLogout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/');
  }

  useEffect(() => {
    (async () => {
      try {
        await Promise.all([fetchOverview(), fetchResources(), fetchAllocations(), fetchMovements(), fetchRequests(), fetchEmergencies().catch(() => {}), fetchWarehouses().catch(() => {})]);
      } catch (err) {
        if (err.message !== 'Unauthorized') notify(`❌ ${err.message}`);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  useEffect(() => {
    const timer = setInterval(() => {
      refreshActive().catch(() => {});
    }, AUTO_REFRESH_MS);
    return () => clearInterval(timer);
  }, [activeTab, threshold, resourceTypeFilter, lowOnly]);

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-950 flex items-center justify-center">
        <p className="text-white text-xl">Loading...</p>
      </div>
    );
  }

  const tabs = [
    { key: 'overview', label: 'Overview' },
    { key: 'inventory', label: 'Inventory' },
    { key: 'allocations', label: 'Allocation Workflow' },
    { key: 'movements', label: 'Dispatch/Consumption Log' },
    { key: 'requests', label: 'Approval Requests' },
  ];

  return (
    <div className="min-h-screen bg-gray-950 text-white">
      <nav className="bg-gray-900 border-b border-gray-800 px-6 py-4 flex justify-between items-center">
        <div className="flex items-center gap-3">
          <span className="text-xl font-bold">DisasterMIS</span>
          <span className="bg-amber-600 text-white text-xs px-2 py-1 rounded-full">Warehouse Manager</span>
        </div>
        <button onClick={handleLogout} className={btnGray}>Logout</button>
      </nav>

      <div className="p-6">
        <h1 className="text-2xl font-bold mb-2">Warehouse Operations Dashboard</h1>
        <p className="text-xs text-gray-400 mb-5">Inventory and dispatch workflows refresh every 10 seconds.</p>

        <div className="flex flex-wrap gap-2 mb-6 border-b border-gray-800 pb-2">
          {tabs.map((tab) => (
            <button
              key={tab.key}
              onClick={() => handleTabChange(tab.key)}
              className={`px-4 py-2 text-sm font-medium rounded-lg transition ${activeTab === tab.key ? 'bg-amber-600 text-white' : 'text-gray-400 hover:text-white hover:bg-gray-800'}`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {message && <div className="mb-4 px-4 py-3 bg-gray-800 border border-gray-700 rounded-xl text-sm">{message}</div>}

        {activeTab === 'overview' && (
          <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
            {[
              { label: 'Resource Items', value: stats?.totalItems ?? 0 },
              { label: 'Total Quantity', value: stats?.totalQuantity ?? 0 },
              { label: 'Low Stock', value: stats?.lowStockItems ?? 0 },
              { label: 'Pending Allocations', value: stats?.pendingAllocations ?? 0 },
              { label: 'My Pending Requests', value: stats?.pendingRequests ?? 0 },
            ].map((card) => (
              <div key={card.label} className="bg-gray-900 border border-gray-800 rounded-2xl p-5">
                <p className="text-3xl font-bold">{card.value}</p>
                <p className="text-gray-400 text-sm mt-1">{card.label}</p>
              </div>
            ))}
          </div>
        )}

        {activeTab === 'inventory' && (
          <div className="space-y-4">
            <div className="bg-gray-900 border border-gray-800 rounded-2xl p-4">
              <div className="flex flex-wrap gap-3 items-center justify-between">
                <div className="flex flex-wrap gap-2">
                  <select value={resourceTypeFilter} onChange={(e) => { setResourceTypeFilter(e.target.value); }} className="bg-gray-700 border border-gray-600 rounded-lg px-3 py-1.5 text-xs">
                    <option value="">All Resource Types</option>
                    {resourceTypes.map((t) => <option key={t} value={t}>{t}</option>)}
                  </select>
                  <label className="flex items-center gap-2 text-xs">
                    <input type="checkbox" checked={lowOnly} onChange={(e) => setLowOnly(e.target.checked)} />
                    Low stock only
                  </label>
                  <input type="number" min="0" value={threshold} onChange={(e) => setThreshold(Number(e.target.value || 0))} className="w-24 bg-gray-700 border border-gray-600 rounded-lg px-3 py-1.5 text-xs" />
                  <button onClick={() => fetchResources()} className={btnGray}>Apply Filter</button>
                </div>
                <button onClick={() => setShowAddResource(!showAddResource)} className={btnPrimary}>{showAddResource ? 'Cancel' : '+ Add Resource'}</button>
              </div>
              <p className="mt-2 text-xs text-yellow-400">{lowStockRows.length} item(s) at or below threshold.</p>
            </div>

            {showAddResource && (
              <div className="bg-gray-900 border border-gray-800 rounded-2xl p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
                <input placeholder="Resource Name" value={newResource.resource_name} onChange={(e) => setNewResource({ ...newResource, resource_name: e.target.value })} className={inputClass} />
                <select value={newResource.resource_type} onChange={(e) => setNewResource({ ...newResource, resource_type: e.target.value })} className={inputClass}>
                <option value="">Select Type</option>
                <option value="food">Food</option>
                <option value="water">Water</option>
                <option value="medicine">Medicine</option>
                <option value="shelter">Shelter</option>
                </select>
                <input placeholder="Quantity" type="number" value={newResource.quantity} onChange={(e) => setNewResource({ ...newResource, quantity: e.target.value })} className={inputClass} />
                <select value={newResource.warehouse_id} onChange={(e) => setNewResource({ ...newResource, warehouse_id: e.target.value })} className={inputClass}>
                <option value="">Select Warehouse</option>
                {warehouses.map((w) => (
                <option key={w.warehouse_id} value={w.warehouse_id}>{w.name} — {w.location}</option>
                ))}
                </select>
                <button onClick={handleAddResource} className={`md:col-span-2 ${btnPrimary}`}>Create Resource</button>
              </div>
            )}

            <div className="bg-gray-900 border border-gray-800 rounded-2xl p-6 overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-800">
                    {['Name', 'Type', 'Quantity', 'Warehouse', 'Threshold Alert'].map((h) => <th key={h} className="text-left py-3 px-4 text-gray-400">{h}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {resources.map((r) => (
                    <tr key={r.resource_id} className="border-b border-gray-800">
                      <td className="py-3 px-4">{r.resource_name}</td>
                      <td className="py-3 px-4 text-gray-400">{r.resource_type}</td>
                      <td className="py-3 px-4">{r.quantity}</td>
                      <td className="py-3 px-4 text-gray-400">{r.warehouse_location ?? r.warehouse_id}</td>
                      <td className="py-3 px-4">
                        {Number(r.quantity ?? 0) <= Number(threshold) ? (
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
          </div>
        )}

        {activeTab === 'allocations' && (
          <div className="space-y-4">
            <button onClick={() => setShowAllocation(!showAllocation)} className={btnPrimary}>{showAllocation ? 'Cancel' : '+ New Allocation Request'}</button>
            {showAllocation && (
              <div className="bg-gray-900 border border-gray-800 rounded-2xl p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
                <select value={newAllocation.resource_id} onChange={(e) => setNewAllocation({ ...newAllocation, resource_id: e.target.value })} className={inputClass}>
                  <option value="">Select Resource</option>
                  {resources.map((r) => <option key={r.resource_id} value={r.resource_id}>{r.resource_name} ({r.quantity})</option>)}
                </select>
                <select value={newAllocation.emergency_id} onChange={(e) => setNewAllocation({ ...newAllocation, emergency_id: e.target.value })} className={inputClass}>
                  <option value="">Select Emergency</option>
                  {emergencies.map((e) => <option key={e.report_id} value={e.report_id}>{e.report_id} - {e.location}</option>)}
                </select>
                <input placeholder="Quantity" type="number" value={newAllocation.quantity} onChange={(e) => setNewAllocation({ ...newAllocation, quantity: e.target.value })} className={inputClass} />
                <input placeholder="Note for approval" value={newAllocation.note} onChange={(e) => setNewAllocation({ ...newAllocation, note: e.target.value })} className={inputClass} />
                <button onClick={handleCreateAllocation} className={`md:col-span-2 ${btnPrimary}`}>Submit Allocation for Approval</button>
              </div>
            )}

            <div className="bg-gray-900 border border-gray-800 rounded-2xl p-6 overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-800">
                    {['Resource', 'Emergency', 'Quantity', 'Status', 'Requested At'].map((h) => <th key={h} className="text-left py-3 px-4 text-gray-400">{h}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {allocations.map((a) => (
                    <tr key={a.allocation_id} className="border-b border-gray-800">
                      <td className="py-3 px-4">{a.resource_name || a.resource_id}</td>
                      <td className="py-3 px-4">{a.location || a.emergency_id}</td>
                      <td className="py-3 px-4">{a.quantity}</td>
                      <td className="py-3 px-4">{a.status}</td>
                      <td className="py-3 px-4 text-gray-400">{a.requested_at ? new Date(a.requested_at).toLocaleString() : '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === 'movements' && (
          <div className="space-y-4">
            <button onClick={() => setShowMovement(!showMovement)} className={btnPrimary}>{showMovement ? 'Cancel' : '+ Record Movement'}</button>
            {showMovement && (
              <div className="bg-gray-900 border border-gray-800 rounded-2xl p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
                <select value={newMovement.resource_id} onChange={(e) => setNewMovement({ ...newMovement, resource_id: e.target.value })} className={inputClass}>
                  <option value="">Select Resource</option>
                  {resources.map((r) => <option key={r.resource_id} value={r.resource_id}>{r.resource_name} ({r.quantity})</option>)}
                </select>
                <select value={newMovement.movement_type} onChange={(e) => setNewMovement({ ...newMovement, movement_type: e.target.value })} className={inputClass}>
                  <option value="restock">Restock</option>
                  <option value="dispatch">Dispatch</option>
                  <option value="consume">Consume</option>
                </select>
                <input placeholder="Quantity" type="number" value={newMovement.quantity} onChange={(e) => setNewMovement({ ...newMovement, quantity: e.target.value })} className={inputClass} />
                <input placeholder="Note" value={newMovement.note} onChange={(e) => setNewMovement({ ...newMovement, note: e.target.value })} className={inputClass} />
                <button onClick={handleCreateMovement} className={`md:col-span-2 ${btnPrimary}`}>Apply Movement</button>
              </div>
            )}

            <div className="bg-gray-900 border border-gray-800 rounded-2xl p-6 overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-800">
                    {['Resource', 'Type', 'Quantity', 'Note', 'Timestamp'].map((h) => <th key={h} className="text-left py-3 px-4 text-gray-400">{h}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {movements.map((m) => (
                    <tr key={m.movement_id} className="border-b border-gray-800">
                      <td className="py-3 px-4">{m.resource_name || m.resource_id}</td>
                      <td className="py-3 px-4">{m.movement_type}</td>
                      <td className="py-3 px-4">{m.quantity}</td>
                      <td className="py-3 px-4 text-gray-400">{m.note || '-'}</td>
                      <td className="py-3 px-4 text-gray-400">{m.created_at ? new Date(m.created_at).toLocaleString() : '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === 'requests' && (
          <div className="space-y-4">
            <button onClick={() => setShowRequest(!showRequest)} className={btnPrimary}>{showRequest ? 'Cancel' : '+ New Approval Request'}</button>
            {showRequest && (
              <div className="bg-gray-900 border border-gray-800 rounded-2xl p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
                <select value={newRequest.request_type} onChange={(e) => setNewRequest({ ...newRequest, request_type: e.target.value })} className={inputClass}>
                  <option value="resource_distribution">Resource Distribution</option>
                  <option value="rescue_deployment">Rescue Deployment</option>
                  <option value="financial_approval">Financial Approval</option>
                </select>
                <input placeholder="Request description" value={newRequest.description} onChange={(e) => setNewRequest({ ...newRequest, description: e.target.value })} className={inputClass} />
                <button onClick={handleCreateRequest} className={`md:col-span-2 ${btnPrimary}`}>Submit</button>
              </div>
            )}

            <div className="bg-gray-900 border border-gray-800 rounded-2xl p-6 overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-800">
                    {['Type', 'Description', 'Status', 'Requested At', 'Reviewed At'].map((h) => <th key={h} className="text-left py-3 px-4 text-gray-400">{h}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {requests.map((r) => (
                    <tr key={r.request_id} className="border-b border-gray-800">
                      <td className="py-3 px-4">{r.request_type}</td>
                      <td className="py-3 px-4 text-gray-400">{r.description}</td>
                      <td className="py-3 px-4">{r.status}</td>
                      <td className="py-3 px-4 text-gray-400">{r.requested_at ? new Date(r.requested_at).toLocaleString() : '-'}</td>
                      <td className="py-3 px-4 text-gray-400">{r.reviewed_at ? new Date(r.reviewed_at).toLocaleString() : '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

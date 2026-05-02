'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';

const AUTO_REFRESH_MS = 10000;
const SEVERITY = ['low', 'medium', 'high', 'critical'];
const DISASTER_TYPES = ['flood', 'earthquake', 'fire', 'other'];
const FIELD_STATUSES = ['assigned', 'in_progress', 'resolved'];
const SEVERITY_RANK = { critical: 4, high: 3, medium: 2, low: 1 };

export default function FieldOfficerDashboard() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState('overview');
  const [stats, setStats] = useState(null);
  const [emergencies, setEmergencies] = useState([]);
  const [hospitals, setHospitals] = useState([]);
  const [logs, setLogs] = useState([]);
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');

  const [filterSeverity, setFilterSeverity] = useState('');
  const [filterType, setFilterType] = useState('');
  const [filterStatus, setFilterStatus] = useState('');

  const [newLog, setNewLog] = useState({ report_id: '', note: '' });
  const [newRequest, setNewRequest] = useState({ request_type: 'resource_distribution', emergency_id: '', description: '' });

  const inputClass = 'bg-gray-700 border border-gray-600 rounded-lg px-4 py-2 text-white placeholder-gray-400 focus:outline-none focus:border-emerald-500 w-full';
  const btnPrimary = 'bg-emerald-600 hover:bg-emerald-700 px-4 py-2 rounded-lg text-sm transition font-medium';
  const btnGray = 'bg-gray-800 hover:bg-gray-700 px-4 py-2 rounded-lg text-sm transition';

  const notify = (msg) => {
    setMessage(msg);
    setTimeout(() => setMessage(''), 3000);
  };

  const prioritizedEmergencies = useMemo(
    () =>
      [...emergencies].sort((a, b) => {
        const sev = (SEVERITY_RANK[b.severity] || 0) - (SEVERITY_RANK[a.severity] || 0);
        if (sev !== 0) return sev;
        return new Date(a.reported_at || 0).getTime() - new Date(b.reported_at || 0).getTime();
      }),
    [emergencies]
  );

  const hospitalLoad = useMemo(
    () =>
      hospitals.map((h) => {
        const capacity = Number(h.capacity ?? 0);
        const admitted = Number(h.admitted_patients ?? h.admitted ?? h.occupied_beds ?? 0);
        const available = Number(h.available_beds ?? (capacity > 0 ? Math.max(capacity - admitted, 0) : 0));
        const critical = Number(h.critical_cases ?? h.critical ?? 0);
        const loadPct = capacity > 0 ? Math.min(100, Math.round(((capacity - available) / capacity) * 100)) : 0;
        return { ...h, available, critical, loadPct };
      }).sort((a, b) => b.loadPct - a.loadPct),
    [hospitals]
  );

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
    const data = await apiRequest('/api/field/dashboard');
    setStats(data.stats || {});
  }

  async function fetchEmergencies(severity = '', disaster_type = '', status = '') {
    const params = new URLSearchParams();
    if (severity) params.append('severity', severity);
    if (disaster_type) params.append('disaster_type', disaster_type);
    if (status) params.append('status', status);
    const data = await apiRequest(`/api/field/emergencies?${params.toString()}`);
    setEmergencies(data.emergencies || []);
  }

  async function fetchHospitals() {
    const data = await apiRequest('/api/field/hospitals');
    setHospitals(data.hospitals || []);
  }

  async function fetchLogs() {
    const data = await apiRequest('/api/field/logs');
    setLogs(data.logs || []);
  }

  async function fetchRequests() {
    const data = await apiRequest('/api/field/requests');
    setRequests(data.requests || []);
  }

  async function refreshActive() {
    if (activeTab === 'overview') await fetchOverview();
    if (activeTab === 'incidents') await fetchEmergencies(filterSeverity, filterType, filterStatus);
    if (activeTab === 'hospitals') await fetchHospitals();
    if (activeTab === 'logs') await fetchLogs();
    if (activeTab === 'requests') await Promise.all([fetchRequests(), fetchEmergencies()]);
  }

  async function handleTabChange(tab) {
    setActiveTab(tab);
    try {
      if (tab === 'overview') await fetchOverview();
      if (tab === 'incidents') await fetchEmergencies(filterSeverity, filterType, filterStatus);
      if (tab === 'hospitals') await fetchHospitals();
      if (tab === 'logs') await fetchLogs();
      if (tab === 'requests') await Promise.all([fetchRequests(), fetchEmergencies()]);
    } catch {
      // request handlers already show messages
    }
  }

  async function handleEmergencyStatus(report_id, status) {
    try {
      await apiRequest('/api/field/emergencies/status', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ report_id, status }),
      });
      notify('✅ Incident status updated.');
      await fetchEmergencies(filterSeverity, filterType, filterStatus);
      await fetchOverview();
    } catch (err) {
      if (err.message !== 'Unauthorized') notify(`❌ ${err.message}`);
    }
  }

  async function handleAddLog() {
    if (!newLog.report_id || !newLog.note.trim()) return notify('❌ Select incident and add note.');
    try {
      await apiRequest('/api/field/logs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newLog),
      });
      notify('✅ Field activity logged.');
      setNewLog({ report_id: '', note: '' });
      await fetchLogs();
    } catch (err) {
      if (err.message !== 'Unauthorized') notify(`❌ ${err.message}`);
    }
  }

  async function handleSubmitRequest() {
    if (!newRequest.request_type || !newRequest.emergency_id || !newRequest.description.trim()) {
      return notify('❌ Fill all request fields.');
    }
    try {
      await apiRequest('/api/field/requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
        request_type: newRequest.request_type,
        description: newRequest.description.trim(),
        reference_id: newRequest.emergency_id,
        }),
      });
      notify('✅ Approval request submitted.');
      setNewRequest({ request_type: 'resource_dispatch', emergency_id: '', description: '' });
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
        await Promise.all([fetchOverview(), fetchEmergencies(), fetchHospitals(), fetchLogs(), fetchRequests()]);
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
  }, [activeTab, filterSeverity, filterType, filterStatus]);

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-950 flex items-center justify-center">
        <p className="text-white text-xl">Loading...</p>
      </div>
    );
  }

  const tabs = [
    { key: 'overview', label: 'Overview' },
    { key: 'incidents', label: 'Incident Updates' },
    { key: 'hospitals', label: 'Hospital Coordination' },
    { key: 'logs', label: 'Field Activity Logs' },
    { key: 'requests', label: 'Approval Requests' },
  ];

  return (
    <div className="min-h-screen bg-gray-950 text-white">
      <nav className="bg-gray-900 border-b border-gray-800 px-6 py-4 flex justify-between items-center">
        <div className="flex items-center gap-3">
          <span className="text-xl font-bold">DisasterMIS</span>
          <span className="bg-emerald-600 text-white text-xs px-2 py-1 rounded-full">Field Officer</span>
        </div>
        <button onClick={handleLogout} className={btnGray}>Logout</button>
      </nav>

      <div className="p-6">
        <h1 className="text-2xl font-bold mb-2">Field Operations Dashboard</h1>
        <p className="text-xs text-gray-400 mb-5">Near real-time sync every 10 seconds for field coordination.</p>

        <div className="flex flex-wrap gap-2 mb-6 border-b border-gray-800 pb-2">
          {tabs.map((tab) => (
            <button
              key={tab.key}
              onClick={() => handleTabChange(tab.key)}
              className={`px-4 py-2 text-sm font-medium rounded-lg transition ${activeTab === tab.key ? 'bg-emerald-600 text-white' : 'text-gray-400 hover:text-white hover:bg-gray-800'}`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {message && <div className="mb-4 px-4 py-3 bg-gray-800 border border-gray-700 rounded-xl text-sm">{message}</div>}

        {activeTab === 'overview' && (
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            {[
              { label: 'Assigned/In Progress', value: stats?.assignedEmergencies ?? 0 },
              { label: 'Critical Open', value: stats?.criticalOpen ?? 0 },
              { label: 'Resolved Today', value: stats?.resolvedToday ?? 0 },
              { label: 'My Pending Approvals', value: stats?.pendingApprovals ?? 0 },
            ].map((card) => (
              <div key={card.label} className="bg-gray-900 border border-gray-800 rounded-2xl p-5">
                <p className="text-3xl font-bold">{card.value}</p>
                <p className="text-gray-400 text-sm mt-1">{card.label}</p>
              </div>
            ))}
          </div>
        )}

        {activeTab === 'incidents' && (
          <div className="bg-gray-900 border border-gray-800 rounded-2xl p-6">
            <div className="flex flex-wrap gap-2 mb-4">
              <select value={filterSeverity} onChange={(e) => { setFilterSeverity(e.target.value); fetchEmergencies(e.target.value, filterType, filterStatus); }} className="bg-gray-700 border border-gray-600 rounded-lg px-3 py-1.5 text-xs">
                <option value="">All Severities</option>
                {SEVERITY.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
              <select value={filterType} onChange={(e) => { setFilterType(e.target.value); fetchEmergencies(filterSeverity, e.target.value, filterStatus); }} className="bg-gray-700 border border-gray-600 rounded-lg px-3 py-1.5 text-xs">
                <option value="">All Types</option>
                {DISASTER_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
              <select value={filterStatus} onChange={(e) => { setFilterStatus(e.target.value); fetchEmergencies(filterSeverity, filterType, e.target.value); }} className="bg-gray-700 border border-gray-600 rounded-lg px-3 py-1.5 text-xs">
                <option value="">All Statuses</option>
                {FIELD_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-800">
                    {['Priority', 'Location', 'Type', 'Severity', 'Status', 'Reported At', 'Update'].map((h) => (
                      <th key={h} className="text-left py-3 px-4 text-gray-400">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {prioritizedEmergencies.map((e) => (
                    <tr key={e.report_id} className="border-b border-gray-800">
                      <td className="py-3 px-4 font-semibold">{SEVERITY_RANK[e.severity] || 0}</td>
                      <td className="py-3 px-4">{e.location}</td>
                      <td className="py-3 px-4 text-gray-400">{e.disaster_type}</td>
                      <td className="py-3 px-4">{e.severity}</td>
                      <td className="py-3 px-4">{e.status}</td>
                      <td className="py-3 px-4 text-gray-400">{new Date(e.reported_at).toLocaleString()}</td>
                      <td className="py-3 px-4">
                        <select value={e.status} onChange={(ev) => handleEmergencyStatus(e.report_id, ev.target.value)} className="bg-gray-700 border border-gray-600 rounded-lg px-2 py-1 text-xs">
                          {FIELD_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === 'hospitals' && (
          <div className="bg-gray-900 border border-gray-800 rounded-2xl p-6 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-800">
                  {['Hospital', 'Location', 'Capacity', 'Available Beds', 'Critical Cases', 'Load', 'Escalation'].map((h) => (
                    <th key={h} className="text-left py-3 px-4 text-gray-400">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {hospitalLoad.map((h) => (
                  <tr key={h.hospital_id} className="border-b border-gray-800">
                    <td className="py-3 px-4">{h.name}</td>
                    <td className="py-3 px-4 text-gray-400">{h.location}</td>
                    <td className="py-3 px-4">{h.capacity}</td>
                    <td className="py-3 px-4">{h.available}</td>
                    <td className="py-3 px-4">{h.critical}</td>
                    <td className="py-3 px-4">{h.loadPct}%</td>
                    <td className="py-3 px-4">
                      {h.loadPct >= 85 ? (
                        <span className="text-xs px-2 py-1 rounded-full bg-red-900 text-red-400">Escalate</span>
                      ) : h.loadPct >= 60 ? (
                        <span className="text-xs px-2 py-1 rounded-full bg-yellow-900 text-yellow-400">Monitor</span>
                      ) : (
                        <span className="text-xs px-2 py-1 rounded-full bg-green-900 text-green-400">Stable</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {activeTab === 'logs' && (
          <div className="space-y-4">
            <div className="bg-gray-900 border border-gray-800 rounded-2xl p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
              <select value={newLog.report_id} onChange={(e) => setNewLog({ ...newLog, report_id: e.target.value })} className={inputClass}>
                <option value="">Select Incident</option>
                {emergencies.map((e) => (
                  <option key={e.report_id} value={e.report_id}>{e.report_id} - {e.location}</option>
                ))}
              </select>
              <input placeholder="Field activity note" value={newLog.note} onChange={(e) => setNewLog({ ...newLog, note: e.target.value })} className={inputClass} />
              <button onClick={handleAddLog} className={`md:col-span-2 ${btnPrimary}`}>Add Activity Log</button>
            </div>

            <div className="bg-gray-900 border border-gray-800 rounded-2xl p-6 overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-800">
                    {['Incident', 'Location', 'Type', 'Note', 'Timestamp'].map((h) => (
                      <th key={h} className="text-left py-3 px-4 text-gray-400">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {logs.map((l) => (
                    <tr key={l.log_id} className="border-b border-gray-800">
                      <td className="py-3 px-4">{l.report_id}</td>
                      <td className="py-3 px-4">{l.location || '-'}</td>
                      <td className="py-3 px-4 text-gray-400">{l.disaster_type || '-'}</td>
                      <td className="py-3 px-4 text-gray-400">{l.note}</td>
                      <td className="py-3 px-4 text-gray-400">{new Date(l.created_at).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === 'requests' && (
          <div className="space-y-4">
            <div className="bg-gray-900 border border-gray-800 rounded-2xl p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
              <select value={newRequest.request_type} onChange={(e) => setNewRequest({ ...newRequest, request_type: e.target.value })} className={inputClass}>
              <option value="resource_distribution">Resource Distribution</option>
              <option value="rescue_deployment">Rescue Deployment</option>
              <option value="financial_approval">Financial Approval</option>
              </select>
              <select value={newRequest.emergency_id} onChange={(e) => setNewRequest({ ...newRequest, emergency_id: e.target.value })} className={inputClass}>
                <option value="">Select Emergency</option>
                {emergencies.map((e) => (
                  <option key={e.report_id} value={e.report_id}>{e.report_id} - {e.location}</option>
                ))}
              </select>
              <input placeholder="Request details" value={newRequest.description} onChange={(e) => setNewRequest({ ...newRequest, description: e.target.value })} className={`md:col-span-2 ${inputClass}`} />
              <button onClick={handleSubmitRequest} className={`md:col-span-2 ${btnPrimary}`}>Submit Approval Request</button>
            </div>

            <div className="bg-gray-900 border border-gray-800 rounded-2xl p-6 overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-800">
                    {['Type', 'Description', 'Status', 'Requested At', 'Reviewed At'].map((h) => (
                      <th key={h} className="text-left py-3 px-4 text-gray-400">{h}</th>
                    ))}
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

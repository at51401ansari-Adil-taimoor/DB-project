'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';

const SEVERITY = ['low', 'medium', 'high', 'critical'];
const DISASTER_TYPES = ['flood', 'earthquake', 'fire', 'other'];
const EMERGENCY_STATUSES = ['pending', 'assigned', 'in_progress', 'resolved'];
const AUTO_REFRESH_MS = 10000;
const SEVERITY_RANK = { critical: 4, high: 3, medium: 2, low: 1 };

export default function OperatorDashboard() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState('overview');
  const [stats, setStats] = useState(null);
  const [emergencies, setEmergencies] = useState([]);
  const [teams, setTeams] = useState([]);
  const [hospitals, setHospitals] = useState([]);
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');

  const [filterSeverity, setFilterSeverity] = useState('');
  const [filterType, setFilterType] = useState('');
  const [filterStatus, setFilterStatus] = useState('');

  const [showReport, setShowReport] = useState(false);
  const [showDeployRequest, setShowDeployRequest] = useState(false);
  const [showResourceRequest, setShowResourceRequest] = useState(false);

  const [newEmergency, setNewEmergency] = useState({ location: '', disaster_type: 'flood', severity: 'medium' });
  const [newDeploy, setNewDeploy] = useState({ emergency_id: '', team_id: '', notes: '' });
  const [newResourceReq, setNewResourceReq] = useState({ emergency_id: '', description: '' });

  const inputClass = 'bg-gray-700 border border-gray-600 rounded-lg px-4 py-2 text-white placeholder-gray-400 focus:outline-none focus:border-red-500 w-full';
  const btnRed = 'bg-red-600 hover:bg-red-700 px-4 py-2 rounded-lg text-sm transition font-medium';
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
    const data = await apiRequest('/api/operator/dashboard');
    setStats(data.stats || {});
  }

  async function fetchEmergencies(severity = '', disaster_type = '', status = '') {
    const params = new URLSearchParams();
    if (severity) params.append('severity', severity);
    if (disaster_type) params.append('disaster_type', disaster_type);
    if (status) params.append('status', status);
    const data = await apiRequest(`/api/operator/emergencies?${params.toString()}`);
    setEmergencies(data.emergencies || []);
  }

  async function fetchTeams() {
    const data = await apiRequest('/api/operator/teams');
    setTeams(data.teams || []);
  }

  async function fetchHospitals() {
    const data = await apiRequest('/api/operator/hospitals');
    setHospitals(data.hospitals || []);
  }

  async function fetchRequests() {
    const data = await apiRequest('/api/operator/requests');
    setRequests(data.requests || []);
  }

  async function refreshActive() {
    if (activeTab === 'overview') await fetchOverview();
    if (activeTab === 'incidents') await fetchEmergencies(filterSeverity, filterType, filterStatus);
    if (activeTab === 'dispatch') await Promise.all([fetchEmergencies(), fetchTeams()]);
    if (activeTab === 'hospitals') await fetchHospitals();
    if (activeTab === 'requests') await fetchRequests();
  }

  async function handleTabChange(tab) {
    setActiveTab(tab);
    try {
      if (tab === 'overview') await fetchOverview();
      if (tab === 'incidents') await fetchEmergencies(filterSeverity, filterType, filterStatus);
      if (tab === 'dispatch') await Promise.all([fetchEmergencies(), fetchTeams()]);
      if (tab === 'hospitals') await fetchHospitals();
      if (tab === 'requests') await fetchRequests();
    } catch {
      // no-op: user already gets toasts from request functions
    }
  }

  async function handleReportEmergency() {
    if (!newEmergency.location.trim()) return notify('❌ Location is required.');
    try {
      await apiRequest('/api/operator/emergencies', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newEmergency),
      });
      notify('✅ Emergency reported.');
      setShowReport(false);
      setNewEmergency({ location: '', disaster_type: 'flood', severity: 'medium' });
      await fetchEmergencies(filterSeverity, filterType, filterStatus);
      await fetchOverview();
    } catch (err) {
      if (err.message !== 'Unauthorized') notify(`❌ ${err.message}`);
    }
  }

  async function handleEmergencyStatus(report_id, status) {
    try {
      await apiRequest('/api/operator/emergencies/status', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ report_id, status }),
      });
      notify('✅ Emergency status updated.');
      await fetchEmergencies(filterSeverity, filterType, filterStatus);
      await fetchOverview();
    } catch (err) {
      if (err.message !== 'Unauthorized') notify(`❌ ${err.message}`);
    }
  }

  async function handleDeploymentRequest() {
    if (!newDeploy.emergency_id || !newDeploy.team_id) return notify('❌ Select emergency and team.');
    const description = `Deploy team ${newDeploy.team_id} for emergency ${newDeploy.emergency_id}. ${newDeploy.notes || ''}`.trim();
    try {
      await apiRequest('/api/operator/requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          request_type: 'rescue_deployment',
          description,
          reference_id: newDeploy.team_id,
        }),
      });
      notify('✅ Deployment request submitted for approval.');
      setShowDeployRequest(false);
      setNewDeploy({ emergency_id: '', team_id: '', notes: '' });
      await fetchRequests();
      await fetchOverview();
    } catch (err) {
      if (err.message !== 'Unauthorized') notify(`❌ ${err.message}`);
    }
  }

  async function handleResourceRequest() {
    if (!newResourceReq.emergency_id || !newResourceReq.description.trim()) return notify('❌ Fill all resource request fields.');
    try {
      await apiRequest('/api/operator/requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          request_type: 'resource_distribution',
          description: `Emergency ${newResourceReq.emergency_id}: ${newResourceReq.description}`.trim(),
          reference_id: null,
        }),
      });
      notify('✅ Resource request submitted for approval.');
      setShowResourceRequest(false);
      setNewResourceReq({ emergency_id: '', description: '' });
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
        await Promise.all([fetchOverview(), fetchEmergencies(), fetchTeams(), fetchHospitals(), fetchRequests()]);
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
    { key: 'incidents', label: 'Live Incidents' },
    { key: 'dispatch', label: 'Dispatch & Requests' },
    { key: 'hospitals', label: 'Hospitals' },
    { key: 'requests', label: 'My Approval Requests' },
  ];

  return (
    <div className="min-h-screen bg-gray-950 text-white">
      <nav className="bg-gray-900 border-b border-gray-800 px-6 py-4 flex justify-between items-center">
        <div className="flex items-center gap-3">
          <span className="text-xl font-bold">DisasterMIS</span>
          <span className="bg-blue-600 text-white text-xs px-2 py-1 rounded-full">Emergency Operator</span>
        </div>
        <button onClick={handleLogout} className={btnGray}>Logout</button>
      </nav>

      <div className="p-6">
        <h1 className="text-2xl font-bold mb-2">Emergency Operations Dashboard</h1>
        <p className="text-xs text-gray-400 mb-5">Auto refresh every 10 seconds for near real-time coordination.</p>

        <div className="flex flex-wrap gap-2 mb-6 border-b border-gray-800 pb-2">
          {tabs.map((tab) => (
            <button
              key={tab.key}
              onClick={() => handleTabChange(tab.key)}
              className={`px-4 py-2 text-sm font-medium rounded-lg transition ${activeTab === tab.key ? 'bg-blue-600 text-white' : 'text-gray-400 hover:text-white hover:bg-gray-800'}`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {message && <div className="mb-4 px-4 py-3 bg-gray-800 border border-gray-700 rounded-xl text-sm">{message}</div>}

        {activeTab === 'overview' && (
          <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
            {[
              { label: 'Total Incidents', value: stats?.totalIncidents ?? 0 },
              { label: 'Open Incidents', value: stats?.openIncidents ?? 0 },
              { label: 'Critical Open', value: stats?.criticalIncidents ?? 0 },
              { label: 'Available Teams', value: stats?.availableTeams ?? 0 },
              { label: 'My Pending Requests', value: stats?.pendingRequests ?? 0 },
            ].map((card) => (
              <div key={card.label} className="bg-gray-900 border border-gray-800 rounded-2xl p-5">
                <p className="text-3xl font-bold">{card.value}</p>
                <p className="text-gray-400 text-sm mt-1">{card.label}</p>
              </div>
            ))}
          </div>
        )}

        {activeTab === 'incidents' && (
          <div className="space-y-4">
            <button onClick={() => setShowReport(!showReport)} className={btnRed}>
              {showReport ? 'Cancel' : '+ Report Emergency'}
            </button>

            {showReport && (
              <div className="bg-gray-900 border border-gray-800 rounded-2xl p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
                <input placeholder="Location" value={newEmergency.location} onChange={(e) => setNewEmergency({ ...newEmergency, location: e.target.value })} className={inputClass} />
                <select value={newEmergency.disaster_type} onChange={(e) => setNewEmergency({ ...newEmergency, disaster_type: e.target.value })} className={inputClass}>
                  {DISASTER_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
                <select value={newEmergency.severity} onChange={(e) => setNewEmergency({ ...newEmergency, severity: e.target.value })} className={inputClass}>
                  {SEVERITY.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
                <button onClick={handleReportEmergency} className={`md:col-span-2 ${btnRed}`}>Submit</button>
              </div>
            )}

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
                  {EMERGENCY_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-gray-800">
                      {['Priority', 'Location', 'Type', 'Severity', 'Status', 'Reported At', 'Update Status'].map((h) => (
                        <th key={h} className="text-left py-3 px-4 text-gray-400">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {prioritizedEmergencies.map((e) => (
                      <tr key={e.report_id} className="border-b border-gray-800 hover:bg-gray-800 transition">
                        <td className="py-3 px-4 font-semibold">{SEVERITY_RANK[e.severity] || 0}</td>
                        <td className="py-3 px-4">{e.location}</td>
                        <td className="py-3 px-4 text-gray-400">{e.disaster_type}</td>
                        <td className="py-3 px-4">{e.severity}</td>
                        <td className="py-3 px-4">{e.status}</td>
                        <td className="py-3 px-4 text-gray-400">{new Date(e.reported_at).toLocaleString()}</td>
                        <td className="py-3 px-4">
                          <select value={e.status} onChange={(ev) => handleEmergencyStatus(e.report_id, ev.target.value)} className="bg-gray-700 border border-gray-600 rounded-lg px-2 py-1 text-xs">
                            {EMERGENCY_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'dispatch' && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-3">
              <button onClick={() => setShowDeployRequest(!showDeployRequest)} className={btnRed}>{showDeployRequest ? 'Cancel' : 'Request Team Deployment'}</button>
              <button onClick={() => setShowResourceRequest(!showResourceRequest)} className={btnGray}>{showResourceRequest ? 'Cancel' : 'Request Resource Dispatch'}</button>
            </div>

            {showDeployRequest && (
              <div className="bg-gray-900 border border-gray-800 rounded-2xl p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
                <select value={newDeploy.emergency_id} onChange={(e) => setNewDeploy({ ...newDeploy, emergency_id: e.target.value })} className={inputClass}>
                  <option value="">Select Emergency</option>
                  {emergencies.filter((e) => e.status !== 'resolved').map((e) => (
                    <option key={e.report_id} value={e.report_id}>{e.report_id} - {e.location}</option>
                  ))}
                </select>
                <select value={newDeploy.team_id} onChange={(e) => setNewDeploy({ ...newDeploy, team_id: e.target.value })} className={inputClass}>
                  <option value="">Select Team</option>
                  {teams.filter((t) => t.status === 'available').map((t) => (
                    <option key={t.team_id} value={t.team_id}>{t.team_name} ({t.team_type})</option>
                  ))}
                </select>
                <input placeholder="Operational notes" value={newDeploy.notes} onChange={(e) => setNewDeploy({ ...newDeploy, notes: e.target.value })} className={`md:col-span-2 ${inputClass}`} />
                <button onClick={handleDeploymentRequest} className={`md:col-span-2 ${btnRed}`}>Submit for Approval</button>
              </div>
            )}

            {showResourceRequest && (
              <div className="bg-gray-900 border border-gray-800 rounded-2xl p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
                <select value={newResourceReq.emergency_id} onChange={(e) => setNewResourceReq({ ...newResourceReq, emergency_id: e.target.value })} className={inputClass}>
                  <option value="">Select Emergency</option>
                  {emergencies.filter((e) => e.status !== 'resolved').map((e) => (
                    <option key={e.report_id} value={e.report_id}>{e.report_id} - {e.location}</option>
                  ))}
                </select>
                <input placeholder="Resource details (food/water/medicine etc.)" value={newResourceReq.description} onChange={(e) => setNewResourceReq({ ...newResourceReq, description: e.target.value })} className={inputClass} />
                <button onClick={handleResourceRequest} className={`md:col-span-2 ${btnGray}`}>Submit for Approval</button>
              </div>
            )}

            <div className="bg-gray-900 border border-gray-800 rounded-2xl p-6">
              <h2 className="text-lg font-semibold mb-3">Available Rescue Teams</h2>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-gray-800">
                      {['Team', 'Type', 'Location', 'Status'].map((h) => <th key={h} className="text-left py-3 px-4 text-gray-400">{h}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {teams.map((t) => (
                      <tr key={t.team_id} className="border-b border-gray-800">
                        <td className="py-3 px-4">{t.team_name}</td>
                        <td className="py-3 px-4 text-gray-400">{t.team_type}</td>
                        <td className="py-3 px-4 text-gray-400">{t.current_location}</td>
                        <td className="py-3 px-4">{t.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'hospitals' && (
          <div className="bg-gray-900 border border-gray-800 rounded-2xl p-6 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-800">
                  {['Hospital', 'Location', 'Capacity', 'Available Beds', 'Critical Cases', 'Load', 'Contact'].map((h) => (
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
                    <td className="py-3 px-4 text-gray-400">{h.contact_number}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {activeTab === 'requests' && (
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
        )}
      </div>
    </div>
  );
}

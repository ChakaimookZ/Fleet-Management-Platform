import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { PieChart, Pie, Cell, Tooltip, Legend, ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid } from 'recharts';
import axios from 'axios';

const API = 'http://localhost:5000/api';

// Auto-refresh token
const apiClient = axios.create({ baseURL: API });
apiClient.interceptors.request.use(cfg => {
  const token = localStorage.getItem('token');
  if (token) cfg.headers.Authorization = `Bearer ${token}`;
  return cfg;
});
apiClient.interceptors.response.use(r => r, async err => {
  if (err.response?.status === 401 && err.response?.data?.error?.code === 'TOKEN_EXPIRED') {
    try {
      const refresh = localStorage.getItem('refreshToken');
      const res = await axios.post(`${API}/auth/refresh`, { refreshToken: refresh });
      localStorage.setItem('token', res.data.data.accessToken);
      err.config.headers.Authorization = `Bearer ${res.data.data.accessToken}`;
      return apiClient(err.config);
    } catch {
      localStorage.clear();
      window.location.href = '/login';
    }
  }
  return Promise.reject(err);
});

const STATUS_COLORS = { ACTIVE: '#10b981', IDLE: '#6366f1', MAINTENANCE: '#f59e0b', RETIRED: '#64748b' };
const STATUS_TH = { ACTIVE: 'วิ่งงาน', IDLE: 'จอดรอ', MAINTENANCE: 'ซ่อมบำรุง', RETIRED: 'ปลดระวาง' };

export default function Dashboard() {
  const [vehicles, setVehicles] = useState([]);
  const [trips, setTrips] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [filterType, setFilterType] = useState('');
  const navigate = useNavigate();
  const user = JSON.parse(localStorage.getItem('user') || '{}');

  const fetchData = useCallback(async () => {
    try {
      const [vRes, tRes] = await Promise.all([
        apiClient.get('/vehicles'),
        apiClient.get('/trips'),
      ]);
      setVehicles(vRes.data.data || []);
      setTrips(tRes.data.data || []);
    } catch (e) {
      if (e.response?.status === 401) navigate('/login');
    } finally { setLoading(false); }
  }, [navigate]);

  useEffect(() => { fetchData(); }, [fetchData]);

  // Sync filters to URL
  useEffect(() => {
    const params = new URLSearchParams();
    if (search) params.set('q', search);
    if (filterStatus) params.set('status', filterStatus);
    if (filterType) params.set('type', filterType);
    window.history.replaceState(null, '', `?${params.toString()}`);
  }, [search, filterStatus, filterType]);

  // Restore filters from URL
  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    if (p.get('q')) setSearch(p.get('q'));
    if (p.get('status')) setFilterStatus(p.get('status'));
    if (p.get('type')) setFilterType(p.get('type'));
  }, []);

  const filtered = vehicles.filter(v => {
    const q = search.toLowerCase();
    const matchQ = !q || v.license_plate?.toLowerCase().includes(q) || v.brand?.toLowerCase().includes(q) || v.model?.toLowerCase().includes(q);
    const matchStatus = !filterStatus || v.status === filterStatus;
    const matchType = !filterType || v.type === filterType;
    return matchQ && matchStatus && matchType;
  });

  const pieData = ['ACTIVE', 'IDLE', 'MAINTENANCE', 'RETIRED'].map(s => ({
    name: STATUS_TH[s], value: vehicles.filter(v => v.status === s).length, color: STATUS_COLORS[s]
  })).filter(d => d.value > 0);

  const activeToday = trips.filter(t => t.status === 'IN_PROGRESS').length;
  const overdueCount = vehicles.filter(v => v.mileage_km >= v.next_service_km).length;

  if (loading) return (
    <div style={{ minHeight: '100vh', background: '#0a0f1e', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div style={{ color: '#3b82f6', fontFamily: 'monospace', letterSpacing: '0.2em', fontSize: 13 }}>
        LOADING FLEET DATA...
      </div>
    </div>
  );

  return (
    <div style={{ minHeight: '100vh', background: '#0a0f1e', fontFamily: "'DM Sans', sans-serif", color: '#f8fafc' }}>
      {/* Navbar */}
      <nav style={{
        background: 'rgba(15,23,42,0.95)', borderBottom: '1px solid rgba(255,255,255,0.07)',
        padding: '0 32px', height: 60, display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        position: 'sticky', top: 0, zIndex: 100, backdropFilter: 'blur(12px)',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ fontSize: 22 }}>🚛</span>
          <span style={{ fontWeight: 800, fontSize: 16, letterSpacing: '-0.02em' }}>FleetManager</span>
          <span style={{ background: 'rgba(59,130,246,0.15)', color: '#3b82f6', fontSize: 10, padding: '2px 8px', borderRadius: 4, fontFamily: 'monospace', fontWeight: 700 }}>
            {user.role}
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <span style={{ color: '#64748b', fontSize: 13 }}>สวัสดี, {user.username}</span>
          <button onClick={() => { localStorage.clear(); navigate('/login'); }}
            style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)', color: '#f87171', padding: '6px 16px', borderRadius: 6, cursor: 'pointer', fontSize: 13 }}>
            ออกจากระบบ
          </button>
        </div>
      </nav>

      <div style={{ padding: '32px', maxWidth: 1400, margin: '0 auto' }}>
        {/* Summary Cards */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 16, marginBottom: 32 }}>
          {[
            { label: 'ยานพาหนะทั้งหมด', value: vehicles.length, icon: '🚛', color: '#3b82f6' },
            { label: 'กำลังวิ่งงาน', value: activeToday, icon: '🟢', color: '#10b981' },
            { label: 'รอซ่อมบำรุง', value: vehicles.filter(v => v.status === 'MAINTENANCE').length, icon: '🔧', color: '#f59e0b' },
            { label: 'เกินกำหนดซ่อม', value: overdueCount, icon: '⚠️', color: '#ef4444' },
          ].map((card, i) => (
            <div key={i} style={{
              background: 'rgba(255,255,255,0.03)', border: `1px solid rgba(255,255,255,0.07)`,
              borderRadius: 12, padding: '20px 24px',
              borderLeft: `3px solid ${card.color}`,
            }}>
              <div style={{ fontSize: 24, marginBottom: 8 }}>{card.icon}</div>
              <div style={{ fontSize: 28, fontWeight: 800, color: card.color }}>{card.value}</div>
              <div style={{ fontSize: 12, color: '#64748b', marginTop: 4 }}>{card.label}</div>
            </div>
          ))}
        </div>

        {/* Charts */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: 16, marginBottom: 32 }}>
          <div style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.07)', borderRadius: 12, padding: 24 }}>
            <h3 style={{ margin: '0 0 20px', fontSize: 13, fontWeight: 700, color: '#94a3b8', letterSpacing: '0.1em' }}>สถานะยานพาหนะ</h3>
            <ResponsiveContainer width="100%" height={200}>
              <PieChart>
                <Pie data={pieData} innerRadius={55} outerRadius={80} paddingAngle={4} dataKey="value">
                  {pieData.map((entry, i) => <Cell key={i} fill={entry.color} />)}
                </Pie>
                <Tooltip contentStyle={{ background: '#1e293b', border: 'none', borderRadius: 8, fontSize: 12 }} />
                <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>

          <div style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.07)', borderRadius: 12, padding: 24 }}>
            <h3 style={{ margin: '0 0 20px', fontSize: 13, fontWeight: 700, color: '#94a3b8', letterSpacing: '0.1em' }}>สรุปตามประเภทรถ</h3>
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={['TRUCK','VAN','MOTORCYCLE','PICKUP'].map(t => ({
                name: t, count: vehicles.filter(v => v.type === t).length
              }))}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                <XAxis dataKey="name" tick={{ fill: '#64748b', fontSize: 11 }} />
                <YAxis tick={{ fill: '#64748b', fontSize: 11 }} />
                <Tooltip contentStyle={{ background: '#1e293b', border: 'none', borderRadius: 8, fontSize: 12 }} />
                <Bar dataKey="count" fill="#3b82f6" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Filters + Table */}
        <div style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.07)', borderRadius: 12, padding: 24 }}>
          <div style={{ display: 'flex', gap: 12, marginBottom: 20, flexWrap: 'wrap' }}>
            <input
              value={search} onChange={e => setSearch(e.target.value)}
              placeholder="🔍 ค้นหา ทะเบียน / ยี่ห้อ / รุ่น..."
              style={{
                flex: 1, minWidth: 200, padding: '10px 16px',
                background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)',
                borderRadius: 8, color: '#f8fafc', fontSize: 13, outline: 'none', fontFamily: 'inherit',
              }}
            />
            {[
              { label: 'ทุกสถานะ', value: '', field: 'status', options: ['ACTIVE','IDLE','MAINTENANCE','RETIRED'] },
              { label: 'ทุกประเภท', value: '', field: 'type', options: ['TRUCK','VAN','MOTORCYCLE','PICKUP'] },
            ].map(({ label, field, options }) => (
              <select key={field}
                value={field === 'status' ? filterStatus : filterType}
                onChange={e => field === 'status' ? setFilterStatus(e.target.value) : setFilterType(e.target.value)}
                style={{
                  padding: '10px 16px', background: 'rgba(255,255,255,0.05)',
                  border: '1px solid rgba(255,255,255,0.1)', borderRadius: 8, color: '#f8fafc', fontSize: 13,
                  outline: 'none', cursor: 'pointer', fontFamily: 'inherit',
                }}>
                <option value="">{label}</option>
                {options.map(o => <option key={o} value={o}>{o}</option>)}
              </select>
            ))}
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.07)' }}>
                  {['ทะเบียน', 'ประเภท', 'ยี่ห้อ/รุ่น', 'สถานะ', 'เลขไมล์', 'ถึงกำหนดซ่อม'].map(h => (
                    <th key={h} style={{ padding: '10px 16px', textAlign: 'left', color: '#475569', fontWeight: 600, fontSize: 11, letterSpacing: '0.05em' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.map(v => {
                  const overdue = v.next_service_km && v.mileage_km >= v.next_service_km;
                  return (
                    <tr key={v.id} style={{ borderBottom: '1px solid rgba(255,255,255,0.04)', background: overdue ? 'rgba(239,68,68,0.05)' : 'transparent' }}>
                      <td style={{ padding: '14px 16px', fontWeight: 700, color: '#f8fafc' }}>
                        {v.license_plate}
                        {overdue && <span style={{ marginLeft: 8, fontSize: 10, background: '#ef4444', color: '#fff', padding: '2px 6px', borderRadius: 4 }}>SERVICE</span>}
                      </td>
                      <td style={{ padding: '14px 16px', color: '#94a3b8' }}>{v.type}</td>
                      <td style={{ padding: '14px 16px', color: '#94a3b8' }}>{v.brand} {v.model}</td>
                      <td style={{ padding: '14px 16px' }}>
                        <span style={{
                          padding: '4px 10px', borderRadius: 20, fontSize: 11, fontWeight: 700,
                          background: `${STATUS_COLORS[v.status]}20`, color: STATUS_COLORS[v.status],
                        }}>
                          {STATUS_TH[v.status] || v.status}
                        </span>
                      </td>
                      <td style={{ padding: '14px 16px', fontFamily: 'monospace', color: overdue ? '#ef4444' : '#94a3b8' }}>
                        {v.mileage_km?.toLocaleString()} km
                      </td>
                      <td style={{ padding: '14px 16px', fontFamily: 'monospace', color: '#64748b' }}>
                        {v.next_service_km ? `${v.next_service_km?.toLocaleString()} km` : '-'}
                      </td>
                    </tr>
                  );
                })}
                {filtered.length === 0 && (
                  <tr><td colSpan={6} style={{ padding: 40, textAlign: 'center', color: '#475569' }}>ไม่พบข้อมูล</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
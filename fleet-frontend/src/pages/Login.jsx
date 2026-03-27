import { useState } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';

export default function Login() {
  const [form, setForm] = useState({ username: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const res = await axios.post('http://localhost:5000/api/auth/login', form);
      const { accessToken, refreshToken, user } = res.data.data;
      localStorage.setItem('token', accessToken);
      localStorage.setItem('refreshToken', refreshToken);
      localStorage.setItem('user', JSON.stringify(user));
      navigate('/dashboard');
    } catch (err) {
      setError(err.response?.data?.error?.message || 'เกิดข้อผิดพลาด กรุณาลองใหม่');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{
      minHeight: '100vh',
      background: '#0a0f1e',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      fontFamily: "'DM Mono', 'Courier New', monospace",
    }}>
      {/* Background grid */}
      <div style={{
        position: 'fixed', inset: 0, opacity: 0.04,
        backgroundImage: 'linear-gradient(#3b82f6 1px, transparent 1px), linear-gradient(90deg, #3b82f6 1px, transparent 1px)',
        backgroundSize: '40px 40px',
      }} />

      <div style={{ width: '100%', maxWidth: 420, padding: '0 24px', position: 'relative' }}>
        {/* Logo */}
        <div style={{ marginBottom: 48, textAlign: 'center' }}>
          <div style={{
            display: 'inline-flex', alignItems: 'center', gap: 12,
            background: 'rgba(59,130,246,0.1)', border: '1px solid rgba(59,130,246,0.3)',
            borderRadius: 8, padding: '8px 20px', marginBottom: 24,
          }}>
            <span style={{ fontSize: 20 }}>🚛</span>
            <span style={{ color: '#3b82f6', fontSize: 11, fontWeight: 700, letterSpacing: '0.2em' }}>
              FLEET MANAGER
            </span>
          </div>
          <h1 style={{ color: '#f8fafc', fontSize: 28, fontWeight: 800, margin: 0, letterSpacing: '-0.02em' }}>
            Control Center
          </h1>
          <p style={{ color: '#64748b', fontSize: 13, marginTop: 8 }}>
            ระบบบริหารจัดการยานพาหนะ
          </p>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div>
              <label style={{ color: '#94a3b8', fontSize: 10, letterSpacing: '0.15em', fontWeight: 700, display: 'block', marginBottom: 8 }}>
                USERNAME
              </label>
              <input
                type="text"
                value={form.username}
                onChange={e => setForm({ ...form, username: e.target.value })}
                placeholder="กรอกชื่อผู้ใช้"
                required
                style={{
                  width: '100%', padding: '14px 16px', boxSizing: 'border-box',
                  background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.1)',
                  borderRadius: 8, color: '#f8fafc', fontSize: 14,
                  outline: 'none', transition: 'border-color 0.2s',
                  fontFamily: 'inherit',
                }}
                onFocus={e => e.target.style.borderColor = '#3b82f6'}
                onBlur={e => e.target.style.borderColor = 'rgba(255,255,255,0.1)'}
              />
            </div>

            <div>
              <label style={{ color: '#94a3b8', fontSize: 10, letterSpacing: '0.15em', fontWeight: 700, display: 'block', marginBottom: 8 }}>
                PASSWORD
              </label>
              <input
                type="password"
                value={form.password}
                onChange={e => setForm({ ...form, password: e.target.value })}
                placeholder="กรอกรหัสผ่าน"
                required
                style={{
                  width: '100%', padding: '14px 16px', boxSizing: 'border-box',
                  background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.1)',
                  borderRadius: 8, color: '#f8fafc', fontSize: 14,
                  outline: 'none', transition: 'border-color 0.2s',
                  fontFamily: 'inherit',
                }}
                onFocus={e => e.target.style.borderColor = '#3b82f6'}
                onBlur={e => e.target.style.borderColor = 'rgba(255,255,255,0.1)'}
              />
            </div>

            {error && (
              <div style={{
                background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)',
                borderRadius: 8, padding: '12px 16px', color: '#f87171', fontSize: 13,
              }}>
                ⚠ {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              style={{
                width: '100%', padding: '14px', marginTop: 8,
                background: loading ? '#1e3a5f' : '#2563eb',
                border: 'none', borderRadius: 8,
                color: '#fff', fontSize: 14, fontWeight: 700,
                letterSpacing: '0.05em', cursor: loading ? 'not-allowed' : 'pointer',
                transition: 'background 0.2s', fontFamily: 'inherit',
              }}
            >
              {loading ? 'กำลังเข้าสู่ระบบ...' : 'เข้าสู่ระบบ →'}
            </button>
          </div>
        </form>

        <p style={{ textAlign: 'center', color: '#334155', fontSize: 11, marginTop: 32, letterSpacing: '0.05em' }}>
          FLEET MANAGEMENT SYSTEM v1.0
        </p>
      </div>
    </div>
  );
}
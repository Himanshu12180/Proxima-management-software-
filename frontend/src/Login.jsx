import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from './api';
import useBrandingLogo from './useBrandingLogo';

export default function Login() {
  const nav = useNavigate();
  const { logoUrl, hideBrokenLogo } = useBrandingLogo();
  const [salonName, setSalonName] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = await api('/api/auth/login', { method: 'POST', body: { salonName, password } });
      localStorage.setItem('token', data.token);
      nav(data.mustChangePassword ? '/change-password' : '/dashboard');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="login-page">
      <section className="login-hero" aria-hidden="true">
        <div className="hero-inner">
          <span className="hero-tag">Salon Management</span>
          <h2>Tamaro salon, ek j jagya e.</h2>
          <p>Booking, bill, staff ane revenue, badhu saral ane fast.</p>
          <ul className="hero-chips">
            <li>Smart booking</li>
            <li>Daily revenue</li>
            <li>Staff report</li>
          </ul>
        </div>
      </section>

      <section className="login-panel">
        <form className="login-form" onSubmit={submit}>
          {logoUrl && (
            <img className="logo-login" src={logoUrl} alt="Salon logo" onError={hideBrokenLogo} />
          )}

          <div className="login-title">
            <h1>Welcome back</h1>
            <p className="muted">Salon nu naam ane password thi login karo.</p>
          </div>

          <div className="lf">
            <label htmlFor="salon">Salon nu naam</label>
            <input
              id="salon"
              value={salonName}
              onChange={(e) => setSalonName(e.target.value)}
              placeholder="e.g. Proxima"
              autoComplete="username"
              autoFocus
            />
          </div>

          <div className="lf">
            <label htmlFor="pw">Password</label>
            <div className="pw-wrap">
              <input
                id="pw"
                type={showPw ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password"
                autoComplete="current-password"
              />
              <button
                type="button"
                className="pw-toggle"
                onClick={() => setShowPw((s) => !s)}
                aria-label={showPw ? 'Password chhupao' : 'Password dekhao'}
              >
                {showPw ? 'Chhupao' : 'Dekhao'}
              </button>
            </div>
          </div>

          {error && <p className="error" role="alert">{error}</p>}
          <button className="submit" disabled={loading}>{loading ? 'Rah jou...' : 'Login'}</button>
          <Link className="link" to="/forgot-password">Password bhuli gaya?</Link>
        </form>
      </section>
    </div>
  );
}
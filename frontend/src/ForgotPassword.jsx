import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from './api';
import useBrandingLogo from './useBrandingLogo';

export default function ForgotPassword() {
  const nav = useNavigate();
  const { logoUrl, hideBrokenLogo } = useBrandingLogo();
  const [step, setStep] = useState(1);
  const [channel, setChannel] = useState('telegram');
  const [salonName, setSalonName] = useState('');
  const [code, setCode] = useState('');
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  async function sendOtp(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await api('/api/auth/forgot-password', { method: 'POST', body: { salonName, channel } });
      setStep(2);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function reset(e) {
    e.preventDefault();
    setError('');
    if (pw !== pw2) return setError('Banne navo password same nathi');
    setLoading(true);
    try {
      await api('/api/auth/reset-password', {
        method: 'POST',
        body: { salonName, code, newPassword: pw },
      });
      setDone(true);
      setTimeout(() => nav('/'), 2000);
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
          <h2>Password pacho melvo.</h2>
          <p>Registered Telegram ke email par OTP aavshe.</p>
        </div>
      </section>

      <section className="login-panel">
        {done ? (
          <div className="login-form">
            <h1>Password badlayo</h1>
            <p className="ok">Have navo password thi login karo. Login par lai jaiye chhiye...</p>
            <Link className="link" to="/">Login par jaao</Link>
          </div>
        ) : step === 1 ? (
          <form className="login-form" onSubmit={sendOtp}>
            {logoUrl && <img className="logo-login" src={logoUrl} alt="Salon logo" onError={hideBrokenLogo} />}
            <div className="login-title">
              <h1>Password bhuli gaya?</h1>
              <p className="muted">Salon nu naam nakho. Registered Telegram ke email par OTP moklishu.</p>
            </div>

            <div className="lf">
              <label htmlFor="fs">Salon nu naam</label>
              <input id="fs" value={salonName} onChange={(e) => setSalonName(e.target.value)}
                placeholder="e.g. Proxima" autoFocus />
            </div>

            <div className="lf">
              <label>OTP kya moklu?</label>
              <div className="seg">
                <button type="button" className={channel === 'telegram' ? 'active' : ''}
                  onClick={() => setChannel('telegram')}>Telegram par</button>
                <button type="button" className={channel === 'email' ? 'active' : ''}
                  onClick={() => setChannel('email')}>Email par</button>
              </div>
            </div>

            {error && <p className="error" role="alert">{error}</p>}
            <button className="submit" disabled={loading || !salonName.trim()}>
              {loading ? 'Moklu chhu...' : 'OTP moklo'}
            </button>
            <Link className="link" to="/">‹ Login par pacha</Link>
          </form>
        ) : (
          <form className="login-form" onSubmit={reset}>
            {logoUrl && <img className="logo-login" src={logoUrl} alt="Salon logo" onError={hideBrokenLogo} />}
            <div className="login-title">
              <h1>OTP nakho</h1>
              <p className="muted">
                Jo aa salon nu registered {channel === 'email' ? 'email' : 'Telegram'} hase to OTP moklyo chhe.
                Aa 10 minute valid chhe.{channel === 'email' ? ' Email na aave to spam folder juo.' : ''}
              </p>
            </div>

            <div className="lf">
              <label htmlFor="otp">6 ank no OTP</label>
              <input id="otp" className="otp" inputMode="numeric" maxLength={6} value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} placeholder="123456" autoFocus />
            </div>
            <div className="lf">
              <label htmlFor="np">Navo password (8+ akshar)</label>
              <input id="np" type="password" value={pw} onChange={(e) => setPw(e.target.value)}
                autoComplete="new-password" />
            </div>
            <div className="lf">
              <label htmlFor="np2">Navo password fari</label>
              <input id="np2" type="password" value={pw2} onChange={(e) => setPw2(e.target.value)}
                autoComplete="new-password" />
            </div>

            {error && <p className="error" role="alert">{error}</p>}
            <button className="submit" disabled={loading || code.length !== 6 || !pw}>
              {loading ? 'Rah jou...' : 'Password badlo'}
            </button>
            <button type="button" className="link-btn"
              onClick={() => { setStep(1); setError(''); setCode(''); }}>
              Fari OTP moklo
            </button>
          </form>
        )}
      </section>
    </div>
  );
}
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from './api';
import { useToast } from './toastContext';
import useBrandingLogo from './useBrandingLogo';

export default function ChangePassword() {
  const nav = useNavigate();
  const { showSuccess, showError } = useToast();
  const { logoUrl, hideBrokenLogo } = useBrandingLogo();
  const [currentPassword, setCurrent] = useState('');
  const [newPassword, setNew] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setError('');
    if (newPassword !== confirm) {
      const message = 'Banne navo password same nathi';
      setError(message);
      showError(message);
      return;
    }
    setSaving(true);
    try {
      await api('/api/auth/change-password', { method: 'POST', body: { currentPassword, newPassword } });
      setCurrent('');
      setNew('');
      setConfirm('');
      showSuccess('Password badlayo', () => nav('/dashboard'));
    } catch (err) {
      setError(err.message);
      showError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="center">
      <form className="card" onSubmit={submit}>
        {logoUrl && <img className="logo-login" src={logoUrl} alt="Salon logo" onError={hideBrokenLogo} />}
        <h1>Navo Password</h1>
        <label>Jooni password</label>
        <input type="password" value={currentPassword} onChange={(e) => setCurrent(e.target.value)} />
        <label>Navo password (8+ akshar)</label>
        <input type="password" value={newPassword} onChange={(e) => setNew(e.target.value)} />
        <label>Navo password fari</label>
        <input type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        {error && <p className="error">{error}</p>}
        <button disabled={saving}>{saving ? 'Save thai chhe...' : 'Save'}</button>
      </form>
    </div>
  );
}
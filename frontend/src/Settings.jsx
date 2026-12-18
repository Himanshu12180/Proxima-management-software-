import { useEffect, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { api, uploadFile } from './api';
import { useToast } from './toastContext';

const LOGO_CACHE_KEY = 'salonLogoUrl';

export default function Settings() {
  const { showSuccess, showError } = useToast();
  const { settings, setSettings } = useOutletContext();
  const [form, setForm] = useState({
    salonName: settings.salonName,
    theme: settings.theme,
    notificationsEnabled: settings.notificationsEnabled,
    ownerEmail: settings.ownerEmail || '',
    dailyReportEnabled: settings.dailyReportEnabled,
    dailyReportTime: settings.dailyReportTime,
  });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [logoSaving, setLogoSaving] = useState(false);
  const [fileKey, setFileKey] = useState(0);
  const [telegramLink, setTelegramLink] = useState('');
  const [telegramConnected, setTelegramConnected] = useState(!!settings.telegramConnected);
  const [telegramLoading, setTelegramLoading] = useState(false);

  useEffect(() => {
    if (!telegramLink) return undefined;
    let polls = 0;
    const timer = window.setInterval(async () => {
      polls += 1;
      try {
        const latest = await api('/api/settings');
        if (latest.telegramConnected) {
          setTelegramConnected(true);
          setTelegramLink('');
          showSuccess('Telegram jodayu ✅');
          setSettings(latest);
          window.clearInterval(timer);
        }
      } catch (_) {}
      if (polls >= 300) window.clearInterval(timer);
    }, 3000);
    return () => window.clearInterval(timer);
  }, [telegramLink, setSettings, showSuccess]);

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  function changeTheme(theme) {
    set('theme', theme);
    document.documentElement.dataset.theme = theme; // preview
  }

  async function onLogo(e) {
    const file = e.target.files[0];
    if (!file) return;
    setError(''); setLogoSaving(true);
    try {
      const { logoUrl } = await uploadFile('/api/settings/logo', file);
      setSettings((s) => ({ ...s, logoUrl }));
      if (logoUrl) localStorage.setItem(LOGO_CACHE_KEY, logoUrl);
      else localStorage.removeItem(LOGO_CACHE_KEY);
      setFileKey((key) => key + 1);
      showSuccess('Logo badlayo');
    } catch (err) {
      setError(err.message);
      showError(err.message);
    } finally {
      setLogoSaving(false);
    }
  }

  async function save(e) {
    e.preventDefault();
    setError(''); setSaving(true);
    try {
      const updated = await api('/api/settings', { method: 'PUT', body: form });
      setSettings(updated);
      setTelegramConnected(!!updated.telegramConnected);
      setForm({
        salonName: updated.salonName,
        theme: updated.theme,
        notificationsEnabled: updated.notificationsEnabled,
        ownerEmail: updated.ownerEmail || '',
        dailyReportEnabled: updated.dailyReportEnabled,
        dailyReportTime: updated.dailyReportTime,
      });
      if (updated.logoUrl) localStorage.setItem(LOGO_CACHE_KEY, updated.logoUrl);
      else localStorage.removeItem(LOGO_CACHE_KEY);
      showSuccess('Save thai gayu');
    } catch (err) {
      setError(err.message);
      showError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function createTelegramLink() {
    setError(''); setTelegramLoading(true);
    try {
      const result = await api('/api/settings/telegram/link', { method: 'POST' });
      setTelegramLink(result.url);
    } catch (err) {
      setError(err.message);
      showError(err.message);
    } finally {
      setTelegramLoading(false);
    }
  }

  async function testTelegram() {
    setError('');
    try {
      await api('/api/messages/test', { method: 'POST' });
      showSuccess('Telegram test message moklyo');
    } catch (err) {
      setError(err.message);
      showError(err.message);
    }
  }

  async function disconnectTelegram() {
    if (!window.confirm('Telegram jodan kadhi nakhu chhe?')) return;
    setError('');
    try {
      await api('/api/settings/telegram/disconnect', { method: 'POST' });
      setTelegramConnected(false);
      setTelegramLink('');
      showSuccess('Telegram jodan kadhi nakhyu');
    } catch (err) {
      setError(err.message);
      showError(err.message);
    }
  }

  return (
    <form className="panel" onSubmit={save}>
      <h1>Settings</h1>

      <label>Salon logo</label>
      <div className="logo-row">
        {settings.logoUrl ? <img src={settings.logoUrl} alt="logo" /> : <span className="muted">Logo nathi</span>}
        <input key={fileKey} type="file" accept="image/png,image/jpeg,image/webp"
          disabled={logoSaving || saving} onChange={onLogo} />
      </div>

      <label>Salon nu naam</label>
      <input value={form.salonName} onChange={(e) => set('salonName', e.target.value)} />
      <p className="muted">Aa naam j login ma vaprashe.</p>

      <label>Theme</label>
      <select value={form.theme} onChange={(e) => changeTheme(e.target.value)}>
        <option value="light">Light</option>
        <option value="dark">Dark</option>
      </select>

      <label className="check">
        <input type="checkbox" checked={form.notificationsEnabled}
          onChange={(e) => set('notificationsEnabled', e.target.checked)} />
        Notifications (Telegram messages) on
      </label>

      <label>Owner nu email address (password reset mate)</label>
      <input type="email" value={form.ownerEmail} placeholder="owner@example.com"
        onChange={(e) => set('ownerEmail', e.target.value)} />

      <section className="telegram-section">
        <div className="row between">
          <strong>Telegram (owner ne messages)</strong>
          <span className={'status-chip ' + (telegramConnected ? 'connected' : '')}>
            {telegramConnected ? 'Jodayu ✅' : 'Haju jodayu nathi'}
          </span>
        </div>
        {!telegramConnected && (
          <button type="button" className="ghost" disabled={telegramLoading} onClick={createTelegramLink}>
            {telegramLoading ? 'Link banai chhe...' : 'Telegram jodo'}
          </button>
        )}
        {telegramLink && (
          <div className="telegram-link">
            <a className="telegram-open" href={telegramLink} target="_blank" rel="noopener noreferrer">
              Telegram kholo
            </a>
            <p className="muted">Telegram ma Start dabavo. Link 15 minute valid chhe.</p>
          </div>
        )}
        {telegramConnected && (
          <div className="row">
            <button type="button" className="ghost" onClick={testTelegram}>Test message moklo</button>
            <button type="button" className="ghost danger" onClick={disconnectTelegram}>Jodan kadhi nakho</button>
          </div>
        )}
      </section>

      <label className="check">
        <input type="checkbox" checked={form.dailyReportEnabled}
          onChange={(e) => set('dailyReportEnabled', e.target.checked)} />
        Roj nu total revenue owner ne moklo
      </label>

      <label>Message no time</label>
      <input type="time" value={form.dailyReportTime}
        onChange={(e) => set('dailyReportTime', e.target.value)} />

      {error && <p className="error">{error}</p>}
      <button disabled={saving || logoSaving}>{saving ? 'Save thai chhe...' : 'Save'}</button>
    </form>
  );
}
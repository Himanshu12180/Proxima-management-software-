import { useEffect, useRef, useState } from 'react';
import { api, sendForm } from './api';
import { useToast } from './toastContext';

const empty = { name: '', phone: '', address: '' };

export default function Staff() {
  const { showSuccess, showError } = useToast();
  const [list, setList] = useState([]);
  const [form, setForm] = useState(empty);
  const [editId, setEditId] = useState(null);
  const [photo, setPhoto] = useState(null);
  const [preview, setPreview] = useState('');
  const [fileKey, setFileKey] = useState(0);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const firstField = useRef(null);
  const previewUrl = useRef(null);

  const load = () =>
    api('/api/staff').then(setList).catch((e) => setError(e.message));

  useEffect(() => { load(); }, []);
  useEffect(() => () => {
    if (previewUrl.current) URL.revokeObjectURL(previewUrl.current);
  }, []);

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  function onPhoto(e) {
    const file = e.target.files[0];
    if (previewUrl.current) URL.revokeObjectURL(previewUrl.current);
    previewUrl.current = file ? URL.createObjectURL(file) : null;
    setPhoto(file || null);
    setPreview(previewUrl.current || '');
  }

  function reset() {
    if (previewUrl.current) URL.revokeObjectURL(previewUrl.current);
    previewUrl.current = null;
    setForm(empty);
    setEditId(null);
    setPhoto(null);
    setPreview('');
    setFileKey((k) => k + 1);
  }

  function startEdit(s) {
    setEditId(s.id);
    setForm({ name: s.name, phone: s.phone, address: s.address });
    setPhoto(null);
    if (previewUrl.current) URL.revokeObjectURL(previewUrl.current);
    previewUrl.current = null;
    setPreview(s.photoUrl || '');
    setFileKey((k) => k + 1);
    setError('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function save(e) {
    e.preventDefault();
    setError(''); setSaving(true);
    try {
      const fd = new FormData();
      fd.append('name', form.name);
      fd.append('phone', form.phone);
      fd.append('address', form.address);
      if (photo) fd.append('photo', photo);
      if (editId) {
        await sendForm('/api/staff/' + editId, 'PUT', fd);
        showSuccess('Staff badlayo');
      } else {
        await sendForm('/api/staff', 'POST', fd);
        showSuccess('Staff umerayo');
      }
      reset();
      firstField.current?.focus();
      load();
    } catch (err) {
      setError(err.message);
      showError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function remove(s) {
    if (!window.confirm(s.name + ' ne delete karvo chhe?')) return;
    setError('');
    try {
      await api('/api/staff/' + s.id, { method: 'DELETE' });
      if (editId === s.id) reset();
      showSuccess('Staff delete thayo');
      load();
    } catch (err) {
      setError(err.message);
      showError(err.message);
    }
  }

  return (
    <div>
      <h1>Staff</h1>

      <form className="panel" onSubmit={save}>
        <h2>{editId ? 'Staff badlo' : 'Navo staff umero'}</h2>

        <label>Naam</label>
        <input ref={firstField} value={form.name} onChange={(e) => set('name', e.target.value)} placeholder="e.g. Riya Patel" />

        <label>Phone number</label>
        <input value={form.phone} onChange={(e) => set('phone', e.target.value)} placeholder="e.g. 9876543210" />

        <label>Address</label>
        <input value={form.address} onChange={(e) => set('address', e.target.value)} placeholder="Ghar nu saranamu" />

        <label>Photo (2MB thi nano)</label>
        <div className="logo-row">
          {preview ? <img src={preview} alt="preview" /> : <span className="muted">Photo nathi</span>}
          <input key={fileKey} type="file" accept="image/png,image/jpeg,image/webp" onChange={onPhoto} />
        </div>

        {error && <p className="error">{error}</p>}
        <div className="row">
          <button disabled={saving}>{saving ? 'Save thai chhe...' : editId ? 'Update' : 'Add Staff'}</button>
          {editId && <button type="button" className="ghost" onClick={reset}>Cancel</button>}
        </div>
      </form>

      <h2 style={{ marginTop: 28 }}>Badha staff ({list.length})</h2>
      {list.length === 0 && <p className="muted">Haju koi staff nathi.</p>}
      <div className="grid">
        {list.map((s) => (
          <div className="staff-card" key={s.id}>
            {s.photoUrl ? <img src={s.photoUrl} alt={s.name} /> : <div className="avatar">{s.name[0]}</div>}
            <strong>{s.name}</strong>
            <span className="muted">{s.phone || 'Phone nathi'}</span>
            <span className="muted">{s.address || 'Address nathi'}</span>
            <div className="row">
              <button className="ghost" onClick={() => startEdit(s)}>Edit</button>
              <button className="ghost danger" onClick={() => remove(s)}>Delete</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
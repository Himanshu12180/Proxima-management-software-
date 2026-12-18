import { useEffect, useRef, useState } from 'react';
import { api } from './api';

const fmt = (d) =>
  new Date(d).toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
  });

const LABELS = {
  booking_created: 'Booking confirmation',
  booking_cancelled: 'Booking cancel',
  booking_restored: 'Booking restore',
  reminder_one_day: 'Reminder (1 divas)',
  reminder_two_hours: 'Reminder (2 kalak)',
  daily_report: 'Daily revenue',
  otp: 'Password OTP',
  test: 'Test',
};

export default function Messages() {
  const [data, setData] = useState({ pendingReminders: 0, logs: [] });
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [sending, setSending] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [selectedIds, setSelectedIds] = useState([]);
  const [deletingSelected, setDeletingSelected] = useState(false);
  const [tick, setTick] = useState(0);
  const selectAllRef = useRef(null);

  useEffect(() => {
    api('/api/messages').then((next) => {
      setData(next);
      setSelectedIds([]);
    }).catch((e) => setError(e.message));
  }, [tick]);

  const visibleIds = data.logs.map((log) => log.id);
  const allSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedIds.includes(id));
  const busyDeleting = deletingId !== null || deletingSelected;

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = selectedIds.length > 0 && !allSelected;
    }
  }, [selectedIds, allSelected]);

  function removeLogs(ids) {
    const removed = new Set(ids);
    setData((current) => ({ ...current, logs: current.logs.filter((log) => !removed.has(log.id)) }));
    setSelectedIds((current) => current.filter((id) => !removed.has(id)));
  }

  function selectVisible(checked) {
    setSelectedIds(checked ? visibleIds : []);
  }

  async function sendTest() {
    setError(''); setMsg(''); setSending(true);
    try {
      await api('/api/messages/test', { method: 'POST' });
      setMsg('Test message moklyo. Owner na Telegram ma juo.');
    } catch (err) {
      setError(err.message);
    } finally {
      setSending(false);
      setTick((t) => t + 1);
    }
  }

  async function deleteLog(log) {
    if (!window.confirm('Aa message log delete karvo chhe? Aa action pachu nahi thai shake.')) return;
    setError('');
    setDeletingId(log.id);
    try {
      await api(`/api/messages/${log.id}`, { method: 'DELETE' });
      removeLogs([log.id]);
    } catch (err) {
      setError(err.message);
    } finally {
      setDeletingId(null);
    }
  }

  async function deleteSelected() {
    if (!selectedIds.length) return;
    if (!window.confirm(`Pasand karela ${selectedIds.length} message logs delete karva chhe? Aa action pachu nahi thai shake.`)) return;
    setError('');
    setDeletingSelected(true);
    try {
      const result = await api('/api/messages', {
        method: 'DELETE',
        body: { ids: selectedIds },
      });
      if (result.deletedCount === 0) {
        setError('Pasand karela message logs malya nahi');
      } else {
        removeLogs(result.deletedIds);
        if (result.deletedCount < selectedIds.length) {
          setError(`${result.deletedCount} message logs delete thaya; bija log records haju malya nahi.`);
        }
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setDeletingSelected(false);
    }
  }

  return (
    <div>
      <div className="page-head">
        <div>
          <h1>Moklela messages no log</h1>
          <p className="muted">Baki reminders: {data.pendingReminders}</p>
        </div>
        <div className="row">
          <button className="ghost small" onClick={() => setTick((t) => t + 1)}>Refresh</button>
          <button className="small" disabled={sending} onClick={sendTest}>
            {sending ? 'Moklu chhu...' : 'Test message moklo'}
          </button>
        </div>
      </div>

      {error && <p className="error">{error}</p>}
      {msg && <p className="ok">{msg}</p>}

      <section className="panel">
        {data.logs.length === 0 ? (
          <p className="muted">Haju koi message nathi moklyo.</p>
        ) : (
          <>
            <div className="row between log-bulk-actions">
              <label className="check log-select-all">
                <input ref={selectAllRef} type="checkbox" checked={allSelected}
                  disabled={busyDeleting} onChange={(event) => selectVisible(event.target.checked)} />
                Aa page na badha messages select karo ({data.logs.length})
              </label>
              {selectedIds.length > 0 && (
                <button type="button" className="ghost small danger"
                  disabled={busyDeleting} onClick={deleteSelected}>
                  {deletingSelected ? 'Delete thai rahyu...' : `Pasand karela delete karo (${selectedIds.length})`}
                </button>
              )}
            </div>
            <div className="table-wrap">
              <table className="rtable">
                <thead>
                  <tr><th>Select</th><th>Samay</th><th>Kone</th><th>Channel</th><th>Prakar</th><th>Status</th><th>Error</th><th>Action</th></tr>
                </thead>
                <tbody>
                  {data.logs.map((l) => (
                    <tr key={l.id}>
                      <td data-label="Select">
                        <input type="checkbox" className="log-row-checkbox"
                          aria-label={`Select log ${l.id}`} checked={selectedIds.includes(l.id)}
                          disabled={busyDeleting}
                          onChange={(event) => setSelectedIds((current) => (
                            event.target.checked
                              ? [...current, l.id]
                              : current.filter((id) => id !== l.id)
                          ))} />
                      </td>
                      <td data-label="Samay">{fmt(l.at)}</td>
                      <td data-label="Kone">{l.recipient} <span className="muted">{l.phone}</span></td>
                      <td data-label="Channel">{l.channel === 'email' ? 'Email' : 'Telegram'}</td>
                      <td data-label="Prakar">{LABELS[l.type] || l.type}</td>
                      <td data-label="Status">
                        <span className={'badge ' + (l.status === 'sent' ? 'completed' : 'warn')}>{l.status}</span>
                      </td>
                      <td data-label="Error" className="muted">{l.error || '-'}</td>
                      <td data-label="Action">
                        <button type="button" className="ghost small danger"
                          disabled={busyDeleting} onClick={() => deleteLog(l)}>
                          {deletingId === l.id ? 'Delete thai rahyu...' : 'Delete'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
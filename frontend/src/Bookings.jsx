import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import Calendar from './Calendar';
import { api, downloadFile } from './api';
import { useToast } from './toastContext';

const SLOTS = (() => {
  const slots = [];
  for (let hour = 9; hour < 21; hour++) {
    for (const minute of ['00', '30']) slots.push(`${String(hour).padStart(2, '0')}:${minute}`);
  }
  return slots;
})();

function todayStr() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date());
  const get = (type) => parts.find((part) => part.type === type).value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}
function nowTime() {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: false,
  }).formatToParts(new Date());
  const get = (type) => parts.find((part) => part.type === type).value;
  return `${get('hour')}:${get('minute')}`;
}

const newItem = () => ({ serviceName: '', price: '' });
const total = (items) => items.reduce((sum, item) => sum + (Number(item.price) || 0), 0);

function Dialog({ title, onClose, compact = false, children }) {
  const dialogRef = useRef(null);

  useEffect(() => {
    const previous = document.activeElement;
    const dialog = dialogRef.current;
    const first = dialog && dialog.querySelector('button, input, select, textarea');
    if (first) first.focus();
    return () => {
      if (previous && previous.isConnected) previous.focus();
    };
  }, []);

  function onKeyDown(event) {
    if (event.key === 'Escape') {
      event.stopPropagation();
      onClose();
      return;
    }
    if (event.key !== 'Tab') return;
    const elements = dialogRef.current.querySelectorAll(
      'button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [href]'
    );
    if (!elements.length) return;
    const first = elements[0];
    const last = elements[elements.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  return (
    <div className="dialog-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <section ref={dialogRef} className={'app-dialog' + (compact ? ' compact' : '')}
        role="dialog" aria-modal="true" aria-labelledby="booking-dialog-title" onKeyDown={onKeyDown}>
        <div className="dialog-head">
          <h2 id="booking-dialog-title">{title}</h2>
          <button type="button" className="ghost small" aria-label="Close dialog" onClick={onClose}>×</button>
        </div>
        {children}
      </section>
    </div>
  );
}

function BookingForm({ date, staff, services, onSaved, onCancel }) {
  const [form, setForm] = useState({
    clientName: '', clientPhone: '', clientEmail: '', staffId: '', date, time: '', notes: '',
  });
  const [items, setItems] = useState([newItem()]);
  const [slotData, setSlotData] = useState({ key: '', slots: [] });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const firstField = useRef(null);
  const { showSuccess, showError } = useToast();
  const set = (key, value) => setForm((current) => ({ ...current, [key]: value }));

  useEffect(() => {
    if (!form.staffId || !form.date) return undefined;
    let active = true;
    const requestKey = `${form.staffId}:${form.date}`;
    api(`/api/bookings/slots?date=${form.date}&staffId=${form.staffId}`)
      .then((slots) => {
        if (!active) return;
        setSlotData({ key: requestKey, slots });
      })
      .catch((err) => {
        if (active) {
          setError(err.message);
          showError(err.message);
        }
      });
    return () => { active = false; };
  }, [form.staffId, form.date, showError]);

  function setItem(index, key, value) {
    setItems((current) => current.map((item, itemIndex) => {
      if (itemIndex !== index) return item;
      const next = { ...item, [key]: value };
      if (key === 'serviceName' && item.price === '') {
        const service = services.find((candidate) =>
          candidate.name.toLowerCase() === value.trim().toLowerCase()
        );
        if (service) next.price = String(service.defaultPrice);
      }
      return next;
    }));
  }

  const isOff = (time) => (
    (slotData.key === `${form.staffId}:${form.date}` && slotData.slots.includes(time)) ||
    (form.date === todayStr() && time <= nowTime())
  );

  async function submit(event) {
    event.preventDefault();
    setError('');
    setSaving(true);
    try {
      await api('/api/bookings', { method: 'POST', body: { ...form, items } });
      setForm({ clientName: '', clientPhone: '', clientEmail: '', staffId: '', date: todayStr(), time: '', notes: '' });
      setItems([newItem()]);
      setSlotData({ key: '', slots: [] });
      firstField.current?.focus();
      showSuccess('Booking thai gayu');
      onSaved(form.date);
    } catch (err) {
      setError(err.message);
      showError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="panel booking-modal-form" onSubmit={submit}>
      <label>Client nu naam</label>
      <input ref={firstField} value={form.clientName}
        onChange={(event) => set('clientName', event.target.value)} placeholder="e.g. Pooja Shah" required />

      <label>Client no phone</label>
      <input value={form.clientPhone} onChange={(event) => set('clientPhone', event.target.value)}
        placeholder="e.g. 9876543210" required />

      <label>Client no email (optional)</label>
      <input type="email" value={form.clientEmail}
        onChange={(event) => set('clientEmail', event.target.value)}
        placeholder="client@example.com" />

      <label>Staff</label>
      <select value={form.staffId} onChange={(event) => set('staffId', event.target.value)} required>
        <option value="">Staff pasand karo</option>
        {staff.map((member) => <option key={member.id} value={member.id}>{member.name}</option>)}
      </select>
      {staff.length === 0 && <p className="muted">Pehla Staff page par staff umero.</p>}

      <label>Date</label>
      <input type="date" min={todayStr()} value={form.date}
        onChange={(event) => set('date', event.target.value)} required />

      <label>Time</label>
      {!form.staffId ? (
        <p className="muted">Pehla staff pasand karo, pachi free time dekhashe.</p>
      ) : (
        <div className="slots">
          {SLOTS.map((time) => (
            <button type="button" key={time} disabled={isOff(time)}
              className={'slot' + (form.time === time ? ' sel' : '')}
              onClick={() => set('time', time)}>{time}</button>
          ))}
        </div>
      )}

      <label>Services ane price</label>
      <datalist id="booking-service-options">
        {services.map((service) => <option key={service.name} value={service.name} />)}
      </datalist>
      {items.map((item, index) => (
        <div className="item-row" key={index}>
          <input list="booking-service-options" value={item.serviceName} placeholder="Service e.g. Haircut"
            onChange={(event) => setItem(index, 'serviceName', event.target.value)} />
          <input type="number" min="0" value={item.price} placeholder="Price ₹"
            onChange={(event) => setItem(index, 'price', event.target.value)} />
          {items.length > 1 && (
            <button type="button" className="ghost small" aria-label="Remove service"
              onClick={() => setItems((current) => current.filter((_, itemIndex) => itemIndex !== index))}>×</button>
          )}
        </div>
      ))}
      <div className="row">
        <button type="button" className="ghost small" onClick={() => setItems((current) => [...current, newItem()])}>
          + Add service
        </button>
        <strong className="total">Total: ₹{total(items)}</strong>
      </div>

      <label>Notes (optional)</label>
      <input value={form.notes} onChange={(event) => set('notes', event.target.value)} placeholder="Koi khas vaat" />

      {error && <p className="error">{error}</p>}
      <div className="row">
        <button disabled={saving || !form.time || staff.length === 0}>
          {saving ? 'Save thai chhe...' : 'Book karo'}
        </button>
        <button type="button" className="ghost" disabled={saving} onClick={onCancel}>Cancel</button>
      </div>
      {!form.time && form.staffId && <p className="muted">Time pasand karo.</p>}
    </form>
  );
}

export default function Bookings() {
  const [params] = useSearchParams();
  const { showSuccess, showError } = useToast();
  const queryDate = params.get('date');
  const initialDate = /^\d{4}-\d{2}-\d{2}$/.test(queryDate || '') ? queryDate : todayStr();
  const [staff, setStaff] = useState([]);
  const [services, setServices] = useState([]);
  const [viewDate, setViewDate] = useState(initialDate);
  const [month, setMonth] = useState(initialDate.slice(0, 7));
  const [calendarDays, setCalendarDays] = useState([]);
  const [list, setList] = useState([]);
  const [tick, setTick] = useState(0);
  const [error, setError] = useState('');
  const [bookingOpen, setBookingOpen] = useState(false);
  const [cancelTarget, setCancelTarget] = useState(null);
  const [changingId, setChangingId] = useState(null);
  const addBookingButton = useRef(null);

  useEffect(() => {
    api('/api/staff').then(setStaff).catch((err) => setError(err.message));
    api('/api/bookings/services').then(setServices).catch((err) => setError(err.message));
  }, []);

  useEffect(() => {
    api('/api/bookings/calendar?month=' + month).then(setCalendarDays)
      .catch((err) => setError(err.message));
  }, [month, tick]);

  useEffect(() => {
    api('/api/bookings?date=' + viewDate).then((bookings) =>
      setList(bookings.slice().sort((a, b) => a.time.localeCompare(b.time)))
    ).catch((err) => setError(err.message));
  }, [viewDate, tick]);

  async function changeStatus(booking, status) {
    setError('');
    setChangingId(booking.id);
    try {
      await api(`/api/bookings/${booking.id}/status`, { method: 'PATCH', body: { status } });
      if (status === 'cancelled') showSuccess('Booking cancel thayu');
      else if (status === 'booked') showSuccess('Booking pachu chalu thayu');
      else showSuccess('Booking complete thayu');
      setCancelTarget(null);
      setTick((current) => current + 1);
    } catch (err) {
      setError(err.message);
      showError(err.message);
    } finally {
      setChangingId(null);
    }
  }

  async function addToCalendar(booking) {
    try {
      await downloadFile(`/api/bookings/${booking.id}/ics`, `booking-${booking.id}.ics`);
    } catch (err) {
      setError(err.message);
      showError(err.message);
    }
  }

  const pastDate = viewDate < todayStr();

  function changeMonth(nextMonth) {
    setMonth(nextMonth);
    setViewDate(`${nextMonth}-01`);
  }

  return (
    <div>
      <div className="page-head">
        <h1>Bookings</h1>
        <button ref={addBookingButton} disabled={pastDate} onClick={() => setBookingOpen(true)}>
          + Navu booking
        </button>
      </div>

      {error && <p className="error" role="alert">{error}</p>}

      <Calendar
        month={month}
        onMonth={changeMonth}
        selected={viewDate}
        onSelect={setViewDate}
        days={calendarDays}
        allowFuture
        renderBadge={(day) => day && (
          <span className="cal-day-badge">
            <span className="cal-day-count">{day.booked + day.completed}</span>
            {day.cancelled > 0 && <i className="pend" aria-label="Cancelled bookings" />}
          </span>
        )}
        getDayTitle={(day) => day
          ? `${day.booked + day.completed} active · ${day.cancelled} cancelled`
          : ''}
        footer={<p className="muted calendar-counts">
          Active bookings · <span className="pend-text">●</span> Cancelled booking
        </p>}
      />

      {pastDate && <p className="muted">Pachhli date mate navu booking na thai shake.</p>}
      <section className="panel">
        <div className="row between">
          <h2>{viewDate} na bookings ({list.length})</h2>
        </div>
        {list.length === 0 ? (
          <p className="muted">Aa divas nu koi booking nathi.</p>
        ) : (
          <div className="table-wrap">
            <table className="rtable booking-table">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Client + phone</th>
                  <th>Staff</th>
                  <th>Services + total</th>
                  <th>Status</th>
                  <th className="act">Actions</th>
                </tr>
              </thead>
              <tbody>
                {list.map((booking) => (
                  <tr key={booking.id}>
                    <td data-label="Time"><strong>{booking.time}</strong></td>
                    <td data-label="Client + phone">
                      <strong>{booking.clientName}</strong>
                      {booking.clientPhone && <div className="muted">{booking.clientPhone}</div>}
                      {booking.notes && <div className="muted">{booking.notes}</div>}
                    </td>
                    <td data-label="Staff">{booking.staffName}</td>
                    <td data-label="Services + total">
                      <div>{booking.items.map((item) => `${item.serviceName} (₹${item.price})`).join(', ')}</div>
                      <strong>₹{total(booking.items)}</strong>
                    </td>
                    <td data-label="Status"><span className={'badge ' + booking.status}>{booking.status}</span></td>
                    <td className="act" data-label="Actions">
                      <div className="booking-actions">
                        <button className="ghost small" disabled={changingId === booking.id}
                          onClick={() => addToCalendar(booking)}>Calendar (.ics)</button>
                        {booking.status === 'booked' && (
                          <>
                            <button className="ghost small" disabled={changingId === booking.id}
                              onClick={() => changeStatus(booking, 'completed')}>Complete</button>
                            <button className="ghost small danger" disabled={changingId === booking.id}
                              onClick={() => setCancelTarget(booking)}>Cancel</button>
                          </>
                        )}
                        {booking.status === 'cancelled' && (
                          <button className="ghost small" disabled={changingId === booking.id}
                            onClick={() => changeStatus(booking, 'booked')}>Restore</button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {bookingOpen && (
        <Dialog title="Navu booking" onClose={() => setBookingOpen(false)}>
          <BookingForm
            date={viewDate}
            staff={staff}
            services={services}
            onCancel={() => setBookingOpen(false)}
            onSaved={(date) => {
              setViewDate(date);
              setMonth(date.slice(0, 7));
              setBookingOpen(false);
              setTick((current) => current + 1);
              window.setTimeout(() => addBookingButton.current?.focus(), 0);
            }}
          />
        </Dialog>
      )}

      {cancelTarget && (
        <Dialog title="Booking cancel karo?" compact onClose={() => setCancelTarget(null)}>
          <p>{cancelTarget.clientName} nu {cancelTarget.time} nu booking cancel karvu chhe?</p>
          <div className="row" style={{ marginTop: 16 }}>
            <button className="danger" disabled={changingId === cancelTarget.id}
              onClick={() => changeStatus(cancelTarget, 'cancelled')}>
              {changingId === cancelTarget.id ? 'Wait...' : 'Haan, cancel karo'}
            </button>
            <button className="ghost" disabled={changingId === cancelTarget.id}
              onClick={() => setCancelTarget(null)}>Pachha jao</button>
          </div>
        </Dialog>
      )}
    </div>
  );
}

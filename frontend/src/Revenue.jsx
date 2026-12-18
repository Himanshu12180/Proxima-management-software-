import { Fragment, useEffect, useRef, useState } from 'react';
import { api } from './api';
import Calendar from './Calendar';
import { useToast } from './toastContext';

const pad = (n) => String(n).padStart(2, '0');
function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
const MODES = [['cash', 'Cash'], ['card', 'Card'], ['online', 'Online']];
const inr = (n) => '₹' + Number(n || 0).toLocaleString('en-IN');
const compact = (n) =>
  new Intl.NumberFormat('en-IN', { notation: 'compact', maximumFractionDigits: 1 }).format(n);
const newItem = () => ({ serviceName: '', price: '' });
const sum = (items) => items.reduce((t, i) => t + (Number(i.price) || 0), 0);
const emptyForm = () => ({
  bookingId: '', clientName: '', clientPhone: '', staffId: '', date: todayStr(), paid: '', mode: 'cash',
});

function dayTitle(ds) {
  return new Date(ds + 'T00:00:00Z').toLocaleDateString('en-IN', {
    weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
  });
}

export default function Revenue() {
  const { showSuccess, showError } = useToast();
  const [viewDate, setViewDate] = useState(todayStr());
  const [month, setMonth] = useState(todayStr().slice(0, 7));
  const [calDays, setCalDays] = useState([]);
  const [summary, setSummary] = useState(null);
  const [staffRows, setStaffRows] = useState([]);
  const [bills, setBills] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [staff, setStaff] = useState([]);
  const [services, setServices] = useState([]);
  const [unbilled, setUnbilled] = useState([]);
  const [form, setForm] = useState(emptyForm());
  const [items, setItems] = useState([newItem()]);
  const [expForm, setExpForm] = useState({ amount: '', note: '' });
  const [payFor, setPayFor] = useState(null);
  const [tick, setTick] = useState(0);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [paymentSaving, setPaymentSaving] = useState(false);
  const [expenseSaving, setExpenseSaving] = useState(false);
  const billFirstField = useRef(null);
  const paymentFirstField = useRef(null);
  const expenseFirstField = useRef(null);

  const refresh = () => setTick((t) => t + 1);
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  useEffect(() => {
    api('/api/staff').then(setStaff).catch(() => {});
  }, []);

  useEffect(() => {
    api('/api/bookings/services').then(setServices).catch(() => {});
  }, [tick]);

  useEffect(() => {
    setMonth(viewDate.slice(0, 7));
  }, [viewDate]);

  useEffect(() => {
    api('/api/revenue/calendar?month=' + month).then(setCalDays).catch((e) => setError(e.message));
  }, [month, tick]);

  useEffect(() => {
    const q = '?date=' + viewDate;
    Promise.all([
      api('/api/revenue/summary' + q),
      api('/api/revenue/staff' + q),
      api('/api/revenue/bills' + q),
      api('/api/revenue/expenses' + q),
    ])
      .then(([s, st, b, e]) => { setSummary(s); setStaffRows(st); setBills(b); setExpenses(e); })
      .catch((e) => setError(e.message));
  }, [viewDate, tick]);

  useEffect(() => {
    api('/api/revenue/unbilled?date=' + form.date).then(setUnbilled).catch(() => {});
  }, [form.date, tick]);

  function pickBooking(id) {
    const bk = unbilled.find((x) => String(x.id) === id);
    if (!bk) { set('bookingId', ''); return; }
    setForm((f) => ({
      ...f,
      bookingId: String(bk.id),
      clientName: bk.clientName || '',
      clientPhone: bk.clientPhone || '',
      staffId: String(bk.staffId || ''),
    }));
    setItems(
      bk.items.length
        ? bk.items.map((i) => ({ serviceName: i.serviceName, price: String(i.price) }))
        : [newItem()]
    );
  }

  function setItem(idx, key, value) {
    setItems((arr) =>
      arr.map((it, i) => {
        if (i !== idx) return it;
        const next = { ...it, [key]: value };
        if (key === 'serviceName' && it.price === '') {
          const m = services.find((s) => s.name.toLowerCase() === value.trim().toLowerCase());
          if (m) next.price = String(m.defaultPrice);
        }
        return next;
      })
    );
  }

  const total = sum(items);
  const paidNum = Number(form.paid) || 0;

  async function createBill(e) {
    e.preventDefault();
    setError(''); setSaving(true);
    try {
      await api('/api/revenue/bills', {
        method: 'POST',
        body: { ...form, bookingId: form.bookingId || null, paid: form.paid === '' ? 0 : Number(form.paid), items },
      });
      setViewDate(form.date);
      setForm(emptyForm());
      setItems([newItem()]);
      billFirstField.current?.focus();
      showSuccess('Bill thai gayu');
      refresh();
    } catch (err) {
      setError(err.message);
      showError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function addPayment(e) {
    e.preventDefault();
    setError(''); setPaymentSaving(true);
    try {
      await api(`/api/revenue/bills/${payFor.id}/payments`, {
        method: 'POST',
        body: { amount: Number(payFor.amount), mode: payFor.mode },
      });
      setPayFor({ id: payFor.id, amount: '', mode: 'cash' });
      window.requestAnimationFrame(() => paymentFirstField.current?.focus());
      showSuccess('Payment jama thayu');
      refresh();
    } catch (err) {
      setError(err.message);
      showError(err.message);
    } finally {
      setPaymentSaving(false);
    }
  }

  async function deleteBill(b) {
    if (!window.confirm(b.clientName + ' nu bill delete karvu chhe?')) return;
    setError('');
    try {
      await api('/api/revenue/bills/' + b.id, { method: 'DELETE' });
      refresh();
    } catch (err) {
      setError(err.message);
      showError(err.message);
    }
  }

  async function addExpense(e) {
    e.preventDefault();
    setError(''); setExpenseSaving(true);
    try {
      await api('/api/revenue/expenses', {
        method: 'POST',
        body: { amount: Number(expForm.amount), note: expForm.note, date: viewDate },
      });
      setExpForm({ amount: '', note: '' });
      expenseFirstField.current?.focus();
      showSuccess('Kharch umerayo');
      refresh();
    } catch (err) {
      setError(err.message);
      showError(err.message);
    } finally {
      setExpenseSaving(false);
    }
  }

  async function deleteExpense(x) {
    if (!window.confirm('Aa kharch delete karvo chhe?')) return;
    try {
      await api('/api/revenue/expenses/' + x.id, { method: 'DELETE' });
      refresh();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div>
      <div className="page-head">
        <div>
          <h1>Revenue</h1>
          <p className="muted">{dayTitle(viewDate)}</p>
        </div>
        <input type="date" max={todayStr()} value={viewDate}
          onChange={(e) => e.target.value && setViewDate(e.target.value)} />
      </div>

      {error && <p className="error">{error}</p>}

      <div className="rev-top">
        <Calendar
          month={month}
          onMonth={setMonth}
          selected={viewDate}
          onSelect={setViewDate}
          days={calDays}
          allowFuture={false}
          getDayTitle={(day) => day && day.billCount ? `${day.billCount} bill · ${inr(day.billed)}` : ''}
          renderBadge={(day) => day && (
            <>
              {day.billCount > 0 && <span className="amt">{compact(day.billed)}</span>}
              {day.pending > 0 && <i className="pend" />}
            </>
          )}
          footer={(() => {
            const totals = calDays.reduce((sum, day) => ({
              bills: sum.bills + day.billCount,
              billed: sum.billed + day.billed,
              collected: sum.collected + day.collected,
              expenses: sum.expenses + day.expenses,
            }), { bills: 0, billed: 0, collected: 0, expenses: 0 });
            return (
              <>
                <p className="muted">Rakam = te divas nu bill · <span className="pend-text">●</span> = udhar baki</p>
                <p className="muted">
                  Aa mahino: <strong>{totals.bills}</strong> bill · Bill {inr(totals.billed)} · Jama {inr(totals.collected)} ·
                  Kharch {inr(totals.expenses)}
                </p>
              </>
            );
          })()}
        />

        {summary && (
          <div className="stats">
            <div className="stat">
              <span>Bill ({summary.billCount})</span>
              <strong>{inr(summary.billed)}</strong>
            </div>
            <div className="stat">
              <span>Jama thayu</span>
              <strong>{inr(summary.collected.total)}</strong>
              <small>Cash {inr(summary.collected.cash)} · Card {inr(summary.collected.card)} · Online {inr(summary.collected.online)}</small>
            </div>
            <div className="stat warn">
              <span>Udhar (aa divas na bill ma)</span>
              <strong>{inr(summary.pendingToday)}</strong>
              <small>Kul udhar: {inr(summary.totalPending)}</small>
            </div>
            <div className="stat">
              <span>Kharch</span>
              <strong>{inr(summary.expenses)}</strong>
            </div>
            <div className="stat good">
              <span>Net (jama − kharch)</span>
              <strong>{inr(summary.net)}</strong>
            </div>
          </div>
        )}
      </div>

      <section className="panel">
        <h2>Bills ({bills.length})</h2>
        {bills.length === 0 ? (
          <p className="muted">Aa divas nu koi bill nathi.</p>
        ) : (
          <div className="table-wrap">
            <table className="rtable">
              <thead>
                <tr>
                  <th>Client</th>
                  <th>Staff</th>
                  <th>Services</th>
                  <th className="num">Total</th>
                  <th className="num">Jama</th>
                  <th className="num">Udhar</th>
                  <th className="act">Action</th>
                </tr>
              </thead>
              <tbody>
                {bills.map((b) => (
                  <Fragment key={b.id}>
                    <tr>
                      <td data-label="Client">
                        <strong>{b.clientName}</strong>
                        {b.clientPhone && <div className="muted">{b.clientPhone}</div>}
                      </td>
                      <td data-label="Staff">{b.staffName}</td>
                      <td data-label="Services">{b.items.map((i) => `${i.serviceName} (${inr(i.price)})`).join(', ')}</td>
                      <td className="num" data-label="Total">{inr(b.total)}</td>
                      <td className="num" data-label="Jama">
                        {inr(b.paid)}
                        {b.payments.length > 0 && (
                          <div className="muted">{b.payments.map((p) => `${p.mode} ${inr(p.amount)}`).join(' · ')}</div>
                        )}
                      </td>
                      <td className="num" data-label="Udhar">
                        {b.pending > 0
                          ? <span className="badge warn">{inr(b.pending)}</span>
                          : <span className="badge completed">Pura jama</span>}
                      </td>
                      <td className="act" data-label="Action">
                        {b.pending > 0 && (
                          <button className="ghost small"
                            onClick={() => setPayFor({ id: b.id, amount: String(b.pending), mode: 'cash' })}>
                            Payment umero
                          </button>
                        )}
                        <button className="ghost small danger" onClick={() => deleteBill(b)}>Delete</button>
                      </td>
                    </tr>
                    {payFor && payFor.id === b.id && (
                      <tr className="pay-row">
                        <td colSpan="7" className="nolabel">
                          <form className="pay-form" onSubmit={addPayment}>
                            <input ref={paymentFirstField} type="number" min="1" max={b.pending} value={payFor.amount} placeholder="Rakam ₹"
                              onChange={(e) => setPayFor({ ...payFor, amount: e.target.value })} />
                            <select value={payFor.mode} onChange={(e) => setPayFor({ ...payFor, mode: e.target.value })}>
                              {MODES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                            </select>
                            <button className="small" disabled={paymentSaving}>
                              {paymentSaving ? 'Save thai chhe...' : 'Save'}
                            </button>
                            <button type="button" className="ghost small" disabled={paymentSaving}
                              onClick={() => setPayFor(null)}>Cancel</button>
                          </form>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="panel">
        <h2>Staff-wise</h2>
        {staffRows.length === 0 ? (
          <p className="muted">Aa divas nu koi bill nathi.</p>
        ) : (
          <div className="table-wrap">
            <table className="rtable">
              <thead>
                <tr><th>Staff</th><th className="num">Bill</th><th className="num">Total</th><th>Services</th></tr>
              </thead>
              <tbody>
                {staffRows.map((s) => (
                  <tr key={s.id}>
                    <td data-label="Staff"><strong>{s.name}</strong></td>
                    <td className="num" data-label="Bill">{s.billCount}</td>
                    <td className="num" data-label="Total">{inr(s.total)}</td>
                    <td data-label="Services">{s.services.map((x) => `${x.name} ×${x.count}`).join(', ')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="form-grid">
        <form className="panel" onSubmit={createBill}>
          <h2>Navu bill</h2>

          <div className="fields">
            <div className="field">
              <label>Bill ni date</label>
              <input ref={billFirstField} type="date" max={todayStr()} value={form.date}
                onChange={(e) => set('date', e.target.value)} />
            </div>
            <div className="field">
              <label>Booking pasand karo (optional)</label>
              <select value={form.bookingId} onChange={(e) => pickBooking(e.target.value)}>
                <option value="">Walk-in (booking vagar)</option>
                {unbilled.map((b) => (
                  <option key={b.id} value={b.id}>{b.time} · {b.clientName}</option>
                ))}
              </select>
            </div>
            <div className="field">
              <label>Client nu naam</label>
              <input value={form.clientName} onChange={(e) => set('clientName', e.target.value)} placeholder="e.g. Pooja Shah" />
            </div>
            <div className="field">
              <label>Client no phone (optional)</label>
              <input value={form.clientPhone} onChange={(e) => set('clientPhone', e.target.value)} placeholder="e.g. 9876543210" />
            </div>
            <div className="field full">
              <label>Staff</label>
              <select value={form.staffId} onChange={(e) => set('staffId', e.target.value)}>
                <option value="">Staff pasand karo</option>
                {staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
          </div>

          <div className="field">
            <label>Services ane price</label>
            <datalist id="svc2">{services.map((s) => <option key={s.name} value={s.name} />)}</datalist>
            {items.map((it, idx) => (
              <div className="item-row" key={idx}>
                <input list="svc2" value={it.serviceName} placeholder="Service e.g. Haircut"
                  onChange={(e) => setItem(idx, 'serviceName', e.target.value)} />
                <input type="number" min="0" value={it.price} placeholder="Price ₹"
                  onChange={(e) => setItem(idx, 'price', e.target.value)} />
                {items.length > 1 && (
                  <button type="button" className="ghost small"
                    onClick={() => setItems((a) => a.filter((_, i) => i !== idx))}>✕</button>
                )}
              </div>
            ))}
            <div className="row between">
              <button type="button" className="ghost small" onClick={() => setItems((a) => [...a, newItem()])}>
                + Add service
              </button>
              <strong>Total: {inr(total)}</strong>
            </div>
          </div>

          <div className="fields">
            <div className="field">
              <label>Kitla jama thaya (₹)</label>
              <div className="item-row">
                <input type="number" min="0" value={form.paid} placeholder="e.g. 300"
                  onChange={(e) => set('paid', e.target.value)} />
                <button type="button" className="ghost small" onClick={() => set('paid', String(total))}>Pura paid</button>
              </div>
            </div>
            <div className="field">
              <label>Payment mode</label>
              <select value={form.mode} onChange={(e) => set('mode', e.target.value)}>
                {MODES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </div>
          </div>

          <p className="muted">
            Jama: {inr(paidNum)} · Udhar: <strong>{inr(Math.max(total - paidNum, 0))}</strong>
          </p>

          <button disabled={saving}>{saving ? 'Save thai chhe...' : 'Bill banavo'}</button>
        </form>

        <section className="panel">
          <h2>Roj nu kharch</h2>
          <p className="muted">Aa sirf owner ne dekhashe. {dayTitle(viewDate)} no kharch.</p>
          <form className="exp-form" onSubmit={addExpense}>
            <input ref={expenseFirstField} type="number" min="1" value={expForm.amount} placeholder="Rakam ₹"
              onChange={(e) => setExpForm({ ...expForm, amount: e.target.value })} />
            <input value={expForm.note} placeholder="Shu mate? e.g. Light bill"
              onChange={(e) => setExpForm({ ...expForm, note: e.target.value })} />
            <button className="small" disabled={expenseSaving}>
              {expenseSaving ? 'Save thai chhe...' : 'Add'}
            </button>
          </form>
          {expenses.length === 0 && <p className="muted">Aa divas nu koi kharch nathi.</p>}
          <div>
            {expenses.map((x) => (
              <div className="exp-row" key={x.id}>
                <span>{x.note || 'Kharch'}</span>
                <strong>{inr(x.amount)}</strong>
                <button className="ghost small danger" onClick={() => deleteExpense(x)}>✕</button>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
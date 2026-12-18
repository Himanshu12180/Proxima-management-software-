import { useEffect, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { api } from './api';

const inr = (n) => '₹' + Number(n || 0).toLocaleString('en-IN');

function monthLabel(ym, withYear) {
  const d = new Date(ym + '-01T00:00:00Z');
  return d.toLocaleString('en-IN', {
    month: 'short',
    year: withYear ? '2-digit' : undefined,
    timeZone: 'UTC',
  });
}

function BarChart({ data }) {
  const W = 640, H = 240, padX = 8, padB = 28, padT = 12;
  const max = Math.max(1, ...data.flatMap((d) => [d.revenue, d.expenses]));
  const slot = (W - padX * 2) / data.length;
  const bw = Math.min(26, slot / 2 - 4);
  const y = (v) => padT + (H - padT - padB) * (1 - v / max);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="chart" role="img" aria-label="Revenue ane kharch no chart">
      <line x1="0" x2={W} y1={H - padB} y2={H - padB} className="axis-line" />
      {data.map((d, i) => {
        const cx = padX + slot * i + slot / 2;
        return (
          <g key={d.ym}>
            <rect x={cx - bw - 2} y={y(d.revenue)} width={bw} height={H - padB - y(d.revenue)} rx="4" className="bar-rev">
              <title>{`${d.label}: Jama ${inr(d.revenue)}`}</title>
            </rect>
            <rect x={cx + 2} y={y(d.expenses)} width={bw} height={H - padB - y(d.expenses)} rx="4" className="bar-exp">
              <title>{`${d.label}: Kharch ${inr(d.expenses)}`}</title>
            </rect>
            <text x={cx} y={H - 9} textAnchor="middle" className="axis">{d.label}</text>
          </g>
        );
      })}
    </svg>
  );
}

export default function Dashboard() {
  const { settings } = useOutletContext();
  const [data, setData] = useState(null);
  const [months, setMonths] = useState(6);
  const [chart, setChart] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    api('/api/dashboard').then(setData).catch((e) => setError(e.message));
  }, []);

  useEffect(() => {
    api('/api/dashboard/chart?months=' + months)
      .then((rows) => setChart(rows.map((r) => ({ ...r, label: monthLabel(r.ym, months === 12) }))))
      .catch((e) => setError(e.message));
  }, [months]);

  const totalRev = chart.reduce((t, c) => t + c.revenue, 0);
  const totalExp = chart.reduce((t, c) => t + c.expenses, 0);

  return (
    <div>
      <h1>Welcome, {settings.salonName}</h1>
      {error && <p className="error">{error}</p>}

      {data && (
        <>
          <div className="stats">
            <Link to="/bookings" className="stat link">
              <span>Aaj na bookings</span>
              <strong>{data.bookings.active}</strong>
              <small>Baki {data.bookings.booked} · Pura {data.bookings.completed}</small>
            </Link>
            <Link to="/revenue" className="stat link good">
              <span>Aaj nu revenue (jama)</span>
              <strong>{inr(data.revenue.collected)}</strong>
              <small>Aaj nu bill {inr(data.revenue.billed)}</small>
            </Link>
            <Link to="/staff" className="stat link">
              <span>Staff members</span>
              <strong>{data.staffCount}</strong>
            </Link>
            <Link to={'/bookings?date=' + data.tomorrow} className="stat link">
              <span>Kal nu revenue (apeksha)</span>
              <strong>{inr(data.tomorrowExpected.amount)}</strong>
              <small>{data.tomorrowExpected.count} booking</small>
            </Link>
            <Link to="/revenue" className="stat link">
              <span>Aaj nu kharch</span>
              <strong>{inr(data.expensesToday)}</strong>
            </Link>
            <Link to="/revenue" className="stat link warn">
              <span>Kul udhar</span>
              <strong>{inr(data.totalPending)}</strong>
            </Link>
          </div>

          <h2 style={{ marginTop: 24 }}>Aaj na baki bookings</h2>
          {data.upcoming.length === 0 && <p className="muted">Aaj nu koi baki booking nathi.</p>}
          <div className="panel up-list">
            {data.upcoming.map((u) => (
              <div className="exp-row up-row" key={u.id}>
                <strong>{u.time}</strong>
                <span>{u.clientName}</span>
                <span className="muted">{u.staffName}</span>
              </div>
            ))}
          </div>
        </>
      )}

      <div className="row between" style={{ marginTop: 24 }}>
        <h2>Revenue chart</h2>
        <div className="row">
          <button className={'ghost small tog' + (months === 6 ? ' active' : '')} onClick={() => setMonths(6)}>
            6 mahina
          </button>
          <button className={'ghost small tog' + (months === 12 ? ' active' : '')} onClick={() => setMonths(12)}>
            1 varsh
          </button>
        </div>
      </div>

      <div className="panel">
        {chart.length > 0 && <BarChart data={chart} />}
        <div className="legend">
          <span><i className="dot rev" /> Jama (revenue)</span>
          <span><i className="dot exp" /> Kharch</span>
        </div>
        <p className="muted">
          Kul jama <strong>{inr(totalRev)}</strong> · Kul kharch <strong>{inr(totalExp)}</strong> ·
          Net <strong>{inr(totalRev - totalExp)}</strong>
        </p>
      </div>
    </div>
  );
}
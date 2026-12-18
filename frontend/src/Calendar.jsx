import { useMemo } from 'react';

const WEEK = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const pad = (n) => String(n).padStart(2, '0');

function shiftMonth(ym, delta) {
  const [year, month] = ym.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1 + delta, 1));
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}`;
}

function monthTitle(ym) {
  const [year, month] = ym.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, 1)).toLocaleString('en-IN', {
    month: 'long', year: 'numeric', timeZone: 'UTC',
  });
}

function todayStr() {
  const now = new Date();
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export default function Calendar({
  month,
  onMonth,
  selected,
  onSelect,
  days = [],
  renderBadge,
  allowFuture = false,
  getDayTitle,
  footer,
}) {
  const today = todayStr();
  const [year, monthNumber] = month.split('-').map(Number);
  const lead = new Date(Date.UTC(year, monthNumber - 1, 1)).getUTCDay();
  const count = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  const byDate = useMemo(() => Object.fromEntries(days.map((day) => [day.date, day])), [days]);
  const cells = [];

  for (let i = 0; i < lead; i++) cells.push(null);
  for (let day = 1; day <= count; day++) cells.push(`${month}-${pad(day)}`);

  return (
    <section className="panel">
      <div className="cal-head">
        <button type="button" className="ghost small" aria-label="Previous month"
          onClick={() => onMonth(shiftMonth(month, -1))}>‹</button>
        <h2>{monthTitle(month)}</h2>
        <button type="button" className="ghost small" aria-label="Next month"
          disabled={!allowFuture && month >= today.slice(0, 7)}
          onClick={() => onMonth(shiftMonth(month, 1))}>›</button>
      </div>
      <div className="cal-week">{WEEK.map((day) => <span key={day}>{day}</span>)}</div>
      <div className="cal-grid">
        {cells.map((date, index) => {
          if (!date) return <span key={'blank-' + index} />;
          const day = byDate[date];
          return (
            <button type="button" key={date} disabled={!allowFuture && date > today}
              className={'cal-day' + (date === selected ? ' sel' : '') + (date === today ? ' today' : '')}
              onClick={() => onSelect(date)}
              title={getDayTitle ? getDayTitle(day) : ''}>
              <span className="n">{Number(date.slice(8))}</span>
              {renderBadge && renderBadge(day)}
            </button>
          );
        })}
      </div>
      {footer}
    </section>
  );
}

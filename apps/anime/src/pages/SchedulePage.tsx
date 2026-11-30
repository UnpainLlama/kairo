import { useMemo, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, Clock3 } from "lucide-react";

type DayItem = { key: string; date: Date; short: string; weekday: string; full: string };
function dateKey(date: Date): string {
  return date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0") + "-" + String(date.getDate()).padStart(2, "0");
}
export function SchedulePage() {
  const [weekOffset, setWeekOffset] = useState(0);
  const [filter, setFilter] = useState<"All" | "Sub" | "Dub">("All");
  const [selectedDay, setSelectedDay] = useState(() => dateKey(new Date()));
  const days = useMemo<DayItem[]>(() => {
    const now = new Date();
    const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7) + weekOffset * 7);
    return Array.from({ length: 7 }, (_, index) => {
      const date = new Date(monday);
      date.setDate(monday.getDate() + index);
      return {
        key: dateKey(date), date,
        short: new Intl.DateTimeFormat(undefined, { weekday: "short" }).format(date),
        weekday: new Intl.DateTimeFormat(undefined, { weekday: "long" }).format(date),
        full: new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(date),
      };
    });
  }, [weekOffset]);
  const activeDay = days.find((day) => day.key === selectedDay) ?? days[0];
  const range = days.length
    ? new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(days[0].date) + " – " + new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(days[6].date)
    : "";
  const isCurrentWeek = weekOffset === 0;

  return (
    <main className="anime-content-page anime-content-page--miruro anime-schedule-page">
      <div className="anime-page-heading anime-page-heading--split anime-schedule-heading">
        <div><span><CalendarDays size={13} /> KAIRO AIRING GUIDE</span><h1>Schedule</h1><p>Plan the week and keep track of upcoming episodes.</p></div>
        <div className="anime-schedule-controls">
          <div className="anime-segmented" aria-label="Audio filter">
            {(["All", "Sub", "Dub"] as const).map((value) => <button key={value} className={filter === value ? "is-active" : ""} type="button" aria-pressed={filter === value} onClick={() => setFilter(value)}>{value}</button>)}
          </div>
          <div className="anime-schedule-week">
            <button type="button" aria-label="Previous week" onClick={() => setWeekOffset((value) => value - 1)}><ChevronLeft size={17} /></button>
            <strong>{isCurrentWeek ? "This week" : range}</strong>
            <button type="button" aria-label="Next week" onClick={() => setWeekOffset((value) => value + 1)}><ChevronRight size={17} /></button>
            {!isCurrentWeek && <button className="anime-schedule-today" type="button" onClick={() => { setWeekOffset(0); setSelectedDay(dateKey(new Date())); }}>Today</button>}
          </div>
        </div>
      </div>
      <div className="anime-schedule-layout">
        <nav className="anime-schedule-days" aria-label="Select day">
          {days.map((day) => <button key={day.key} className={activeDay.key === day.key ? "is-active" : ""} type="button" onClick={() => setSelectedDay(day.key)}>
            <span>{day.weekday}</span><strong>{day.full}</strong><small>{day.key === dateKey(new Date()) ? "Today" : day.short}</small>
          </button>)}
        </nav>
        <section className="anime-schedule-events">
          <div className="anime-schedule-period"><span>{activeDay.weekday.toUpperCase()} · {activeDay.full.toUpperCase()}</span><i /></div>
          <section className="anime-schedule-empty">
            <div className="anime-schedule-empty__icon"><Clock3 size={22} /></div>
            <h2>Weekly airing data is not connected yet</h2>
            <p>The Miruro-style schedule layout is ready. Episode times, release groups and sub/dub availability will appear here after an AnimeSchedule provider is connected.</p>
            <div className="anime-schedule-empty__filters"><span>{filter} releases</span><span>{range}</span></div>
          </section>
        </section>
      </div>
    </main>
  );
}

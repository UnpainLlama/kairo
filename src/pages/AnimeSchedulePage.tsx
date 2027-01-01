import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, ChevronLeft, ChevronRight, Clock3, Radio } from 'lucide-react';

type ScheduleEvent = {
  id: string; route: string; title: string; nativeTitle?: string; episodeDate?: string;
  episodeNumber?: number; subtractedEpisodeNumber?: number; episodes?: number; lengthMin?: number;
  airType?: string; status?: string; delayedText?: string; airingStatus?: string;
  coverImage?: string; streams?: Array<{ name?: string; platform?: string }>;
};
type ScheduleResponse = { airType: string; timezone: string; events: ScheduleEvent[] };
type ScheduleDay = { key: string; date: Date; short: string; weekday: string; full: string };

function localTimeZone(): string {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Africa/Kigali'; }
  catch { return 'Africa/Kigali'; }
}
function dateParts(value: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat('en', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(value);
  const get = (type: string) => Number(parts.find(part => part.type === type)?.value ?? 0);
  return { year: get('year'), month: get('month'), day: get('day') };
}
function keyFromParts(parts: { year: number; month: number; day: number }): string {
  return parts.year + '-' + String(parts.month).padStart(2, '0') + '-' + String(parts.day).padStart(2, '0');
}
function keyForInstant(value: string | Date, timeZone: string): string {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isFinite(date.getTime()) ? keyFromParts(dateParts(date, timeZone)) : '';
}
function getWeekDays(weekOffset: number, timeZone: string): ScheduleDay[] {
  const local = dateParts(new Date(), timeZone);
  const today = new Date(Date.UTC(local.year, local.month - 1, local.day, 12));
  const weekday = today.getUTCDay() || 7;
  const monday = new Date(today);
  monday.setUTCDate(today.getUTCDate() - weekday + 1 + weekOffset * 7);
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(monday); date.setUTCDate(monday.getUTCDate() + index);
    const formatted = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), 12));
    return {
      key: keyFromParts({ year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate() }),
      date,
      short: new Intl.DateTimeFormat('en', { weekday: 'short', timeZone: 'UTC' }).format(formatted),
      weekday: new Intl.DateTimeFormat('en', { weekday: 'long', timeZone: 'UTC' }).format(formatted),
      full: new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', timeZone: 'UTC' }).format(formatted),
    };
  });
}
function isoWeek(date: Date): { year: number; week: number } {
  const thursday = new Date(date); const weekday = thursday.getUTCDay() || 7;
  thursday.setUTCDate(thursday.getUTCDate() + 4 - weekday);
  const year = thursday.getUTCFullYear(); const yearStart = new Date(Date.UTC(year, 0, 1));
  const week = Math.ceil((((thursday.getTime() - yearStart.getTime()) / 86_400_000) + 1) / 7);
  return { year, week };
}
function formatTime(value: string | undefined, timeZone: string): string {
  if (!value || !Number.isFinite(new Date(value).getTime())) return 'Time TBA';
  return new Intl.DateTimeFormat(undefined, { timeZone, hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(value));
}
function episodeLabel(event: ScheduleEvent): string {
  if (!event.episodeNumber) return 'Episode TBA';
  if (event.subtractedEpisodeNumber && event.subtractedEpisodeNumber < event.episodeNumber) return 'Episodes ' + event.subtractedEpisodeNumber + '–' + event.episodeNumber;
  return 'Episode ' + event.episodeNumber;
}

export default function AnimeSchedulePage() {
  const timeZone = useMemo(localTimeZone, []);
  const todayKey = keyForInstant(new Date(), timeZone);
  const [weekOffset, setWeekOffset] = useState(0);
  const days = useMemo(() => getWeekDays(weekOffset, timeZone), [weekOffset, timeZone]);
  const [selectedDay, setSelectedDay] = useState(todayKey);
  const [filter, setFilter] = useState<'all' | 'sub' | 'dub'>('all');
  const [events, setEvents] = useState<ScheduleEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const activeDay = days.find(day => day.key === selectedDay) ?? days[0]!;
  const week = isoWeek(days[0]!.date);
  const path = useMemo(() => {
    const params = new URLSearchParams({ year: String(week.year), week: String(week.week), tz: timeZone });
    return '/api/anime/animeschedule/timetables/' + filter + '?' + params.toString();
  }, [filter, timeZone, week.year, week.week]);

  useEffect(() => {
    const controller = new AbortController(); setLoading(true); setError('');
    fetch(path, { credentials: 'same-origin', headers: { Accept: 'application/json' }, cache: 'no-store', signal: controller.signal })
      .then(async response => {
        const payload = await response.json().catch(() => null);
        if (!response.ok || !payload?.success) throw new Error(payload?.error?.message ?? 'The Anime schedule is unavailable.');
        return payload.data as ScheduleResponse;
      }).then(data => { if (!controller.signal.aborted) setEvents(Array.isArray(data?.events) ? data.events : []); })
      .catch(caught => { if (!controller.signal.aborted) setError(caught instanceof Error ? caught.message : 'The Anime schedule is unavailable.'); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [path, retry]);

  useEffect(() => {
    if (!days.some(day => day.key === selectedDay)) setSelectedDay(weekOffset === 0 ? todayKey : days[0]!.key);
  }, [days, selectedDay, todayKey, weekOffset]);

  const activeEvents = events.filter(event => event.episodeDate && keyForInstant(event.episodeDate, timeZone) === activeDay.key)
    .sort((left, right) => new Date(left.episodeDate ?? 0).getTime() - new Date(right.episodeDate ?? 0).getTime());
  const range = days[0]!.full + ' – ' + days[6]!.full;
  const isCurrentWeek = weekOffset === 0;

  return (
    <main className="kairo-schedule-page">
      <header className="kairo-schedule-heading">
        <div><span className="kairo-browse-kicker"><CalendarDays size={13}/> KAIRO AIRING GUIDE</span><h1>Anime Schedule</h1><p>Anime releases shown in your browser's local timezone.</p></div>
        <div className="kairo-schedule-controls">
          <div className="kairo-home-segment" role="group" aria-label="Episode audio">
            {(['all', 'sub', 'dub'] as const).map(value => <button key={value} type="button" aria-pressed={filter === value} className={filter === value ? 'active' : ''} onClick={() => setFilter(value)}>{value.toUpperCase()}</button>)}
          </div>
          <div className="kairo-schedule-week">
            <button type="button" aria-label="Previous week" onClick={() => setWeekOffset(value => value - 1)}><ChevronLeft size={17}/></button>
            <strong>{isCurrentWeek ? 'This week' : range}</strong>
            <button type="button" aria-label="Next week" onClick={() => setWeekOffset(value => value + 1)}><ChevronRight size={17}/></button>
            {!isCurrentWeek && <button type="button" onClick={() => {setWeekOffset(0);setSelectedDay(todayKey);}}>Today</button>}
          </div>
        </div>
      </header>
      <nav className="kairo-schedule-days" aria-label="Select schedule day">
        {days.map(day => <button key={day.key} type="button" className={activeDay.key === day.key ? 'active' : ''} aria-pressed={activeDay.key === day.key} onClick={() => setSelectedDay(day.key)}>
          <span>{day.weekday}</span><strong>{day.full}</strong><small>{day.key === todayKey ? 'Today' : day.short}</small>
        </button>)}
      </nav>
      <section className="kairo-schedule-events" aria-live="polite">
        <div className="kairo-schedule-period"><span>{activeDay.weekday.toUpperCase()} · {activeDay.full.toUpperCase()}</span><i/></div>
        {loading && <div className="kairo-schedule-state" role="status">Loading schedule…</div>}
        {error && <div className="kairo-schedule-state is-error" role="alert"><span>{error}</span><button type="button" onClick={() => setRetry(value => value + 1)}>Retry</button></div>}
        {!loading && !error && activeEvents.length === 0 && <div className="kairo-schedule-state"><Clock3 size={23}/><h2>No releases listed for this day</h2><p>Try another day or switch between All, Sub and Dub.</p></div>}
        {!loading && !error && activeEvents.map(event => <article className="kairo-schedule-event" key={event.id + ':' + event.episodeDate + ':' + event.airType}>
          <div className="kairo-schedule-time"><strong>{formatTime(event.episodeDate, timeZone)}</strong><span>{(event.airType ?? filter).toUpperCase()}</span></div>
          <Link className="kairo-schedule-poster" to={'/title/anime/' + encodeURIComponent(event.route || event.id)}>
            {event.coverImage ? <img src={event.coverImage} alt={event.title + ' poster'} loading="lazy" decoding="async"/> : <span>No poster</span>}
          </Link>
          <div className="kairo-schedule-copy">
            <Link to={'/title/anime/' + encodeURIComponent(event.route || event.id)}><strong>{event.title}</strong></Link>
            {event.nativeTitle && event.nativeTitle !== event.title && <small>{event.nativeTitle}</small>}
            <span>{episodeLabel(event)}{event.episodes ? ' · ' + event.episodes + ' episodes' : ''}{event.lengthMin ? ' · ' + event.lengthMin + ' min' : ''}</span>
            <small>{event.delayedText || event.status || event.airingStatus || 'Scheduled'}</small>
            {event.streams?.length ? <small className="kairo-schedule-streams"><Radio size={11}/> {event.streams.slice(0, 3).map(stream => stream.name || stream.platform).filter(Boolean).join(' · ')}</small> : null}
          </div>
          <Link className="kairo-schedule-details" to={'/title/anime/' + encodeURIComponent(event.route || event.id)}>Details</Link>
        </article>)}
      </section>
      <p className="kairo-schedule-credit">Airing data by <a href="https://animeschedule.net" target="_blank" rel="noreferrer">AnimeSchedule.net</a> · Times displayed in {timeZone}.</p>
    </main>
  );
}

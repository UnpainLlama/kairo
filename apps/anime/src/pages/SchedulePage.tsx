import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { CalendarDays, ChevronLeft, ChevronRight, Clock3, Radio } from "lucide-react";
import { useAnimeData } from "../hooks/useAnimeData";
import { RequestState } from "./StateViews";
import { resolveScheduleTimeZone, useAnimePreferences } from "../lib/preferences";

type DayItem = { key: string; date: Date; short: string; weekday: string; full: string };
type TimetableEvent = {
  id: string;
  route: string;
  title: string;
  nativeTitle?: string;
  episodeDate?: string;
  episodeNumber?: number;
  subtractedEpisodeNumber?: number;
  episodes?: number;
  lengthMin?: number;
  airType?: string;
  status?: string;
  delayedText?: string;
  airingStatus?: string;
  coverImage?: string;
  streams?: Array<{ name?: string; platform?: string }>;
};

type TimetablePayload = { airType: string; timezone: string; events: TimetableEvent[] };

function zonedDateParts(value: Date, timeZone: string): { year: number; month: number; day: number } {
  const parts = new Intl.DateTimeFormat("en", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(value);
  const part = (type: string) => Number(parts.find((item) => item.type === type)?.value);
  return { year: part("year"), month: part("month"), day: part("day") };
}

function dateKey(date: Date, timeZone: string): string {
  const parts = zonedDateParts(date, timeZone);
  return parts.year + "-" + String(parts.month).padStart(2, "0") + "-" + String(parts.day).padStart(2, "0");
}

function getWeekDays(weekOffset: number, timeZone: string): DayItem[] {
  const local = zonedDateParts(new Date(), timeZone);
  const today = new Date(Date.UTC(local.year, local.month - 1, local.day));
  const weekday = today.getUTCDay() || 7;
  const monday = new Date(today);
  monday.setUTCDate(today.getUTCDate() - weekday + 1 + weekOffset * 7);

  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(monday);
    date.setUTCDate(monday.getUTCDate() + index);
    const formatterDate = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), 12));
    return {
      key: dateKey(date, timeZone),
      date,
      short: new Intl.DateTimeFormat("en", { weekday: "short", timeZone: "UTC" }).format(formatterDate),
      weekday: new Intl.DateTimeFormat("en", { weekday: "long", timeZone: "UTC" }).format(formatterDate),
      full: new Intl.DateTimeFormat("en", { month: "short", day: "numeric", timeZone: "UTC" }).format(formatterDate),
    };
  });
}

function isoWeek(date: Date): { year: number; week: number } {
  const thursday = new Date(date);
  const weekday = thursday.getUTCDay() || 7;
  thursday.setUTCDate(thursday.getUTCDate() + 4 - weekday);
  const year = thursday.getUTCFullYear();
  const yearStart = new Date(Date.UTC(year, 0, 1));
  const week = Math.ceil((((thursday.getTime() - yearStart.getTime()) / 86_400_000) + 1) / 7);
  return { year, week };
}

function formatTime(value: string | undefined, timeZone: string): string {
  if (!value) return "Time TBA";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "Time TBA";
  return new Intl.DateTimeFormat("en", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

function episodeLabel(event: TimetableEvent): string {
  if (!event.episodeNumber) return "Episode TBA";
  if (event.subtractedEpisodeNumber && event.subtractedEpisodeNumber < event.episodeNumber) {
    return "Episodes " + event.subtractedEpisodeNumber + "–" + event.episodeNumber;
  }
  return "Episode " + event.episodeNumber;
}

export function SchedulePage() {
  const preferences = useAnimePreferences();
  const timeZone = resolveScheduleTimeZone(preferences.scheduleTimeZone);
  const [weekOffset, setWeekOffset] = useState(0);
  const [filter, setFilter] = useState<"All" | "Sub" | "Dub">("All");
  const todayKey = dateKey(new Date(), timeZone);
  const [selectedDay, setSelectedDay] = useState(todayKey);
  useEffect(() => setSelectedDay(todayKey), [todayKey]);
  const days = useMemo(() => getWeekDays(weekOffset, timeZone), [weekOffset, timeZone]);
  const activeDay = days.find((day) => day.key === selectedDay) ?? days[0]!;
  const week = isoWeek(days[0]!.date);
  const path = useMemo(() => {
    const airType = filter === "All" ? "all" : filter.toLowerCase();
    const query = new URLSearchParams({
      year: String(week.year),
      week: String(week.week),
      tz: timeZone,
    });
    return "/animeschedule/timetables/" + airType + "?" + query.toString();
  }, [filter, week.year, week.week, timeZone]);
  const request = useAnimeData<TimetablePayload>(path);
  const events = request.data?.events ?? [];
  const activeEvents = events.filter((event) => {
    if (!event.episodeDate) return false;
    const date = new Date(event.episodeDate);
    return Number.isFinite(date.getTime()) && dateKey(date, timeZone) === activeDay.key;
  }).sort((left, right) => new Date(left.episodeDate ?? 0).getTime() - new Date(right.episodeDate ?? 0).getTime());

  const range = days[0]!.full + " – " + days[6]!.full;
  const isCurrentWeek = weekOffset === 0;

  return (
    <main className="anime-content-page anime-content-page--miruro anime-schedule-page">
      <div className="anime-page-heading anime-page-heading--split anime-schedule-heading">
        <div><span><CalendarDays size={13} /> KAIRO AIRING GUIDE</span><h1>Schedule</h1><p>Weekly Japanese anime releases, shown in your selected time zone.</p></div>
        <div className="anime-schedule-controls">
          <div className="anime-segmented" aria-label="Audio filter">
            {(["All", "Sub", "Dub"] as const).map((value) => <button key={value} className={filter === value ? "is-active" : ""} type="button" aria-pressed={filter === value} onClick={() => setFilter(value)}>{value}</button>)}
          </div>
          <div className="anime-schedule-week">
            <button type="button" aria-label="Previous week" onClick={() => setWeekOffset((value) => value - 1)}><ChevronLeft size={17} /></button>
            <strong>{isCurrentWeek ? "This week" : range}</strong>
            <button type="button" aria-label="Next week" onClick={() => setWeekOffset((value) => value + 1)}><ChevronRight size={17} /></button>
            {!isCurrentWeek && <button className="anime-schedule-today" type="button" onClick={() => { setWeekOffset(0); setSelectedDay(todayKey); }}>Today</button>}
          </div>
        </div>
      </div>

      <div className="anime-schedule-layout">
        <nav className="anime-schedule-days" aria-label="Select day">
          {days.map((day) => <button key={day.key} className={activeDay.key === day.key ? "is-active" : ""} type="button" onClick={() => setSelectedDay(day.key)}>
            <span>{day.weekday}</span><strong>{day.full}</strong><small>{day.key === todayKey ? "Today" : day.short}</small>
          </button>)}
        </nav>

        <section className="anime-schedule-events">
          <div className="anime-schedule-period"><span>{activeDay.weekday.toUpperCase()} · {activeDay.full.toUpperCase()}</span><i /></div>
          <RequestState loading={request.loading} error={request.error} />
          {!request.loading && !request.error && activeEvents.length === 0 && <section className="anime-schedule-empty">
            <div className="anime-schedule-empty__icon"><Clock3 size={22} /></div>
            <h2>No releases listed for this day</h2>
            <p>AnimeSchedule has no matching releases for this day and audio filter. Try another day or switch between All, Sub and Dub.</p>
            <div className="anime-schedule-empty__filters"><span>{filter} releases</span><span>{range}</span><span>{timeZone}</span></div>
          </section>}

          {activeEvents.map((event) => (
            <article className="anime-schedule-event" key={event.id + "-" + event.episodeDate + "-" + event.airType}>
              <div className="anime-schedule-event__time">
                <strong>{formatTime(event.episodeDate, timeZone)}</strong>
                <span>{(event.airType ?? filter).toUpperCase()}</span>
              </div>
              <Link className="anime-schedule-event__poster" to={"/" + encodeURIComponent(event.route || event.id)}>
                {event.coverImage ? <img src={event.coverImage} alt={event.title + " poster"} loading="lazy" decoding="async" /> : <span>No poster</span>}
              </Link>
              <div className="anime-schedule-event__copy">
                <Link to={"/" + encodeURIComponent(event.route || event.id)}><strong>{event.title}</strong></Link>
                {event.nativeTitle && event.nativeTitle !== event.title && <small className="anime-schedule-event__native">{event.nativeTitle}</small>}
                <span>{episodeLabel(event)}{event.episodes ? " · " + event.episodes + " episodes" : ""}{event.lengthMin ? " · " + event.lengthMin + " min" : ""}</span>
                <small>{event.delayedText || event.status || event.airingStatus || "Scheduled"}</small>
                {event.streams && event.streams.length > 0 && <small className="anime-schedule-event__streams"><Radio size={11} /> {event.streams.slice(0, 3).map((stream) => stream.name || stream.platform).filter(Boolean).join(" · ")}</small>}
              </div>
              <Link className="anime-schedule-event__details" to={"/" + encodeURIComponent(event.route || event.id)}>Details</Link>
            </article>
          ))}
        </section>
      </div>
      <p className="anime-schedule-credit">Airing times are supplied by <a href="https://animeschedule.net" target="_blank" rel="noreferrer">AnimeSchedule.net</a> and displayed in {timeZone}.</p>
    </main>
  );
}

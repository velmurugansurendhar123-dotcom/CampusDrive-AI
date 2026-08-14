import React, { useMemo, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { calendarService, CalendarEventItem } from '../services/api';
import { useAuth } from '../context/AuthContext';
import {
  Calendar as CalendarIcon, ChevronLeft, ChevronRight, Plus, X, Trash2, RefreshCw,
} from 'lucide-react';

/**
 * Placement Calendar — month view.
 * Auto-shows every drive's registration deadline + drive day,
 * merged with custom events (talks, tests, results) staff can add.
 */

const TYPE_STYLES: Record<string, { dot: string; pill: string; label: string }> = {
  deadline: { dot: 'bg-rose-500', pill: 'bg-rose-50 text-rose-700 dark:bg-rose-950/30 dark:text-rose-400', label: 'Deadline' },
  drive: { dot: 'bg-indigo-500', pill: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/30 dark:text-indigo-400', label: 'Drive Day' },
  talk: { dot: 'bg-cyan-500', pill: 'bg-cyan-50 text-cyan-700 dark:bg-cyan-950/30 dark:text-cyan-400', label: 'PPT / Talk' },
  test: { dot: 'bg-amber-500', pill: 'bg-amber-50 text-amber-700 dark:bg-amber-950/30 dark:text-amber-400', label: 'Test' },
  results: { dot: 'bg-emerald-500', pill: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-400', label: 'Results' },
  other: { dot: 'bg-slate-400', pill: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300', label: 'Event' },
};

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const PlacementCalendar: React.FC = () => {
  const { user } = useAuth();
  const isStaff = user?.role === 'Admin' || user?.role === 'Coordinator';
  const queryClient = useQueryClient();

  const today = new Date();
  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth() + 1); // 1-12
  const [selectedDay, setSelectedDay] = useState<number | null>(today.getDate());

  const [showAdd, setShowAdd] = useState(false);
  const [neTitle, setNeTitle] = useState('');
  const [neType, setNeType] = useState('talk');
  const [neDate, setNeDate] = useState('');
  const [neTime, setNeTime] = useState('10:00');
  const [neDesc, setNeDesc] = useState('');
  const [neError, setNeError] = useState('');

  const { data: events = [], isLoading } = useQuery({
    queryKey: ['calendar', year, month],
    queryFn: () => calendarService.getEvents(year, month),
  });

  const createEvent = useMutation({
    mutationFn: () =>
      calendarService.createEvent({
        title: neTitle,
        description: neDesc || undefined,
        event_type: neType,
        start_at: `${neDate}T${neTime}:00`,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['calendar', year, month] });
      setShowAdd(false);
      setNeTitle(''); setNeDesc(''); setNeError('');
    },
    onError: (err: any) => {
      const detail = err?.response?.data?.detail;
      setNeError(typeof detail === 'string' ? detail : 'Failed to create event.');
    },
  });

  const deleteEvent = useMutation({
    mutationFn: (id: string) => calendarService.deleteEvent(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['calendar', year, month] }),
  });

  const eventsByDay = useMemo(() => {
    const map = new Map<number, CalendarEventItem[]>();
    for (const e of events) {
      const day = new Date(e.start_at).getDate();
      if (!map.has(day)) map.set(day, []);
      map.get(day)!.push(e);
    }
    return map;
  }, [events]);

  const firstWeekday = new Date(year, month - 1, 1).getDay();
  const daysInMonth = new Date(year, month, 0).getDate();
  const cells: (number | null)[] = [
    ...Array(firstWeekday).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  const goMonth = (delta: number) => {
    let m = month + delta;
    let y = year;
    if (m < 1) { m = 12; y -= 1; }
    if (m > 12) { m = 1; y += 1; }
    setMonth(m); setYear(y); setSelectedDay(null);
  };

  const isToday = (day: number) =>
    day === today.getDate() && month === today.getMonth() + 1 && year === today.getFullYear();

  const selectedEvents = selectedDay ? (eventsByDay.get(selectedDay) ?? []) : [];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center">
            <CalendarIcon className="w-5 h-5 mr-2 text-indigo-500" /> Placement Calendar
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Drive deadlines and days are added automatically; staff can add talks, tests, and more.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => goMonth(-1)} className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
            <ChevronLeft className="w-4 h-4 text-slate-500" />
          </button>
          <span className="text-sm font-bold text-slate-900 dark:text-white w-40 text-center">
            {MONTHS[month - 1]} {year}
          </span>
          <button onClick={() => goMonth(1)} className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
            <ChevronRight className="w-4 h-4 text-slate-500" />
          </button>
          {isStaff && (
            <button
              onClick={() => { setShowAdd(true); setNeError(''); setNeDate(`${year}-${String(month).padStart(2, '0')}-${String(selectedDay ?? 1).padStart(2, '0')}`); }}
              className="flex items-center px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold shadow-md cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 mr-1.5" /> Add Event
            </button>
          )}
        </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap gap-3">
        {Object.entries(TYPE_STYLES).map(([k, s]) => (
          <span key={k} className="flex items-center text-[10px] font-semibold text-slate-500 dark:text-slate-400">
            <span className={`w-2 h-2 rounded-full mr-1.5 ${s.dot}`} /> {s.label}
          </span>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Month grid */}
        <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
          <div className="grid grid-cols-7 mb-2">
            {WEEKDAYS.map((d) => (
              <span key={d} className="text-center text-[10px] font-bold text-slate-400 uppercase tracking-wider py-1">{d}</span>
            ))}
          </div>
          {isLoading ? (
            <div className="p-16 text-center text-xs text-slate-400">Loading calendar…</div>
          ) : (
            <div className="grid grid-cols-7 gap-1">
              {cells.map((day, i) =>
                day === null ? (
                  <div key={`e-${i}`} />
                ) : (
                  <button
                    key={day}
                    onClick={() => setSelectedDay(day)}
                    className={`min-h-16 p-1.5 rounded-xl border text-left transition-all cursor-pointer ${
                      selectedDay === day
                        ? 'border-indigo-500 ring-2 ring-indigo-500/20'
                        : 'border-slate-100 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                    } ${isToday(day) ? 'bg-indigo-50/60 dark:bg-indigo-950/20' : 'bg-white dark:bg-slate-900'}`}
                  >
                    <span className={`text-[11px] font-bold ${isToday(day) ? 'text-indigo-600' : 'text-slate-600 dark:text-slate-400'}`}>
                      {day}
                    </span>
                    <div className="flex flex-wrap gap-0.5 mt-1">
                      {(eventsByDay.get(day) ?? []).slice(0, 4).map((e) => (
                        <span key={e.id} title={e.title}
                          className={`w-1.5 h-1.5 rounded-full ${TYPE_STYLES[e.event_type]?.dot ?? 'bg-slate-400'}`} />
                      ))}
                      {(eventsByDay.get(day)?.length ?? 0) > 4 && (
                        <span className="text-[8px] text-slate-400 font-bold">+{eventsByDay.get(day)!.length - 4}</span>
                      )}
                    </div>
                  </button>
                )
              )}
            </div>
          )}
        </div>

        {/* Day details */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-3">
            {selectedDay ? `${selectedDay} ${MONTHS[month - 1]} ${year}` : 'Select a day'}
          </h3>
          {selectedEvents.length === 0 ? (
            <p className="text-xs text-slate-400 py-4 text-center">No events on this day.</p>
          ) : (
            <div className="space-y-2">
              {selectedEvents.map((e) => (
                <div key={e.id} className="p-3 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className={`inline-block px-2 py-0.5 rounded-md text-[9px] font-bold mb-1 ${TYPE_STYLES[e.event_type]?.pill ?? ''}`}>
                        {TYPE_STYLES[e.event_type]?.label ?? e.event_type}
                      </span>
                      <p className="text-xs font-bold text-slate-800 dark:text-white leading-snug">{e.title}</p>
                      {e.description && <p className="text-[10px] text-slate-500 mt-0.5">{e.description}</p>}
                      <p className="text-[10px] text-slate-400 mt-1">
                        {new Date(e.start_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </p>
                    </div>
                    {isStaff && e.custom && (
                      <button
                        onClick={() => deleteEvent.mutate(e.id)}
                        className="p-1 text-slate-300 hover:text-rose-500 cursor-pointer shrink-0"
                        title="Delete event"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Add Event modal */}
      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center">
                <Plus className="w-4.5 h-4.5 mr-2 text-indigo-500" /> Add Calendar Event
              </h3>
              <button onClick={() => setShowAdd(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="w-4.5 h-4.5" />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setNeError('');
                if (!neTitle || !neDate) { setNeError('Title and date are required.'); return; }
                createEvent.mutate();
              }}
              className="space-y-3"
            >
              {neError && (
                <div className="p-2.5 bg-rose-50 dark:bg-rose-950/20 border border-rose-100 dark:border-rose-900/30 rounded-lg text-[11px] text-rose-600 font-medium">
                  {neError}
                </div>
              )}
              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Title</label>
                <input value={neTitle} onChange={(e) => setNeTitle(e.target.value)}
                  placeholder="e.g. TCS Pre-Placement Talk"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-xs text-slate-900 dark:text-white" />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Type</label>
                  <select value={neType} onChange={(e) => setNeType(e.target.value)}
                    className="w-full px-2 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-xs text-slate-900 dark:text-white">
                    <option value="talk">PPT / Talk</option>
                    <option value="test">Test</option>
                    <option value="results">Results</option>
                    <option value="other">Other</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Date</label>
                  <input type="date" value={neDate} onChange={(e) => setNeDate(e.target.value)}
                    className="w-full px-2 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-xs text-slate-900 dark:text-white" />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Time</label>
                  <input type="time" value={neTime} onChange={(e) => setNeTime(e.target.value)}
                    className="w-full px-2 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-xs text-slate-900 dark:text-white" />
                </div>
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Description (optional)</label>
                <input value={neDesc} onChange={(e) => setNeDesc(e.target.value)}
                  placeholder="e.g. Main auditorium, attendance mandatory"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-xs text-slate-900 dark:text-white" />
              </div>
              <button
                type="submit"
                disabled={createEvent.isPending}
                className="w-full flex items-center justify-center py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold shadow-md disabled:opacity-60 cursor-pointer"
              >
                {createEvent.isPending ? <RefreshCw className="w-4 h-4 mr-2 animate-spin" /> : <Plus className="w-4 h-4 mr-2" />}
                Add to Calendar
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
export default PlacementCalendar;

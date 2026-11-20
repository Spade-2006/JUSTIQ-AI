import React, { useState, useEffect, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  FileText,
  Calendar,
  Upload,
  Plus,
  ArrowRight,
  Clock,
  ExternalLink,
  Inbox,
  Sparkles,
  Briefcase,
  HelpCircle,
  ChevronLeft,
  ChevronRight,
  AlertCircle,
} from 'lucide-react';
import { fetchDashboardMetrics } from '../services/dataStorage';
import { StatusBadge } from '../components/StatusBadge';

export function Dashboard() {
  const navigate = useNavigate();
  const [metrics, setMetrics] = useState({
    stats: { totalJudgments: 0, activeCases: 0, upcomingHearings: 0, completedSummaries: 0 },
    recentJudgments: [],
    upcomingHearingsList: [],
  });
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  // Compact calendar interactive state
  const [currentMonthDate, setCurrentMonthDate] = useState(() => new Date());
  const [selectedDate, setSelectedDate] = useState(null);

  useEffect(() => {
    let mounted = true;
    fetchDashboardMetrics()
      .then((data) => {
        if (mounted) {
          setMetrics(data);
          setIsLoading(false);
        }
      })
      .catch((err) => {
        console.error('Error fetching dashboard stats:', err);
        if (mounted) {
          setError(err.message || 'Failed to load dashboard metrics.');
          setIsLoading(false);
        }
      });
    return () => {
      mounted = false;
    };
  }, []);

  const { stats, recentJudgments, upcomingHearingsList } = metrics;
  const isWorkspaceEmpty = !isLoading && stats.totalJudgments === 0 && stats.activeCases === 0;

  // Calendar calculations
  const year = currentMonthDate.getFullYear();
  const month = currentMonthDate.getMonth();
  const monthName = currentMonthDate.toLocaleString('default', { month: 'long', year: 'numeric' });
  const firstDayIndex = new Date(year, month, 1).getDay();
  const totalDays = new Date(year, month + 1, 0).getDate();

  const hearingDatesSet = useMemo(() => {
    const set = new Set();
    (upcomingHearingsList || []).forEach((h) => {
      if (h.date) set.add(h.date);
    });
    return set;
  }, [upcomingHearingsList]);

  const todayStr = useMemo(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  }, []);

  const handlePrevMonth = () => {
    setCurrentMonthDate(new Date(year, month - 1, 1));
  };
  const handleNextMonth = () => {
    setCurrentMonthDate(new Date(year, month + 1, 1));
  };
  const handleToday = () => {
    const now = new Date();
    setCurrentMonthDate(new Date(now.getFullYear(), now.getMonth(), 1));
    setSelectedDate(todayStr);
  };

  const displayedHearings = useMemo(() => {
    if (!selectedDate) return upcomingHearingsList;
    return (upcomingHearingsList || []).filter((h) => h.date === selectedDate);
  }, [selectedDate, upcomingHearingsList]);

  return (
    <div className="space-y-6">
      {/* Editorial Header */}
      <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-4 pb-4 border-b border-[#DEDAD0]">
        <div>
          <h2 className="font-editorial text-2xl sm:text-3xl font-bold text-[#252A29] tracking-tight">
            Chambers Overview
          </h2>
          <p className="text-xs sm:text-sm text-[#747A62] mt-0.5 font-serif italic">
            District court litigation docket, indexed trial judgments, and courtroom cause list schedules.
          </p>
        </div>

        <div className="flex items-center space-x-2.5">
          <Link
            to="/cases/new"
            className="inline-flex items-center px-3.5 py-1.5 text-xs font-semibold rounded-[6px] border border-[#DEDAD0] bg-[#FFFFFF] hover:bg-[#F4F2EC] text-[#252A29] shadow-2xs transition-colors"
          >
            <Plus className="w-3.5 h-3.5 mr-1.5 text-[#A48658]" />
            New Case
          </Link>
          <Link
            to="/judgments/upload"
            className="inline-flex items-center px-3.5 py-1.5 text-xs font-semibold rounded-[6px] bg-[#252A29] text-[#FFFFFF] hover:bg-[#323837] shadow-sm transition-all hover:-translate-y-0.5"
          >
            <Upload className="w-3.5 h-3.5 mr-1.5 text-[#A48658]" />
            Upload Judgment
          </Link>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-[6px] bg-[#713F42]/10 border border-[#713F42]/30 text-[#713F42] flex items-center space-x-2 text-xs">
          <AlertCircle className="w-4 h-4 text-[#713F42] shrink-0" />
          <p className="font-medium">{error}</p>
        </div>
      )}

      {/* Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Metric 1: Total Judgments */}
        <div className="bg-[#FFFFFF] p-5 rounded-[8px] border border-[#DEDAD0] shadow-2xs flex flex-col justify-between hover:border-[#A48658]/50 transition-colors">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#747A62]">
              Indexed Judgments
            </span>
            <div className="w-8 h-8 rounded-[6px] bg-[#F4F2EC] border border-[#DEDAD0] flex items-center justify-center text-[#252A29]">
              <FileText className="w-4 h-4 text-[#747A62]" />
            </div>
          </div>
          <div className="mt-4 flex items-baseline justify-between">
            <span className="text-3xl font-bold text-[#252A29] tracking-tight">
              {stats.totalJudgments}
            </span>
            <Link
              to="/judgments"
              className="text-xs text-[#A48658] font-medium hover:underline flex items-center"
            >
              Library <ArrowRight className="w-3.5 h-3.5 ml-1" />
            </Link>
          </div>
        </div>

        {/* Metric 2: Active Cases */}
        <div className="bg-[#FFFFFF] p-5 rounded-[8px] border border-[#DEDAD0] shadow-2xs flex flex-col justify-between hover:border-[#A48658]/50 transition-colors">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#747A62]">
              Active Dockets
            </span>
            <div className="w-8 h-8 rounded-[6px] bg-[#F4F2EC] border border-[#DEDAD0] flex items-center justify-center text-[#252A29]">
              <Briefcase className="w-4 h-4 text-[#747A62]" />
            </div>
          </div>
          <div className="mt-4 flex items-baseline justify-between">
            <span className="text-3xl font-bold text-[#252A29] tracking-tight">
              {stats.activeCases}
            </span>
            <Link
              to="/cases"
              className="text-xs text-[#A48658] font-medium hover:underline flex items-center"
            >
              View docket <ArrowRight className="w-3.5 h-3.5 ml-1" />
            </Link>
          </div>
        </div>

        {/* Metric 3: Upcoming Hearings */}
        <div className="bg-[#FFFFFF] p-5 rounded-[8px] border border-[#DEDAD0] shadow-2xs flex flex-col justify-between hover:border-[#713F42]/50 transition-colors">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#747A62]">
              Upcoming Hearings
            </span>
            <div className="w-8 h-8 rounded-[6px] bg-[#713F42]/10 border border-[#713F42]/25 flex items-center justify-center text-[#713F42]">
              <Calendar className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-4 flex items-baseline justify-between">
            <span className="text-3xl font-bold text-[#713F42] tracking-tight">
              {stats.upcomingHearings}
            </span>
            <Link
              to="/hearings"
              className="text-xs text-[#713F42] font-semibold hover:underline flex items-center"
            >
              Cause list <ArrowRight className="w-3 h-3 ml-1" />
            </Link>
          </div>
        </div>

        {/* Metric 4: AI Summaries */}
        <div className="bg-[#FFFFFF] p-5 rounded-[8px] border border-[#DEDAD0] shadow-2xs flex flex-col justify-between hover:border-[#A48658]/50 transition-colors">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#747A62]">
              AI Summaries
            </span>
            <div className="w-8 h-8 rounded-[6px] bg-[#A48658]/15 border border-[#A48658]/35 flex items-center justify-center text-[#A48658]">
              <Sparkles className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-4 flex items-baseline justify-between">
            <span className="text-3xl font-bold text-[#252A29] tracking-tight">
              {stats.completedSummaries}
            </span>
            <span className="text-xs text-[#747A62] font-medium">
              processed
            </span>
          </div>
        </div>
      </div>

      {/* Getting Started Guide when Workspace has no records */}
      {isWorkspaceEmpty && (
        <div className="bg-[#FFFFFF] rounded-[8px] border border-[#DEDAD0] p-6 shadow-2xs space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-[#DEDAD0]">
            <div className="flex items-center space-x-2.5">
              <HelpCircle className="w-5 h-5 text-[#A48658]" />
              <h3 className="font-editorial text-base font-bold text-[#252A29]">
                Getting Started with JUSTIQ Chambers
              </h3>
            </div>
            <span className="text-xs text-[#747A62]">Initial Setup Guide</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-4 bg-[#F4F2EC]/60 rounded-[6px] border border-[#DEDAD0] space-y-2">
              <span className="w-6 h-6 rounded-full bg-[#252A29] text-[#FFFFFF] text-xs font-semibold flex items-center justify-center">1</span>
              <h4 className="text-xs font-bold text-[#252A29]">Upload a Judgment</h4>
              <p className="text-[11px] text-[#747A62] leading-relaxed">
                Add court orders or law reports in PDF format to extract legal propositions and citations.
              </p>
              <Link to="/judgments/upload" className="inline-block text-xs font-semibold text-[#A48658] hover:underline pt-1">
                Upload now &rarr;
              </Link>
            </div>

            <div className="p-4 bg-[#F4F2EC]/60 rounded-[6px] border border-[#DEDAD0] space-y-2">
              <span className="w-6 h-6 rounded-full bg-[#252A29] text-[#FFFFFF] text-xs font-semibold flex items-center justify-center">2</span>
              <h4 className="text-xs font-bold text-[#252A29]">Register a Case File</h4>
              <p className="text-[11px] text-[#747A62] leading-relaxed">
                Create representation briefs with petitioner, respondent, court hall, and matter details.
              </p>
              <Link to="/cases/new" className="inline-block text-xs font-semibold text-[#A48658] hover:underline pt-1">
                Add case &rarr;
              </Link>
            </div>

            <div className="p-4 bg-[#F4F2EC]/60 rounded-[6px] border border-[#DEDAD0] space-y-2">
              <span className="w-6 h-6 rounded-full bg-[#252A29] text-[#FFFFFF] text-xs font-semibold flex items-center justify-center">3</span>
              <h4 className="text-xs font-bold text-[#252A29]">Schedule Hearings</h4>
              <p className="text-[11px] text-[#747A62] leading-relaxed">
                Log cause list dates, appearance venues, and preparation directions to track next steps.
              </p>
              <Link to="/hearings/new" className="inline-block text-xs font-semibold text-[#A48658] hover:underline pt-1">
                Schedule hearing &rarr;
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* Balanced Two-Column Section */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column (2 Cols): Recent Judgments */}
        <div className="lg:col-span-2 bg-[#FFFFFF] rounded-[8px] border border-[#DEDAD0] shadow-2xs flex flex-col">
          <div className="px-5 py-3.5 border-b border-[#DEDAD0] flex items-center justify-between bg-[#F4F2EC]/50">
            <div className="flex items-center space-x-2.5">
              <FileText className="w-4 h-4 text-[#A48658]" />
              <h3 className="font-editorial text-sm font-bold text-[#252A29] uppercase tracking-wide">
                Recent Judgment Filings
              </h3>
            </div>
            {recentJudgments.length > 0 && (
              <Link
                to="/judgments"
                className="text-xs text-[#A48658] hover:text-[#252A29] flex items-center font-medium transition-colors"
              >
                All Judgments <ArrowRight className="w-3.5 h-3.5 ml-1" />
              </Link>
            )}
          </div>

          <div className="flex-1 overflow-x-auto">
            {recentJudgments.length === 0 ? (
              <div className="p-8 text-center space-y-2.5">
                <Inbox className="w-8 h-8 text-[#747A62] mx-auto opacity-70" />
                <p className="text-xs font-semibold text-[#252A29]">No judgments uploaded yet</p>
                <p className="text-[11px] text-[#747A62] max-w-sm mx-auto">
                  Upload court copies to index legal issues, ratio decidendi, and precedent citations.
                </p>
                <Link
                  to="/judgments/upload"
                  className="inline-flex items-center px-3.5 py-1.5 text-xs font-semibold rounded-[6px] bg-[#252A29] text-[#FFFFFF] hover:bg-[#323837] shadow-xs"
                >
                  <Upload className="w-3.5 h-3.5 mr-1.5 text-[#A48658]" />
                  Upload Judgment
                </Link>
              </div>
            ) : (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#DEDAD0] bg-[#F4F2EC]/75 text-[11px] uppercase tracking-wider text-[#747A62]">
                    <th className="py-2.5 px-4 font-semibold">Case Title & Citation</th>
                    <th className="py-2.5 px-4 font-semibold">Court</th>
                    <th className="py-2.5 px-4 font-semibold">Date</th>
                    <th className="py-2.5 px-4 font-semibold">Status</th>
                    <th className="py-2.5 px-4 text-right font-semibold">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DEDAD0] text-xs">
                  {recentJudgments.map((item) => (
                    <tr
                      key={item.id}
                      className="hover:bg-[#F4F2EC]/60 transition-colors cursor-pointer group"
                      onClick={() => navigate(`/judgments/${item.id}`)}
                    >
                      <td className="py-3 px-4">
                        <p className="font-semibold text-[#252A29] group-hover:text-[#A48658] transition-colors line-clamp-1">
                          {item.title}
                        </p>
                        <p className="text-[11px] text-[#A48658] mt-0.5">
                          {item.citation}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-[#252A29] font-medium">
                        {item.court}
                      </td>
                      <td className="py-3 px-4 text-[11px] text-[#747A62] whitespace-nowrap">
                        {item.judgmentDate}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <StatusBadge status={item.status} />
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <Link
                          to={`/judgments/${item.id}`}
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex items-center px-2 py-1 text-xs font-medium rounded-[4px] border border-[#DEDAD0] bg-[#FFFFFF] hover:bg-[#F4F2EC] hover:border-[#A48658] text-[#252A29] transition-all"
                        >
                          View <ExternalLink className="w-3 h-3 ml-1 text-[#747A62]" />
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

        {/* Right Column (1 Col): Interactive Calendar & Upcoming Hearings */}
        <div className="bg-[#FFFFFF] rounded-[8px] border border-[#DEDAD0] shadow-2xs flex flex-col">
          <div className="px-5 py-3.5 border-b border-[#DEDAD0] flex items-center justify-between bg-[#F4F2EC]/50">
            <div className="flex items-center space-x-2.5">
              <Calendar className="w-4 h-4 text-[#713F42]" />
              <h3 className="font-editorial text-sm font-bold text-[#252A29] uppercase tracking-wide">
                Hearing Schedule & Calendar
              </h3>
            </div>
            <Link
              to="/hearings"
              className="text-xs text-[#713F42] hover:text-[#252A29] font-medium"
            >
              All Listings
            </Link>
          </div>

          {/* Interactive Compact Calendar Widget */}
          <div className="p-3 bg-[#F4F2EC]/40 border-b border-[#DEDAD0]">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold text-[#252A29] font-editorial">{monthName}</span>
              <div className="flex items-center space-x-1">
                <button
                  type="button"
                  onClick={handleToday}
                  className="text-[10px] px-1.5 py-0.5 rounded border border-[#DEDAD0] bg-[#FFFFFF] text-[#252A29] hover:bg-[#F4F2EC] transition-colors"
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={handlePrevMonth}
                  className="p-1 rounded border border-[#DEDAD0] bg-[#FFFFFF] hover:bg-[#F4F2EC] text-[#252A29] transition-colors"
                  title="Previous month"
                >
                  <ChevronLeft className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={handleNextMonth}
                  className="p-1 rounded border border-[#DEDAD0] bg-[#FFFFFF] hover:bg-[#F4F2EC] text-[#252A29] transition-colors"
                  title="Next month"
                >
                  <ChevronRight className="w-3 h-3" />
                </button>
              </div>
            </div>

            {/* Day headers */}
            <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-mono text-[#747A62] mb-1">
              <span>Su</span><span>Mo</span><span>Tu</span><span>We</span><span>Th</span><span>Fr</span><span>Sa</span>
            </div>

            {/* Calendar Days */}
            <div className="grid grid-cols-7 gap-1 text-center text-xs">
              {Array.from({ length: firstDayIndex }).map((_, i) => (
                <div key={`empty-${i}`} className="h-6" />
              ))}
              {Array.from({ length: totalDays }).map((_, i) => {
                const dayNum = i + 1;
                const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
                const isToday = dateStr === todayStr;
                const isSelected = dateStr === selectedDate;
                const hasHearing = hearingDatesSet.has(dateStr);

                return (
                  <button
                    key={`day-${dayNum}`}
                    type="button"
                    onClick={() => setSelectedDate(isSelected ? null : dateStr)}
                    className={`h-6 rounded text-[11px] font-medium flex flex-col items-center justify-center relative transition-colors ${
                      isSelected
                        ? 'bg-[#252A29] text-[#FFFFFF]'
                        : isToday
                        ? 'bg-[#A48658]/20 text-[#252A29] font-bold border border-[#A48658]/50'
                        : 'hover:bg-[#FFFFFF] text-[#252A29]'
                    }`}
                  >
                    <span>{dayNum}</span>
                    {hasHearing && (
                      <span
                        className={`w-1 h-1 rounded-full absolute bottom-0.5 ${
                          isSelected ? 'bg-[#FFFFFF]' : 'bg-[#713F42]'
                        }`}
                      />
                    )}
                  </button>
                );
              })}
            </div>
            {selectedDate && (
              <div className="mt-2 flex items-center justify-between text-[11px] text-[#747A62] pt-1.5 border-t border-[#DEDAD0]">
                <span>Listing on: <strong className="text-[#252A29] font-mono">{selectedDate}</strong></span>
                <button
                  type="button"
                  onClick={() => setSelectedDate(null)}
                  className="text-[#A48658] hover:underline font-medium"
                >
                  Show all
                </button>
              </div>
            )}
          </div>

          <div className="p-4 flex-1">
            {displayedHearings.length === 0 ? (
              <div className="p-6 text-center space-y-2">
                <Calendar className="w-7 h-7 text-[#747A62] mx-auto opacity-70" />
                <p className="text-xs font-semibold text-[#252A29]">
                  {selectedDate ? `No hearings on ${selectedDate}` : 'No pending hearings'}
                </p>
                <p className="text-[11px] text-[#747A62]">
                  {selectedDate ? 'Select another date or view all listings.' : 'No upcoming court listings scheduled on your docket.'}
                </p>
                <Link
                  to="/hearings/new"
                  className="inline-flex items-center px-3 py-1.5 text-xs font-medium rounded-[6px] border border-[#DEDAD0] text-[#252A29] hover:bg-[#F4F2EC] mt-1"
                >
                  <Plus className="w-3 h-3 mr-1 text-[#747A62]" /> Schedule Hearing
                </Link>
              </div>
            ) : (
              <div className="space-y-2.5">
                {displayedHearings.map((hearing) => (
                  <div
                    key={hearing.id}
                    onClick={() => navigate(`/hearings/${hearing.id}`)}
                    className="p-3 rounded-[6px] border border-[#DEDAD0] hover:border-[#713F42]/50 bg-[#F4F2EC]/40 hover:bg-[#FFFFFF] transition-all cursor-pointer space-y-1 shadow-2xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-[#713F42] flex items-center">
                        <Clock className="w-3 h-3 mr-1 text-[#713F42]" />
                        {hearing.date} · {hearing.time}
                      </span>
                      <StatusBadge status={hearing.status} />
                    </div>

                    <p className="text-xs font-semibold text-[#252A29] line-clamp-1">
                      {hearing.caseTitle}
                    </p>

                    <div className="flex items-center justify-between text-[11px] text-[#747A62] pt-1 border-t border-[#DEDAD0]/60">
                      <span className="text-[#A48658] font-medium">{hearing.caseNumber}</span>
                      <span>{hearing.courtRoom || hearing.court}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

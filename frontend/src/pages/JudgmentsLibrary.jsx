import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Upload,
  Search,
  ArrowUpDown,
  FileText,
  ExternalLink,
  RotateCcw,
  Inbox,
  Trash2,
  Bookmark,
  Loader2,
} from 'lucide-react';
import { fetchJudgments, deleteJudgment } from '../services/dataStorage';
import { StatusBadge } from '../components/StatusBadge';

export function JudgmentsLibrary() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [judgments, setJudgments] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  const queryParam = searchParams.get('search') || '';
  const [searchQuery, setSearchQuery] = useState(() => queryParam);
  const [selectedCourt, setSelectedCourt] = useState('All');
  const [selectedStatus, setSelectedStatus] = useState('All');
  const [bookmarkedOnly, setBookmarkedOnly] = useState(false);
  const [sortOrder, setSortOrder] = useState('desc'); // 'desc' = newest first, 'asc' = oldest first

  // Load judgments from backend
  const loadJudgments = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await fetchJudgments({
        search: searchQuery || undefined,
        court: selectedCourt !== 'All' ? selectedCourt : undefined,
        aiAnalysisStatus: selectedStatus !== 'All' ? selectedStatus : undefined,
        order: sortOrder,
      });
      setJudgments(res.items || []);
    } catch (err) {
      console.error('Error fetching judgments:', err);
    } finally {
      setIsLoading(false);
    }
  }, [searchQuery, selectedCourt, selectedStatus, sortOrder]);

  useEffect(() => {
    loadJudgments();
  }, [loadJudgments]);

  // Unique court list for filter dropdown
  const courtsList = useMemo(() => {
    const list = Array.from(new Set(judgments.map((j) => j.court).filter(Boolean)));
    return ['All', ...list];
  }, [judgments]);

  // Client-side quick filter for bookmarks
  const filteredJudgments = useMemo(() => {
    return judgments.filter((item) => {
      const savedList = JSON.parse(localStorage.getItem('justiq_saved_judgments') || '[]');
      const isSaved = savedList.includes(item.id);
      return !bookmarkedOnly || isSaved;
    });
  }, [judgments, bookmarkedOnly]);

  const handleResetFilters = () => {
    setSearchQuery('');
    setSelectedCourt('All');
    setSelectedStatus('All');
    setBookmarkedOnly(false);
    setSortOrder('desc');
  };

  const handleDelete = async (id, title, e) => {
    e.stopPropagation();
    if (confirm(`Are you sure you want to delete judgment record:\n"${title}"?\n\nThis will remove it from all case references.`)) {
      try {
        await deleteJudgment(id);
        await loadJudgments();
      } catch (err) {
        alert(err.message || 'Failed to delete judgment');
      }
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Header & Upload Action */}
      <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-4 pb-4 border-b border-[var(--border-default)]">
        <div>
          <h2 className="font-editorial text-2xl sm:text-3xl font-bold text-[var(--text-primary)] tracking-tight">
            Judgment Library
          </h2>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-1 font-serif italic">
            District court repository of indexed judgments, trial court decrees, orders, and synthesized legal briefs.
          </p>
        </div>

        <Link
          to="/judgments/upload"
          className="inline-flex items-center justify-center px-4 py-2 text-xs font-semibold rounded-[6px] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] hover:bg-[var(--btn-primary-hover)] shadow-sm transition-all hover:-translate-y-0.5 self-start sm:self-auto"
        >
          <Upload className="w-3.5 h-3.5 mr-2 text-[var(--accent)]" />
          Upload Judgment
        </Link>
      </div>

      {/* Main Container */}
      {judgments.length === 0 ? (
        <div className="bg-[var(--bg-surface)] rounded-[8px] border border-[var(--border-default)] p-12 text-center space-y-4 max-w-lg mx-auto my-8 shadow-2xs">
          <div className="w-14 h-14 mx-auto rounded-[8px] bg-[var(--bg-subtle)] border border-[var(--border-default)] flex items-center justify-center text-[var(--text-primary)]">
            <Inbox className="w-7 h-7 text-[var(--text-secondary)]" />
          </div>
          <div className="space-y-1">
            <h3 className="text-base font-semibold text-[var(--text-primary)]">No judgments in archive</h3>
            <p className="text-xs text-[var(--text-secondary)] max-w-sm mx-auto leading-relaxed">
              Upload PDF copies of court judgments to extract legal reasoning, ratio decidendi, and statutory references.
            </p>
          </div>
          <Link
            to="/judgments/upload"
            className="inline-flex items-center px-4 py-2 text-xs font-semibold rounded-[6px] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] hover:bg-[var(--btn-primary-hover)] shadow-sm transition-all"
          >
            <Upload className="w-3.5 h-3.5 mr-2 text-[var(--accent)]" />
            Upload First Judgment
          </Link>
        </div>
      ) : (
        <>
          {/* Search and Filters Bar */}
          <div className="bg-[var(--bg-surface)] p-4 rounded-[8px] border border-[var(--border-default)] space-y-3 shadow-2xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {/* Search Input */}
              <div className="relative lg:col-span-2">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-secondary)]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search by title, citation, or court..."
                  className="w-full pl-8.5 pr-3 py-1.5 text-xs bg-[var(--bg-subtle)] border border-[var(--border-default)] rounded-[6px] text-[var(--text-primary)] placeholder-[var(--text-primary)]/45 focus:outline-none focus:border-[var(--accent)] focus:bg-[var(--bg-input-focus)] transition-all"
                />
              </div>

              {/* Court Filter */}
              <div className="relative">
                <select
                  value={selectedCourt}
                  onChange={(e) => setSelectedCourt(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs bg-[var(--bg-subtle)] border border-[var(--border-default)] rounded-[6px] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)] focus:bg-[var(--bg-input-focus)]"
                >
                  {courtsList.map((c) => (
                    <option key={c} value={c}>
                      {c === 'All' ? 'All District Divisions' : c}
                    </option>
                  ))}
                </select>
              </div>

              {/* Analysis Status Filter */}
              <div className="relative">
                <select
                  value={selectedStatus}
                  onChange={(e) => setSelectedStatus(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs bg-[var(--bg-subtle)] border border-[var(--border-default)] rounded-[6px] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)] focus:bg-[var(--bg-input-focus)]"
                >
                  <option value="All">All Analysis Status</option>
                  <option value="Completed">Completed</option>
                  <option value="Processing">Processing</option>
                  <option value="Failed">Failed</option>
                </select>
              </div>
            </div>

            {/* Filter Summary & Sort Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-[var(--border-default)] text-xs text-[var(--text-secondary)]">
              <div className="flex items-center space-x-2 flex-wrap gap-y-1">
                <span>
                  Showing <strong className="text-[var(--text-primary)] font-mono">{filteredJudgments.length}</strong> of{' '}
                  <span className="font-mono">{judgments.length}</span> archived rulings
                </span>

                <button
                  type="button"
                  onClick={() => setBookmarkedOnly(!bookmarkedOnly)}
                  className={`inline-flex items-center px-2 py-0.5 rounded-[4px] text-xs font-medium border transition-colors ${
                    bookmarkedOnly
                      ? 'bg-[var(--accent)]/15 text-[var(--accent-text)] border-[var(--accent)]/50'
                      : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)] border-[var(--border-default)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Bookmark className={`w-3 h-3 mr-1 ${bookmarkedOnly ? 'fill-current text-[var(--accent)]' : ''}`} />
                  Bookmarked Only
                </button>

                {(searchQuery || selectedCourt !== 'All' || selectedStatus !== 'All' || bookmarkedOnly) && (
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="inline-flex items-center text-xs text-[var(--accent)] hover:underline ml-1"
                  >
                    <RotateCcw className="w-3 h-3 mr-1" /> Reset filters
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc')}
                className="inline-flex items-center text-xs text-[var(--text-primary)] hover:text-[var(--accent)] font-medium py-1 px-2.5 rounded-[4px] hover:bg-[var(--bg-subtle)] transition-colors"
              >
                <ArrowUpDown className="w-3.5 h-3.5 mr-1 text-[var(--text-secondary)]" />
                Sort: {sortOrder === 'desc' ? 'Newest first' : 'Oldest first'}
              </button>
            </div>
          </div>

          {/* Judgments Table */}
          <div className="bg-[var(--bg-surface)] rounded-[8px] border border-[var(--border-default)] shadow-2xs overflow-hidden">
            {isLoading ? (
              <div className="p-12 text-center space-y-3">
                <Loader2 className="w-8 h-8 text-[var(--accent)] mx-auto animate-spin" />
                <p className="text-xs text-[var(--text-secondary)] font-serif italic">Loading judgments from judicial repository...</p>
              </div>
            ) : filteredJudgments.length === 0 ? (
              <div className="p-10 text-center space-y-3">
                <FileText className="w-8 h-8 text-[var(--text-secondary)] mx-auto opacity-75" />
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">No judgments match your filter criteria</h3>
                <p className="text-xs text-[var(--text-secondary)]">
                  Try modifying your search keywords or clearing active filters.
                </p>
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="inline-flex items-center px-3 py-1.5 text-xs font-medium rounded-[4px] border border-[var(--border-default)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                >
                  Clear all filters
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--border-default)] bg-[var(--bg-subtle)]/75 text-[11px] font-mono uppercase tracking-wider text-[var(--text-secondary)]">
                      <th className="py-3 px-5 font-medium">Case Title & Citation</th>
                      <th className="py-3 px-5 font-medium">Court</th>
                      <th className="py-3 px-5 font-medium whitespace-nowrap">Judgment Date</th>
                      <th className="py-3 px-5 font-medium whitespace-nowrap">AI Status</th>
                      <th className="py-3 px-5 text-right font-medium">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-default)] text-xs">
                    {filteredJudgments.map((item) => (
                      <tr
                        key={item.id}
                        className="hover:bg-[var(--bg-subtle)]/50 transition-colors cursor-pointer group"
                        onClick={() => navigate(`/judgments/${item.id}`)}
                      >
                        <td className="py-4 px-5">
                          <p className="font-semibold text-[var(--text-primary)] group-hover:text-[var(--accent)] transition-colors">
                            {item.title}
                          </p>
                          <div className="flex items-center space-x-2 mt-0.5">
                            <span className="font-mono text-[11px] text-[var(--accent)] font-medium">
                              {item.citation}
                            </span>
                            {item.fileName && (
                              <span className="text-[10px] text-[var(--text-secondary)]">
                                · {item.fileName}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-4 px-5 text-[var(--text-primary)] font-medium">
                          {item.court}
                        </td>
                        <td className="py-4 px-5 whitespace-nowrap font-mono text-[11px] text-[var(--text-secondary)]">
                          {item.judgmentDate}
                        </td>
                        <td className="py-4 px-5 whitespace-nowrap">
                          <StatusBadge status={item.status} />
                        </td>
                        <td
                          className="py-4 px-5 text-right whitespace-nowrap space-x-1.5"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <Link
                            to={`/judgments/${item.id}`}
                            className="inline-flex items-center px-2.5 py-1 text-xs font-medium rounded-[4px] border border-[var(--border-default)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] hover:border-[var(--accent)] text-[var(--text-primary)] transition-all"
                          >
                            View Analysis <ExternalLink className="w-3 h-3 ml-1 text-[var(--text-secondary)]" />
                          </Link>
                          <button
                            type="button"
                            onClick={(e) => handleDelete(item.id, item.title, e)}
                            className="inline-flex items-center p-1.5 text-xs text-[var(--text-secondary)] hover:text-[var(--danger)] hover:bg-[var(--danger)]/10 rounded-[4px] transition-colors"
                            title="Delete judgment record"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

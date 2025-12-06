import type { ChangeEvent } from 'react';
import type { Proposal, ProposalStatus } from '../types/proposal';

export interface ProposalFilters {
  search: string;
  status: ProposalStatus | 'all';
  minScore: number;
  sortBy: 'score' | 'price' | 'timeline';
  sortDirection: 'asc' | 'desc';
}

interface ProposalListProps {
  proposals: Proposal[];
  loading: boolean;
  filters: ProposalFilters;
  onFiltersChange: (filters: ProposalFilters) => void;
  selectedIds: string[];
  onToggleSelect: (proposalId: string) => void;
  totalCount: number;
}

const statusLabel: Record<ProposalStatus, string> = {
  submitted: 'Submitted',
  under_review: 'Under Review',
  shortlisted: 'Shortlisted',
  rejected: 'Rejected',
  awarded: 'Awarded',
};

const statusClass: Record<ProposalStatus, string> = {
  submitted: 'status-chip-pending',
  under_review: 'status-chip-pending',
  shortlisted: 'status-chip-active',
  rejected: 'status-chip-inactive',
  awarded: 'status-chip-active',
};

const formatCurrency = (amount: number, currency = 'USD') => {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(amount);
};

const getAverageScore = (proposal: Proposal) => {
  if (!proposal.scores || proposal.scores.length === 0) return 0;
  const total = proposal.scores.reduce((sum, metric) => sum + metric.score, 0);
  return Math.round(total / proposal.scores.length);
};

export function ProposalList({
  proposals,
  loading,
  filters,
  onFiltersChange,
  selectedIds,
  onToggleSelect,
  totalCount,
}: ProposalListProps) {
  const handleInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    const { name, value } = event.target;
    onFiltersChange({
      ...filters,
      [name]: name === 'minScore' ? Number(value) : value,
    });
  };

  const handleSelectChange = (event: ChangeEvent<HTMLSelectElement>) => {
    const { name, value } = event.target;
    onFiltersChange({
      ...filters,
      [name]:
        name === 'status'
          ? (value as ProposalFilters['status'])
          : (value as ProposalFilters['sortBy'] | ProposalFilters['sortDirection']),
    });
  };

  return (
    <div className="proposal-panel">
      <div className="proposal-panel-header">
        <div>
          <h2>Proposals</h2>
          <p className="subtitle">
            Reviewing {proposals.length} of {totalCount} submissions
          </p>
        </div>
      </div>

      <div className="proposal-filters">
        <input
          type="text"
          className="proposal-search"
          placeholder="Search by vendor or keywords"
          name="search"
          value={filters.search}
          onChange={handleInputChange}
        />

        <label>
          Status
          <select name="status" value={filters.status} onChange={handleSelectChange}>
            <option value="all">All</option>
            {Object.keys(statusLabel).map((status) => (
              <option key={status} value={status}>
                {statusLabel[status as ProposalStatus]}
              </option>
            ))}
          </select>
        </label>

        <label>
          Min Score: {filters.minScore}
          <input
            type="range"
            min="0"
            max="100"
            step="5"
            name="minScore"
            value={filters.minScore}
            onChange={handleInputChange}
          />
        </label>

        <label>
          Sort By
          <select name="sortBy" value={filters.sortBy} onChange={handleSelectChange}>
            <option value="score">Score</option>
            <option value="price">Price</option>
            <option value="timeline">Timeline</option>
          </select>
        </label>

        <label>
          Direction
          <select
            name="sortDirection"
            value={filters.sortDirection}
            onChange={handleSelectChange}
          >
            <option value="desc">Descending</option>
            <option value="asc">Ascending</option>
          </select>
        </label>
      </div>

      {loading ? (
        <div className="loading-state">
          <span className="spinner" />
          <p>Loading proposals...</p>
        </div>
      ) : proposals.length === 0 ? (
        <div className="empty-state">
          <p>No proposals match the current filters.</p>
        </div>
      ) : (
        <div className="proposal-grid">
          {proposals.map((proposal) => {
            const score = getAverageScore(proposal);
            const selected = selectedIds.includes(proposal.id);
            return (
              <div
                key={proposal.id}
                className={`proposal-card ${selected ? 'proposal-card-selected' : ''}`}
              >
                <div className="proposal-card-header">
                  <div>
                    <h3>{proposal.vendor_name}</h3>
                    <p className="text-muted">{proposal.vendor_email}</p>
                  </div>
                  <span
                    className={`status-chip ${statusClass[proposal.status] ?? ''}`}
                  >
                    {statusLabel[proposal.status]}
                  </span>
                </div>

                <div className="proposal-card-body">
                  <div className="proposal-stat">
                    <strong>Pricing</strong>
                    <span>{formatCurrency(proposal.total_price, proposal.currency)}</span>
                  </div>
                  {proposal.timeline_weeks && (
                    <div className="proposal-stat">
                      <strong>Timeline</strong>
                      <span>{proposal.timeline_weeks} weeks</span>
                    </div>
                  )}
                  <div className="proposal-scorebar">
                    <div className="proposal-scorebar-label">
                      <strong>Score</strong>
                      <span>{score}/100</span>
                    </div>
                    <div className="proposal-scorebar-track">
                      <div
                        className="proposal-scorebar-fill"
                        style={{ width: `${score}%` }}
                      />
                    </div>
                  </div>
                  {proposal.summary && <p className="proposal-summary">{proposal.summary}</p>}
                </div>

                <div className="proposal-card-footer">
                  <button
                    className="btn btn-secondary"
                    onClick={() => onToggleSelect(proposal.id)}
                    type="button"
                  >
                    {selected ? 'Remove from comparison' : 'Add to comparison'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}


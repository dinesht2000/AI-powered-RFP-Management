import { useCanEdit } from '../session';
import { fetchApi } from '../services/api';
import { formatApiError } from '../utils/errors';
import { useState, type ChangeEvent } from 'react';
import type { Proposal, ProposalStatus } from '../types/proposal';

export interface ProposalFilters {
  search: string;
  status: ProposalStatus | 'all';
  minScore: number;
  sortBy: 'vendor' | 'score' | 'price' | 'timeline';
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
  rankable: boolean;
  onVerified: () => void;
}

const statusLabel: Record<ProposalStatus, string> = {
  submitted: 'Submitted',
  under_review: 'Under Review',
  pending: 'Pending',
  rejected: 'Rejected',
  accepted: 'Accepted',
};

const statusClass: Record<ProposalStatus, string> = {
  submitted: 'status-chip-pending',
  under_review: 'status-chip-pending',
  pending: 'status-chip-pending',
  rejected: 'status-chip-inactive',
  accepted: 'status-chip-active',
};

export function ProposalList({
  proposals,
  loading,
  filters,
  onFiltersChange,
  selectedIds,
  onToggleSelect,
  totalCount,
  rankable, onVerified,
}: ProposalListProps) {
  const canEdit = useCanEdit();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  async function verify(p: Proposal) {
    setSaving(true);
    setError('');
    try {
      await fetchApi('/proposals/' + p.proposalId, {method:'PUT',body:JSON.stringify({
        status:p.status, expectedUpdatedAt:p.updatedAt,
      })});
      onVerified();
    } catch (err) { setError(formatApiError(err)); }
    finally { setSaving(false); }
  }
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
      {error && <p role="alert">{error}</p>}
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
          aria-label="Search proposals"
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

        {rankable && <label>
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
        </label>}

        <label>
          Sort By
          <select name="sortBy" value={filters.sortBy} onChange={handleSelectChange}>
            <option value="vendor">Vendor</option>
            {rankable && <option value="score">Score</option>}
            {rankable && <option value="price">Price</option>}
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
            const score = rankable && proposal.scores.overallScore != null ? Math.round(proposal.scores.overallScore) : null;
            const selected = selectedIds.includes(proposal.proposalId);
            return (
              <div
                key={proposal.proposalId}
                className={`proposal-card ${selected ? 'proposal-card-selected' : ''}`}
              >
                <div className="proposal-card-header">
                  <div>
                    <h3>{proposal.vendorName}</h3>
                    <p className="text-muted">{proposal.vendorCompany}</p>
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
                    <span>{proposal.pricing.totalPrice || 'Missing'}</span>
                  </div>
                  {proposal.terms.deliveryTerms && (
                    <div className="proposal-stat">
                      <strong>Timeline</strong>
                      <span>{proposal.terms.deliveryTerms}</span>
                    </div>
                  )}
                  {score !== null && <div className="proposal-scorebar">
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
                  </div>}
                  <details>
                    <summary>Source text</summary>
                    <pre>{proposal.sourceText || 'No source available.'}</pre>
                    {canEdit && proposal.vendorAvailable && proposal.verified === false && proposal.sourceText &&
                      ['submitted','accepted','under_review'].includes(proposal.status) &&
                      <button className="btn btn-secondary" disabled={saving} onClick={() => verify(proposal)}>Confirm reviewed quote</button>}
                  </details>
                  {proposal.extractedData?.summary && <p className="proposal-summary">{proposal.extractedData?.summary}</p>}
                </div>

                <div className="proposal-card-footer">
                  <button
                    className="btn btn-secondary"
                    onClick={() => onToggleSelect(proposal.proposalId)}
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


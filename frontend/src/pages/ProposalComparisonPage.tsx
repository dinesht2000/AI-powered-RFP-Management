import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../services/api';
import type {
  Proposal,
  ProposalComparisonMetric,
  AIRecommendation,
  ProposalStatus,
} from '../types/proposal';
import { ProposalList, type ProposalFilters } from '../components/ProposalList';
import { formatApiError } from '../utils/errors';
import { ComparisonView } from '../components/ComparisonView';
import { RecommendationCard } from '../components/RecommendationCard';
import type { RFP } from '../types/rfp';

const defaultFilters: ProposalFilters = {
  search: '',
  status: 'all',
  minScore: 0,
  sortBy: 'score',
  sortDirection: 'desc',
};

const getAverageScore = (proposal: Proposal) => {
  if (!proposal.scores || proposal.scores.length === 0) return 0;
  const total = proposal.scores.reduce((sum, metric) => sum + metric.score, 0);
  return total / proposal.scores.length;
};

const applyFilters = (proposals: Proposal[], filters: ProposalFilters) => {
  const filtered = proposals.filter((proposal) => {
    const matchesSearch =
      !filters.search ||
      proposal.vendor_name.toLowerCase().includes(filters.search.toLowerCase()) ||
      (proposal.summary?.toLowerCase().includes(filters.search.toLowerCase()) ?? false);

    const matchesStatus =
      filters.status === 'all' || proposal.status === (filters.status as ProposalStatus);

    const matchesScore = getAverageScore(proposal) * 1 >= filters.minScore;

    return matchesSearch && matchesStatus && matchesScore;
  });

  const sorted = [...filtered].sort((a, b) => {
    const direction = filters.sortDirection === 'asc' ? 1 : -1;
    if (filters.sortBy === 'price') {
      return (a.total_price - b.total_price) * direction;
    }
    if (filters.sortBy === 'timeline') {
      return ((a.timeline_weeks ?? 0) - (b.timeline_weeks ?? 0)) * direction;
    }
    return (getAverageScore(a) - getAverageScore(b)) * direction;
  });

  return sorted;
};

export function ProposalComparisonPage() {
  const { id } = useParams<{ id: string }>();
  const [rfp, setRfp] = useState<RFP | null>(null);
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [comparisonMetrics, setComparisonMetrics] = useState<ProposalComparisonMetric[]>([]);
  const [recommendation, setRecommendation] = useState<AIRecommendation | undefined>();
  const [filters, setFilters] = useState<ProposalFilters>(defaultFilters);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [loadingProposals, setLoadingProposals] = useState(true);
  const [loadingComparison, setLoadingComparison] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    loadRfp(id);
    loadProposals(id);
    loadComparison(id);
  }, [id]);

  const loadRfp = async (rfpId: string) => {
    try {
      const response = await api.getRFPById(rfpId);
      setRfp(response.data);
    } catch (err) {
      console.warn('Unable to fetch RFP metadata', err);
    }
  };

  const loadProposals = async (rfpId: string) => {
    setLoadingProposals(true);
    setError(null);
    try {
      const response = await api.getProposalsByRfp(rfpId);
      setProposals(response.data || []);
    } catch (err) {
      setError(formatApiError(err, 'Failed to load proposals'));
    } finally {
      setLoadingProposals(false);
    }
  };

  const loadComparison = async (rfpId: string) => {
    setLoadingComparison(true);
    try {
      const response = await api.getProposalComparison(rfpId);
      setComparisonMetrics(response.data?.metrics || []);
      setRecommendation(response.data?.recommendation);
    } catch (err) {
      console.warn('Comparison data unavailable', err);
    } finally {
      setLoadingComparison(false);
    }
  };

  useEffect(() => {
    if (!proposals.length) {
      setSelectedIds([]);
      return;
    }

    setSelectedIds((prev) => {
      const stillValid = prev.filter((idValue) => proposals.some((p) => p.id === idValue));
      if (stillValid.length > 0) {
        return stillValid;
      }
      const top = [...proposals]
        .sort((a, b) => getAverageScore(b) - getAverageScore(a))
        .slice(0, 3)
        .map((proposal) => proposal.id);
      return top;
    });
  }, [proposals]);

  const filteredProposals = useMemo(
    () => applyFilters(proposals, filters),
    [proposals, filters]
  );

  const selectedProposals = useMemo(
    () => proposals.filter((proposal) => selectedIds.includes(proposal.id)),
    [proposals, selectedIds]
  );

  const handleToggleSelect = (proposalId: string) => {
    setSelectedIds((prev) => {
      if (prev.includes(proposalId)) {
        return prev.filter((idValue) => idValue !== proposalId);
      }
      if (prev.length >= 3) {
        window.alert('Select up to three proposals for comparison.');
        return prev;
      }
      return [...prev, proposalId];
    });
  };

  const handleHighlightProposal = useCallback(
    (proposalId: string) => {
      if (selectedIds.includes(proposalId)) return;
      setSelectedIds((prev) => {
        const without = prev.filter((idValue) => idValue !== proposalId);
        return [...without, proposalId].slice(-3);
      });
    },
    [selectedIds]
  );

  const isLoading = loadingProposals || loadingComparison;

  if (!id) {
    return (
      <div className="proposal-page">
        <p>RFP not found.</p>
        <Link to="/rfps" className="btn btn-primary">
          Back to RFPs
        </Link>
      </div>
    );
  }

  return (
    <div className="proposal-page">
      <div className="page-header">
        <Link to={`/rfps/${id}`} className="back-link">
          ← Back to RFP
        </Link>
        <h1>{rfp ? `Proposals for ${rfp.title}` : 'Proposal Comparison'}</h1>
        <p className="subtitle">
          Review submitted proposals, compare them side-by-side, and leverage AI scoring to pick the
          best vendor.
        </p>
      </div>

      {error && (
        <div className="error-message">
          <span>{error}</span>
          <div className="error-actions">
            <button className="btn-retry" onClick={() => loadProposals(id)}>
              Retry
            </button>
          </div>
        </div>
      )}

      <div className="proposal-page-grid">
        <div className="proposal-column">
          <ProposalList
            proposals={filteredProposals}
            loading={loadingProposals}
            filters={filters}
            onFiltersChange={setFilters}
            selectedIds={selectedIds}
            onToggleSelect={handleToggleSelect}
            totalCount={proposals.length}
          />
        </div>

        <div className="proposal-column">
          {isLoading ? (
            <div className="loading-state">
              <span className="spinner" />
              <p>Loading comparison...</p>
            </div>
          ) : (
            <>
              <RecommendationCard
                recommendation={recommendation}
                proposals={proposals}
                onHighlightProposal={handleHighlightProposal}
              />
              <ComparisonView selectedProposals={selectedProposals} metrics={comparisonMetrics} />
            </>
          )}
        </div>
      </div>
    </div>
  );
}


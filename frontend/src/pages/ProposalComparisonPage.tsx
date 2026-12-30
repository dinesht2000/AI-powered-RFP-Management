import { DecisionHistory } from '../components/DecisionHistory';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../services/api';
import type { GetProposalComparisonResponse, Proposal } from '../types/proposal';
import { ProposalList, type ProposalFilters } from '../components/ProposalList';
import { formatApiError } from '../utils/errors';
import { ComparisonView } from '../components/ComparisonView';
import { RecommendationCard } from '../components/RecommendationCard';

const defaultFilters: ProposalFilters = {
  search: '',
  status: 'all',
  minScore: 0,
  sortBy: 'score',
  sortDirection: 'desc',
};

function applyFilters(proposals: Proposal[], filters: ProposalFilters, rankable: boolean) {
  const query = filters.search.trim().toLowerCase();
  const direction = filters.sortDirection === 'asc' ? 1 : -1;
  return proposals.filter(p =>
    (filters.status === 'all' || p.status === filters.status) &&
    (!rankable || (p.scores.overallScore ?? 0) >= filters.minScore) &&
    [p.vendorName, p.vendorCompany, p.extractedData?.summary].join(' ').toLowerCase().includes(query)
  ).sort((a, b) => {
    if (rankable && a.status !== b.status && (a.status === 'rejected' || b.status === 'rejected')) return a.status === 'rejected' ? 1 : -1;
    if (filters.sortBy === 'vendor' || (!rankable && filters.sortBy !== 'timeline')) {
      return a.vendorName.localeCompare(b.vendorName) * direction;
    }
    if (filters.sortBy === 'price') {
      const x = a.pricing.numericPrice;
      const y = b.pricing.numericPrice;
      if (x === null || y === null) return Number(x === null) - Number(y === null);
      return (x - y) * direction;
    }
    if (filters.sortBy === 'timeline') {
      return (a.terms.deliveryTerms ?? '').localeCompare(b.terms.deliveryTerms ?? '', undefined, { numeric: true }) * direction;
    }
    return ((a.scores.overallScore ?? 0) - (b.scores.overallScore ?? 0)) * direction;
  });
}

function canRank(data?: GetProposalComparisonResponse['data']) {
  return !!data && !data.rankingBlockedReason && data.proposals.length > 0
    && data.proposals.every(p => p.status === 'rejected' || Number.isFinite(p.scores.overallScore));
}

export function ProposalComparisonPage() {
  const { id } = useParams<{ id: string }>();
  const [comparison, setComparison] = useState<GetProposalComparisonResponse['data']>();
  const [filters, setFilters] = useState(defaultFilters);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [error, setError] = useState<string>();
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (!id) return;
    let active = true;
    setComparison(undefined);
    setError(undefined);
    api.getProposalComparison(id).then(({ data }) => {
      if (!active) return;
      const rankable = canRank(data);
      const initial: ProposalFilters = rankable ? defaultFilters : { ...defaultFilters, sortBy: 'vendor', sortDirection: 'asc' };
      setFilters(initial);
      const top = applyFilters(rankable ? data.proposals.filter(p => p.status !== 'rejected') : data.proposals, initial, rankable).slice(0, 3);
      setSelectedIds(top.map(p => p.proposalId));
      setComparison(data);
    }).catch(err => {
      if (active) setError(formatApiError(err, 'Failed to load proposals'));
    });
    return () => { active = false; };
  }, [id, retry]);

  const toggle = (proposalId: string) => {
    if (selectedIds.includes(proposalId)) {
      setSelectedIds(selectedIds.filter(value => value !== proposalId));
    } else if (selectedIds.length >= 3) {
      window.alert('Select up to three proposals for comparison.');
    } else {
      setSelectedIds([...selectedIds, proposalId]);
    }
  };

  if (!id) return <Link to="/rfps">Back to RFPs</Link>;
  const proposals = comparison?.proposals ?? [];
  const rankable = canRank(comparison);
  const weights = comparison?.scoringWeights;
  return (
    <div className="proposal-page">
      <div className="page-header">
        <Link to={`/rfps/${id}`} className="back-link">← Back to RFP</Link>
        <h1>{comparison ? `Proposals for ${comparison.rfpTitle}` : 'Proposal comparison'}</h1>
        <p className="subtitle">Compare prices and terms across up to three vendors. Verify currencies and missing details before choosing a bid.</p>
      </div>
      {comparison && proposals.length > 0 && (!rankable ? (
        <div role="status" className="overview-alert">
          Ranking unavailable. {comparison.rankingBlockedReason || 'Some scores are missing.'}
        </div>
      ) : weights && (
        <details className="score-guide">
          <summary>Scoring criteria · Price {weights.price * 100}% · Terms {weights.term * 100}% · Completeness {weights.completeness * 100}%</summary>
          <p>Price scores range from 100 for the lowest quote to 0 for the highest. Identical prices receive 50.
            Terms award up to 40 points for payment, 30 for delivery, 20 for warranty and 10 for validity.
            Completeness measures the fields found in the quote. Scores exclude rejected bids and use eligible submissions, including those hidden by filters.</p>
        </details>
      ))}
      {error ? (
        <div className="error-message" role="alert">
          <span>{error}</span>
          <button className="btn-retry" onClick={() => setRetry(retry + 1)}>Retry</button>
        </div>
      ) : (
        <div className="proposal-page-grid">
          <div className="proposal-column">
            <ProposalList
              proposals={applyFilters(proposals, filters, rankable)}
              onVerified={() => setRetry(r => r + 1)}
              rankable={rankable}
              loading={!comparison}
              filters={filters}
              onFiltersChange={setFilters}
              selectedIds={selectedIds}
              onToggleSelect={toggle}
              totalCount={proposals.length}
            />
          </div>
          {comparison && (
            <div className="proposal-column">
              {rankable && comparison.recommendation && (
                <RecommendationCard
                  recommendation={comparison.recommendation}
                  proposals={proposals}
                  onHighlightProposal={key => { if (!selectedIds.includes(key)) toggle(key); }}
                />
              )}
              <ComparisonView rankable={rankable} selectedProposals={selectedIds.flatMap(id => proposals.filter(p => p.proposalId === id))} />
              <DecisionHistory key={id} id={id} proposals={proposals} />
            </div>
          )}
        </div>
      )}
    </div>
  );
}

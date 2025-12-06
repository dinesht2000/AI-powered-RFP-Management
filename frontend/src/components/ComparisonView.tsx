import type { Proposal, ProposalComparisonMetric, ProposalMetricValue } from '../types/proposal';

interface ComparisonViewProps {
  selectedProposals: Proposal[];
  metrics: ProposalComparisonMetric[];
}

const metricValueFormatter = (
  metric: ProposalComparisonMetric,
  proposalId: string
): string => {
  const value = metric.values[proposalId];
  if (!value) return '—';

  if (metric.valueType === 'currency' && typeof value.value === 'number') {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      maximumFractionDigits: 0,
    }).format(value.value as number);
  }

  if (metric.valueType === 'percentage' && typeof value.value === 'number') {
    return `${value.value}%`;
  }

  return String(value.value);
};

const isBestValue = (
  metric: ProposalComparisonMetric,
  proposalId: string,
  value: ProposalMetricValue | undefined
) => {
  if (!value) return false;
  if (value.highlight) return true;
  if (metric.bestProposalId) {
    return metric.bestProposalId === proposalId;
  }
  return false;
};

export function ComparisonView({ selectedProposals, metrics }: ComparisonViewProps) {
  if (selectedProposals.length === 0) {
    return null;
  }

  if (selectedProposals.length === 1) {
    return (
      <div className="comparison-panel">
        <p className="text-muted">
          Select at least two proposals to unlock the side-by-side comparison.
        </p>
      </div>
    );
  }

  if (metrics.length === 0) {
    return (
      <div className="comparison-panel">
        <p className="text-muted">
          Comparison metrics are not available yet. Once proposals include structured scoring, this
          dashboard will light up automatically.
        </p>
      </div>
    );
  }

  return (
    <div className="comparison-panel">
      <div className="comparison-header">
        <h2>Comparison Dashboard</h2>
        <p className="subtitle">
          Highlighting differences across pricing, terms, risk, and performance criteria.
        </p>
      </div>

      <div className="comparison-summary">
        {selectedProposals.map((proposal) => {
          const avgScore =
            proposal.scores && proposal.scores.length
              ? Math.round(
                  proposal.scores.reduce((sum, score) => sum + score.score, 0) /
                    proposal.scores.length
                )
              : 0;
          return (
            <div key={proposal.id} className="comparison-summary-card">
              <div className="comparison-summary-header">
                <h3>{proposal.vendor_name}</h3>
                <span className="score-chip">{avgScore}</span>
              </div>
              <ul>
                {proposal.insights?.slice(0, 2).map((insight) => (
                  <li key={insight.title}>{insight.title}</li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>

      <div className="comparison-table-wrapper">
        <table className="comparison-table">
          <thead>
            <tr>
              <th>Metric</th>
              {selectedProposals.map((proposal) => (
                <th key={proposal.id}>{proposal.vendor_name}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {metrics.map((metric) => (
              <tr key={metric.key}>
                <td>
                  <div className="metric-label">
                    <strong>{metric.label}</strong>
                    {metric.description && (
                      <span className="text-muted">{metric.description}</span>
                    )}
                  </div>
                </td>
                {selectedProposals.map((proposal) => {
                  const value = metric.values[proposal.id];
                  const best = isBestValue(metric, proposal.id, value);
                  return (
                    <td
                      key={`${metric.key}-${proposal.id}`}
                      className={best ? 'metric-best' : ''}
                    >
                      <div className="metric-value">
                        <span>{metricValueFormatter(metric, proposal.id)}</span>
                        {value?.score !== undefined && (
                          <small className="text-muted">Score: {value.score}</small>
                        )}
                        {value?.trend && (
                          <span className={`metric-trend metric-trend-${value.trend}`}>
                            {value.trend === 'up' ? '▲' : '▼'}
                          </span>
                        )}
                      </div>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}


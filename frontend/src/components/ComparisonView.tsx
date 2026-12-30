import type { Proposal } from '../types/proposal';

const rows: [string, (proposal: Proposal) => string | number | null][] = [
  ['Quoted price', p => p.pricing.totalPrice],
  ['Delivery', p => p.terms.deliveryTerms],
  ['Payment', p => p.terms.paymentTerms],
  ['Warranty', p => p.terms.warranty],
  ['Validity', p => p.terms.validity],
];

const scores: typeof rows = [
  ['Terms score', p => p.scores.termScore],
  ['Completeness', p => p.scores.completenessScore],
  ['Price score', p => p.scores.priceScore == null ? null : Math.round(p.scores.priceScore)],
  ['Overall score', p => p.scores.overallScore == null ? null : Math.round(p.scores.overallScore)],
];

export function ComparisonView({ selectedProposals, rankable }: { selectedProposals: Proposal[]; rankable: boolean }) {
  if (!selectedProposals.length) {
    return <p className="text-muted">Select up to three proposals to compare them.</p>;
  }

  return (
    <div className="comparison-panel">
      <div className="comparison-header">
        <h2>Side-by-side comparison</h2>
        <p className="subtitle">Prices use the quoted currency. Verify missing terms against the source text.</p>
      </div>
      <div className="comparison-table-wrapper">
        <table className="comparison-table">
          <thead>
            <tr>
              <th scope="col">Metric</th>
              {selectedProposals.map(p => <th scope="col" key={p.proposalId}>{p.vendorName}</th>)}
            </tr>
          </thead>
          <tbody>
            {(rankable ? rows.concat(scores) : rows).map(([name, value]) => (
              <tr key={name}>
                <th scope="row">{name}</th>
                {selectedProposals.map(p => <td key={p.proposalId}>{value(p) ?? 'Missing'}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

import type { AIRecommendation, Proposal } from '../types/proposal';

interface RecommendationCardProps {
  recommendation?: AIRecommendation;
  proposals: Proposal[];
  onHighlightProposal?: (proposalId: string) => void;
}

export function RecommendationCard({
  recommendation,
  proposals,
  onHighlightProposal,
}: RecommendationCardProps) {
  if (!recommendation) {
    return (
      <div className="recommendation-card">
        <h3>AI Recommendation</h3>
        <p className="text-muted">
          Comparison data loaded. Generate recommendations from the backend to see a summary here.
        </p>
      </div>
    );
  }

  const bestProposal = proposals.find(
    (proposal) => proposal.proposalId === recommendation.bestProposalId
  );

  return (
    <div className="recommendation-card">
      <div className="recommendation-header">
        <div>
          <h3>{recommendation.headline}</h3>
          <p className="text-muted">{recommendation.summary}</p>
        </div>
        {recommendation.confidence !== undefined && (
          <div className="confidence-pill">
            Confidence {Math.round(recommendation.confidence * 100)}%
          </div>
        )}
      </div>

      {bestProposal && (
        <div className="best-proposal-callout">
          <div>
            <strong>Best Match</strong>
            <p>{bestProposal.vendorName}</p>
          </div>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => onHighlightProposal?.(bestProposal.proposalId)}
          >
            Highlight in table
          </button>
        </div>
      )}

      <div className="recommendation-highlights">
        {recommendation.highlights && recommendation.highlights.length > 0 && (
          <div>
            <h4>Highlights</h4>
            <ul>
              {recommendation.highlights.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        )}
        {recommendation.risks && recommendation.risks.length > 0 && (
          <div>
            <h4>Risks</h4>
            <ul>
              {recommendation.risks.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {recommendation.explanation && (
        <div className="recommendation-explanation">
          <h4>Explanation</h4>
          <p>{recommendation.explanation}</p>
        </div>
      )}
    </div>
  );
}


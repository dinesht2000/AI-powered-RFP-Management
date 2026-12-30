export type ProposalStatus = 'pending' | 'submitted' | 'under_review' | 'accepted' | 'rejected';

export interface GetProposalsResponse {
  data: Array<{ id: string; rfp_id: string; vendor_id: string; status: ProposalStatus }>;
}

export interface Proposal {
  proposalId: string;
  vendorAvailable: boolean;
  verified: boolean;
  updatedAt: string;
  vendorName: string;
  vendorCompany: string;
  status: ProposalStatus;
  sourceText: string;
  pricing: { currency: string | null; numericPrice: number | null; totalPrice: string | null };
  terms: {
    paymentTerms: string | null;
    deliveryTerms: string | null;
    warranty: string | null;
    validity: string | null;
  };
  scores: { overallScore?: number; priceScore?: number; termScore: number; completenessScore: number };
  extractedData: { summary?: string } | null;
}

export interface AIRecommendation {
  headline: string;
  summary: string;
  bestProposalId?: string;
  confidence?: number;
  highlights?: string[];
  risks?: string[];
  explanation?: string;
}

export interface GetProposalComparisonResponse {
  data: {
    rfpTitle: string;
    rankingBlockedReason?: string;
    scoringWeights: { price: number; term: number; completeness: number };
    proposals: Proposal[];
    recommendation?: AIRecommendation;
  };
}

export type ProposalStatus =
  | 'submitted'
  | 'under_review'
  | 'shortlisted'
  | 'rejected'
  | 'awarded';

export interface ProposalTerm {
  label: string;
  value: string;
  highlight?: boolean;
}

export interface ProposalScore {
  category: string;
  score: number;
  weight?: number;
}

export interface ProposalInsight {
  title: string;
  detail: string;
  type?: 'strength' | 'risk' | 'note';
}

export interface Proposal {
  id: string;
  rfp_id: string;
  vendor_id: string;
  vendor_name: string;
  vendor_email?: string;
  total_price: number;
  currency?: string;
  timeline_weeks?: number;
  status: ProposalStatus;
  submitted_at: string;
  summary?: string;
  pricing_breakdown?: ProposalTerm[];
  terms?: ProposalTerm[];
  scores?: ProposalScore[];
  insights?: ProposalInsight[];
}

export interface ProposalMetricValue {
  value: string | number;
  score?: number;
  highlight?: boolean;
  trend?: 'up' | 'down';
}

export interface ProposalComparisonMetric {
  key: string;
  label: string;
  description?: string;
  valueType?: 'currency' | 'number' | 'text' | 'percentage';
  weight?: number;
  bestProposalId?: string;
  values: Record<string, ProposalMetricValue>;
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

export interface GetProposalsResponse {
  message?: string;
  data: Proposal[];
}

export interface GetProposalComparisonResponse {
  message?: string;
  data: {
    metrics: ProposalComparisonMetric[];
    recommendation?: AIRecommendation;
  };
}


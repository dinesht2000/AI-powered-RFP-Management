export type RFPStatus = 'draft' | 'sent' | 'in_review' | 'closed' | 'cancelled';

export interface RFP {
  id: string;
  title: string;
  description?: string | null;
  rfp_number: string;
  status: RFPStatus;
  due_date?: string | null;
  created_by?: string | null;
  created_at: string;
  updated_at: string;
}

export interface CreateRFPInput {
  title: string;
  description?: string;
  rfp_number: string;
  status?: RFPStatus;
  due_date?: string | null;
  created_by?: string;
}

export interface UpdateRFPInput {
  expectedUpdatedAt?: string;
  title?: string;
  description?: string;
  rfp_number?: string;
  status?: RFPStatus;
  due_date?: string | null;
  created_by?: string;
}

export interface RFPExtractedData {
  budget?: string;
  requirements?: string[];
  terms?: string;
}

export interface GenerateRFPResponse {
  message: string;
  data: {
    rfp: RFP;
    extractedData: RFPExtractedData;
  };
}

export interface CreateRFPResponse {
  message: string;
  data: RFP;
}

export interface GetAllRFPsResponse {
  message?: string;
  data: RFP[];
}

export interface GetRFPResponse {
  message?: string;
  data: RFP;
}


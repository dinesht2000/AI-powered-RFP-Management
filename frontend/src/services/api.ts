import type { Account } from '../session';
import type {
  CreateRFPInput,
  UpdateRFPInput,
  GenerateRFPResponse,
  CreateRFPResponse,
  GetAllRFPsResponse,
  GetRFPResponse,
  RFPStatus,
} from '../types/rfp';
import type {
  CreateVendorInput,
  UpdateVendorInput,
  GetAllVendorsResponse,
  GetVendorResponse,
  CreateVendorResponse,
  UpdateVendorResponse,
  DeleteVendorResponse,
  SendRFPInput,
  SendRFPResponse,
  GetVendorEmailLogsResponse,
} from '../types/vendor';
import type {
  GetProposalsResponse,
  GetProposalComparisonResponse,
} from '../types/proposal';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api';

let authorization = '';

class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public response?: unknown
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export async function fetchApi<T>(
  endpoint: string,
  options?: RequestInit
): Promise<T> {
  const url = `${API_BASE_URL}${endpoint}`;
  
  const config: RequestInit = {
    ...options,
    credentials: 'omit',
    redirect: 'error',
    headers: {
      Authorization: authorization,
      'Content-Type': 'application/json',
      ...options?.headers,
    },
  };

  // Create an AbortController for timeout
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 30000); // 30 second timeout

  try {
    const response = await fetch(url, {
      ...config,
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    // Check if response has content before trying to parse JSON
    const contentType = response.headers.get('content-type');
    let data: unknown;

    if (contentType && contentType.includes('application/json')) {
      try {
        data = await response.json();
      } catch (jsonError) {
        // If JSON parsing fails, use the response text
        const text = await response.text();
        throw new ApiError(
          text || 'Invalid JSON response from server',
          response.status,
          { raw: text }
        );
      }
    } else {
      // Non-JSON response (e.g., HTML error page, empty response)
      const text = await response.text();
      data = text ? { error: text } : { error: 'Empty response from server' };
    }

    if (!response.ok) {
      throw new ApiError(
        data && typeof data === 'object' && 'error' in data && typeof data.error === 'string'
          ? data.error : 'An error occurred',
        response.status,
        data
      );
    }

    return data as T;
  } catch (error) {
    clearTimeout(timeoutId);

    if (error instanceof ApiError) {
      throw error;
    }

    // Handle AbortError (timeout)
    if (error instanceof Error && error.name === 'AbortError') {
      throw new ApiError(
        'Request timeout. The server took too long to respond.',
        0
      );
    }

    // Handle network errors (socket hang up, connection refused, etc.)
    if (error instanceof TypeError && error.message.includes('fetch')) {
      throw new ApiError(
        'Network error. Please check if the server is running and try again.',
        0
      );
    }

    throw new ApiError(
      error instanceof Error ? error.message : 'Network error',
      0
    );
  }
}

export const api = {
  async signIn(username: string, token: string) {
    const url = new URL(API_BASE_URL, window.location.href);
    if (url.protocol !== 'https:' && !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) {
      throw new Error('Sign-in requires HTTPS outside localhost.');
    }
    const credential = 'Basic ' + btoa(username + ':' + token);
    const { data } = await fetchApi<{ data: Account }>('/session', { headers: { Authorization: credential } });
    if (!data?.username || !['admin', 'buyer', 'viewer'].includes(data.role)) {
      throw new Error('Invalid session response. Check the API server.');
    }
    authorization = credential;
    return data;
  },

  /**
   * Generate RFP from natural language
   */
  async generateRFPFromNaturalLanguage(
    naturalLanguageInput: string,
    createdBy?: string
  ): Promise<GenerateRFPResponse> {
    return fetchApi<GenerateRFPResponse>('/rfps/create', {
      method: 'POST',
      body: JSON.stringify({
        naturalLanguageInput,
        createdBy,
      }),
    });
  },

  /**
   * Create RFP manually
   */
  async createRFP(input: CreateRFPInput): Promise<CreateRFPResponse> {
    return fetchApi<CreateRFPResponse>('/rfps', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  /**
   * Get all RFPs
   */
  async getAllRFPs(status?: RFPStatus): Promise<GetAllRFPsResponse> {
    const query = status ? `?status=${status}` : '';
    return fetchApi<GetAllRFPsResponse>(`/rfps${query}`);
  },

  /**
   * Get RFP by ID
   */
  async getRFPById(id: string): Promise<GetRFPResponse> {
    return fetchApi<GetRFPResponse>(`/rfps/${id}`);
  },

  /**
   * Update RFP
   */
  async updateRFP(id: string, input: UpdateRFPInput): Promise<CreateRFPResponse> {
    return fetchApi<CreateRFPResponse>(`/rfps/${id}`, {
      method: 'PUT',
      body: JSON.stringify(input),
    });
  },

  /**
   * Delete RFP
   */
  async deleteRFP(id: string): Promise<{ message: string }> {
    return fetchApi<{ message: string }>(`/rfps/${id}`, {
      method: 'DELETE',
    });
  },

  /**
   * Vendor APIs
   */
  async getAllVendors(search?: string): Promise<GetAllVendorsResponse> {
    const query = search ? `?search=${encodeURIComponent(search)}` : '';
    return fetchApi<GetAllVendorsResponse>(`/vendors${query}`);
  },

  async getVendorById(id: string): Promise<GetVendorResponse> {
    return fetchApi<GetVendorResponse>(`/vendors/${id}`);
  },

  async createVendor(input: CreateVendorInput): Promise<CreateVendorResponse> {
    return fetchApi<CreateVendorResponse>('/vendors', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  async updateVendor(
    id: string,
    input: UpdateVendorInput
  ): Promise<UpdateVendorResponse> {
    return fetchApi<UpdateVendorResponse>(`/vendors/${id}`, {
      method: 'PUT',
      body: JSON.stringify(input),
    });
  },

  async deleteVendor(id: string): Promise<DeleteVendorResponse> {
    return fetchApi<DeleteVendorResponse>(`/vendors/${id}`, {
      method: 'DELETE',
    });
  },

  async sendRFPToVendors(input: SendRFPInput): Promise<SendRFPResponse> {
    return fetchApi<SendRFPResponse>('/vendors/send-rfp', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  async getVendorEmailLogs(
    vendorId?: string
  ): Promise<GetVendorEmailLogsResponse> {
    if (vendorId) {
      return fetchApi<GetVendorEmailLogsResponse>(`/vendors/${vendorId}/email-logs`);
    }
    return fetchApi<GetVendorEmailLogsResponse>('/vendors/email-logs');
  },

  /**
   * Proposals & comparison
   */
  async getAllProposals() {
    return fetchApi<GetProposalsResponse>('/proposals?summary=true');
  },

  async getProposalsByRfp(rfpId: string): Promise<GetProposalsResponse> {
    return fetchApi<GetProposalsResponse>(`/rfps/${rfpId}/proposals`);
  },

  async getProposalComparison(rfpId: string): Promise<GetProposalComparisonResponse> {
    return fetchApi<GetProposalComparisonResponse>(`/rfps/${rfpId}/proposals/comparison`);
  },
};

export { ApiError };


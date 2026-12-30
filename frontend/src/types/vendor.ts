export type VendorStatus = 'active' | 'inactive' | 'pending';

export interface Vendor {
  id: string;
  name: string;
  email: string;
  company_name: string;
  phone?: string | null;
  address?: string | null;
  website?: string | null;
  contact_person?: string | null;
  status: VendorStatus;
  created_at: string;
  updated_at: string;
}

export interface CreateVendorInput {
  name: string;
  email: string;
  company_name: string;
  phone?: string;
  address?: string;
  website?: string;
  contact_person?: string;
  status?: VendorStatus;
}

export interface UpdateVendorInput {
  name?: string;
  email?: string;
  company_name?: string;
  phone?: string;
  address?: string;
  website?: string;
  contact_person?: string;
  status?: VendorStatus;
}

export interface GetAllVendorsResponse {
  message?: string;
  data: Vendor[];
  count?: number;
}

export interface GetVendorResponse {
  message?: string;
  data: Vendor;
}

export interface CreateVendorResponse {
  message: string;
  data: Vendor;
}

export interface UpdateVendorResponse {
  message: string;
  data: Vendor;
}

export interface DeleteVendorResponse {
  message: string;
}

export type EmailStatus = 'queued' | 'sent' | 'delivered' | 'failed';

export interface VendorEmailLog {
  id: string;
  vendor_id: string;
  vendor_name: string;
  vendor_email: string;
  subject: string;
  status: EmailStatus;
  timestamp: string;
  message?: string;
}

export interface GetVendorEmailLogsResponse {
  message?: string;
  data: VendorEmailLog[];
}

export interface SendRFPInput {
  vendorIds: string[];
  preview: Pick<Vendor, "id" | "name" | "email">[];
  subject: string;
  body: string;
  rfpId: string;
  attachments?: string[];
}

export interface SendRFPResponse {
  message: string;
  data: {
    logs: VendorEmailLog[];
  };
}


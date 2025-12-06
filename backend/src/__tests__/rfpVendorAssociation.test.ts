import { Request, Response } from 'express';
import {
  associateVendors,
  getRFPVendors,
  removeVendorFromRFP,
} from '../controllers/rfpController';
import { RFPModel } from '../models/RFP';
import { VendorModel } from '../models/Vendor';

// Mock the models
jest.mock('../models/RFP');
jest.mock('../models/Vendor');

describe('RFP Vendor Association Controller', () => {
  let mockRequest: Partial<Request>;
  let mockResponse: Partial<Response>;
  let mockJson: jest.Mock;
  let mockStatus: jest.Mock;

  beforeEach(() => {
    mockJson = jest.fn();
    mockStatus = jest.fn().mockReturnValue({ json: mockJson });
    mockResponse = {
      status: mockStatus,
      json: mockJson,
    };
    mockRequest = {
      params: {},
      query: {},
      body: {},
      headers: {},
    };
    jest.clearAllMocks();
  });

  describe('associateVendors', () => {
    it('should associate vendors with an RFP successfully', async () => {
      const mockRFP = {
        id: 'rfp-1',
        title: 'Test RFP',
        rfp_number: 'RFP-001',
        status: 'draft',
        created_at: new Date(),
        updated_at: new Date(),
      };

      const mockVendors = [
        {
          id: 'vendor-1',
          name: 'Vendor 1',
          email: 'vendor1@example.com',
          company_name: 'Company 1',
          status: 'active',
          created_at: new Date(),
          updated_at: new Date(),
        },
        {
          id: 'vendor-2',
          name: 'Vendor 2',
          email: 'vendor2@example.com',
          company_name: 'Company 2',
          status: 'active',
          created_at: new Date(),
          updated_at: new Date(),
        },
      ];

      mockRequest.params = { id: 'rfp-1' };
      mockRequest.body = { vendor_ids: ['vendor-1', 'vendor-2'] };

      (RFPModel.findById as jest.Mock).mockResolvedValue(mockRFP);
      (VendorModel.findById as jest.Mock)
        .mockResolvedValueOnce(mockVendors[0])
        .mockResolvedValueOnce(mockVendors[1]);
      (RFPModel.associateVendors as jest.Mock).mockResolvedValue({
        associated: 2,
        skipped: 0,
      });

      await associateVendors(mockRequest as Request, mockResponse as Response);

      expect(RFPModel.findById).toHaveBeenCalledWith('rfp-1');
      expect(VendorModel.findById).toHaveBeenCalledTimes(2);
      expect(RFPModel.associateVendors).toHaveBeenCalledWith(
        'rfp-1',
        ['vendor-1', 'vendor-2'],
        undefined
      );
      expect(mockStatus).toHaveBeenCalledWith(200);
      expect(mockJson).toHaveBeenCalledWith({
        message: 'Vendors associated successfully',
        data: {
          associated: 2,
          skipped: 0,
        },
      });
    });

    it('should return 404 if RFP not found', async () => {
      mockRequest.params = { id: 'rfp-1' };
      mockRequest.body = { vendor_ids: ['vendor-1'] };

      (RFPModel.findById as jest.Mock).mockResolvedValue(null);

      await associateVendors(mockRequest as Request, mockResponse as Response);

      expect(mockStatus).toHaveBeenCalledWith(404);
      expect(mockJson).toHaveBeenCalledWith({
        error: 'RFP not found',
      });
    });

    it('should return 400 if vendor_ids is missing or invalid', async () => {
      const mockRFP = {
        id: 'rfp-1',
        title: 'Test RFP',
        rfp_number: 'RFP-001',
        status: 'draft',
        created_at: new Date(),
        updated_at: new Date(),
      };

      mockRequest.params = { id: 'rfp-1' };
      mockRequest.body = {};

      (RFPModel.findById as jest.Mock).mockResolvedValue(mockRFP);

      await associateVendors(mockRequest as Request, mockResponse as Response);

      expect(mockStatus).toHaveBeenCalledWith(400);
      expect(mockJson).toHaveBeenCalledWith({
        error: 'vendor_ids is required and must be a non-empty array',
      });
    });

    it('should return 400 if vendor not found', async () => {
      const mockRFP = {
        id: 'rfp-1',
        title: 'Test RFP',
        rfp_number: 'RFP-001',
        status: 'draft',
        created_at: new Date(),
        updated_at: new Date(),
      };

      mockRequest.params = { id: 'rfp-1' };
      mockRequest.body = { vendor_ids: ['vendor-1'] };

      (RFPModel.findById as jest.Mock).mockResolvedValue(mockRFP);
      (VendorModel.findById as jest.Mock).mockResolvedValue(null);

      await associateVendors(mockRequest as Request, mockResponse as Response);

      expect(mockStatus).toHaveBeenCalledWith(400);
      expect(mockJson).toHaveBeenCalledWith({
        error: 'Vendor with id vendor-1 not found',
      });
    });
  });

  describe('getRFPVendors', () => {
    it('should get vendors for an RFP successfully', async () => {
      const mockRFP = {
        id: 'rfp-1',
        title: 'Test RFP',
        rfp_number: 'RFP-001',
        status: 'draft',
        created_at: new Date(),
        updated_at: new Date(),
      };

      const mockVendors = [
        {
          id: 'vendor-1',
          name: 'Vendor 1',
          email: 'vendor1@example.com',
          company_name: 'Company 1',
          status: 'active',
          created_at: new Date(),
          updated_at: new Date(),
        },
      ];

      mockRequest.params = { id: 'rfp-1' };

      (RFPModel.findById as jest.Mock).mockResolvedValue(mockRFP);
      (RFPModel.getVendors as jest.Mock).mockResolvedValue(mockVendors);

      await getRFPVendors(mockRequest as Request, mockResponse as Response);

      expect(RFPModel.findById).toHaveBeenCalledWith('rfp-1');
      expect(RFPModel.getVendors).toHaveBeenCalledWith('rfp-1');
      expect(mockStatus).toHaveBeenCalledWith(200);
      expect(mockJson).toHaveBeenCalledWith({
        message: 'Vendors retrieved successfully',
        data: mockVendors,
        count: 1,
      });
    });

    it('should return 404 if RFP not found', async () => {
      mockRequest.params = { id: 'rfp-1' };

      (RFPModel.findById as jest.Mock).mockResolvedValue(null);

      await getRFPVendors(mockRequest as Request, mockResponse as Response);

      expect(mockStatus).toHaveBeenCalledWith(404);
      expect(mockJson).toHaveBeenCalledWith({
        error: 'RFP not found',
      });
    });
  });

  describe('removeVendorFromRFP', () => {
    it('should remove vendor from RFP successfully', async () => {
      const mockRFP = {
        id: 'rfp-1',
        title: 'Test RFP',
        rfp_number: 'RFP-001',
        status: 'draft',
        created_at: new Date(),
        updated_at: new Date(),
      };

      const mockVendor = {
        id: 'vendor-1',
        name: 'Vendor 1',
        email: 'vendor1@example.com',
        company_name: 'Company 1',
        status: 'active',
        created_at: new Date(),
        updated_at: new Date(),
      };

      mockRequest.params = { id: 'rfp-1', vendorId: 'vendor-1' };

      (RFPModel.findById as jest.Mock).mockResolvedValue(mockRFP);
      (VendorModel.findById as jest.Mock).mockResolvedValue(mockVendor);
      (RFPModel.removeVendor as jest.Mock).mockResolvedValue(true);

      await removeVendorFromRFP(mockRequest as Request, mockResponse as Response);

      expect(RFPModel.findById).toHaveBeenCalledWith('rfp-1');
      expect(VendorModel.findById).toHaveBeenCalledWith('vendor-1');
      expect(RFPModel.removeVendor).toHaveBeenCalledWith('rfp-1', 'vendor-1');
      expect(mockStatus).toHaveBeenCalledWith(200);
      expect(mockJson).toHaveBeenCalledWith({
        message: 'Vendor removed from RFP successfully',
      });
    });

    it('should return 404 if RFP not found', async () => {
      mockRequest.params = { id: 'rfp-1', vendorId: 'vendor-1' };

      (RFPModel.findById as jest.Mock).mockResolvedValue(null);

      await removeVendorFromRFP(mockRequest as Request, mockResponse as Response);

      expect(mockStatus).toHaveBeenCalledWith(404);
      expect(mockJson).toHaveBeenCalledWith({
        error: 'RFP not found',
      });
    });

    it('should return 404 if vendor not found', async () => {
      const mockRFP = {
        id: 'rfp-1',
        title: 'Test RFP',
        rfp_number: 'RFP-001',
        status: 'draft',
        created_at: new Date(),
        updated_at: new Date(),
      };

      mockRequest.params = { id: 'rfp-1', vendorId: 'vendor-1' };

      (RFPModel.findById as jest.Mock).mockResolvedValue(mockRFP);
      (VendorModel.findById as jest.Mock).mockResolvedValue(null);

      await removeVendorFromRFP(mockRequest as Request, mockResponse as Response);

      expect(mockStatus).toHaveBeenCalledWith(404);
      expect(mockJson).toHaveBeenCalledWith({
        error: 'Vendor not found',
      });
    });

    it('should return 404 if vendor is not associated with RFP', async () => {
      const mockRFP = {
        id: 'rfp-1',
        title: 'Test RFP',
        rfp_number: 'RFP-001',
        status: 'draft',
        created_at: new Date(),
        updated_at: new Date(),
      };

      const mockVendor = {
        id: 'vendor-1',
        name: 'Vendor 1',
        email: 'vendor1@example.com',
        company_name: 'Company 1',
        status: 'active',
        created_at: new Date(),
        updated_at: new Date(),
      };

      mockRequest.params = { id: 'rfp-1', vendorId: 'vendor-1' };

      (RFPModel.findById as jest.Mock).mockResolvedValue(mockRFP);
      (VendorModel.findById as jest.Mock).mockResolvedValue(mockVendor);
      (RFPModel.removeVendor as jest.Mock).mockResolvedValue(false);

      await removeVendorFromRFP(mockRequest as Request, mockResponse as Response);

      expect(mockStatus).toHaveBeenCalledWith(404);
      expect(mockJson).toHaveBeenCalledWith({
        error: 'Vendor is not associated with this RFP',
      });
    });
  });
});


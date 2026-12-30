import { Request, Response } from "express";
import {
  getAllVendors,
  getVendorById,
  createVendor,
  updateVendor,
  deleteVendor,
} from "../controllers/vendorController";
import { VendorModel } from "../models/Vendor";

// Mock the VendorModel
jest.mock("../models/Vendor");

describe("Vendor Controller", () => {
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

  describe("getAllVendors", () => {
    it("should return all vendors successfully", async () => {
      const mockVendors = [
        {
          id: "1",
          name: "John Smith",
          email: "john@example.com",
          company_name: "Tech Corp",
          status: "active",
          created_at: new Date(),
          updated_at: new Date(),
        },
      ];

      (VendorModel.findAll as jest.Mock).mockResolvedValue(mockVendors);

      await getAllVendors(mockRequest as Request, mockResponse as Response);

      expect(VendorModel.findAll).toHaveBeenCalledWith(undefined);
      expect(mockStatus).toHaveBeenCalledWith(200);
      expect(mockJson).toHaveBeenCalledWith({
        message: "Vendors retrieved successfully",
        data: mockVendors,
        count: 1,
      });
    });

    it("should filter vendors by status", async () => {
      const mockVendors = [
        {
          id: "1",
          name: "John Smith",
          email: "john@example.com",
          company_name: "Tech Corp",
          status: "active",
          created_at: new Date(),
          updated_at: new Date(),
        },
      ];

      mockRequest.query = { status: "active" };
      (VendorModel.findAll as jest.Mock).mockResolvedValue(mockVendors);

      await getAllVendors(mockRequest as Request, mockResponse as Response);

      expect(VendorModel.findAll).toHaveBeenCalledWith("active");
      expect(mockStatus).toHaveBeenCalledWith(200);
    });

    it("returns the filtered count for a case-insensitive company search", async () => {
      const match = { name: "Jo", email: "jo@example.com", company_name: "Acme" };
      mockRequest.query = { search: " ACME " };
      (VendorModel.findAll as jest.Mock).mockResolvedValue([
        match,
        { name: "Lou", email: "lou@example.com", company_name: "Elsewhere" },
      ]);

      await getAllVendors(mockRequest as Request, mockResponse as Response);

      expect(mockStatus).toHaveBeenCalledWith(200);
      expect(mockJson).toHaveBeenCalledWith({
        message: "Vendors retrieved successfully",
        data: [match],
        count: 1,
      });
    });

    it("should handle errors", async () => {
      const error = new Error("Database error");
      (VendorModel.findAll as jest.Mock).mockRejectedValue(error);

      await getAllVendors(mockRequest as Request, mockResponse as Response);

      expect(mockStatus).toHaveBeenCalledWith(500);
      expect(mockJson).toHaveBeenCalledWith({
        error: "Database error",
      });
    });
  });

  describe("getVendorById", () => {
    it("should return a vendor by ID", async () => {
      const mockVendor = {
        id: "1",
        name: "John Smith",
        email: "john@example.com",
        company_name: "Tech Corp",
        status: "active",
        created_at: new Date(),
        updated_at: new Date(),
      };

      mockRequest.params = { id: "1" };
      (VendorModel.findById as jest.Mock).mockResolvedValue(mockVendor);

      await getVendorById(mockRequest as Request, mockResponse as Response);

      expect(VendorModel.findById).toHaveBeenCalledWith("1");
      expect(mockStatus).toHaveBeenCalledWith(200);
      expect(mockJson).toHaveBeenCalledWith({
        message: "Vendor retrieved successfully",
        data: mockVendor,
      });
    });

    it("should return 404 if vendor not found", async () => {
      mockRequest.params = { id: "1" };
      (VendorModel.findById as jest.Mock).mockResolvedValue(null);

      await getVendorById(mockRequest as Request, mockResponse as Response);

      expect(mockStatus).toHaveBeenCalledWith(404);
      expect(mockJson).toHaveBeenCalledWith({
        error: "Vendor not found",
      });
    });
  });

  describe("createVendor", () => {
    it("should create a vendor successfully", async () => {
      const mockVendor = {
        id: "1",
        name: "John Smith",
        email: "john@example.com",
        company_name: "Tech Corp",
        status: "active",
        created_at: new Date(),
        updated_at: new Date(),
      };

      mockRequest.body = {
        name: "John Smith",
        email: "john@example.com",
        company_name: "Tech Corp",
      };

      (VendorModel.findByEmail as jest.Mock).mockResolvedValue(null);
      (VendorModel.create as jest.Mock).mockResolvedValue(mockVendor);

      await createVendor(mockRequest as Request, mockResponse as Response);

      expect(VendorModel.findByEmail).toHaveBeenCalledWith("john@example.com");
      expect(VendorModel.create).toHaveBeenCalled();
      expect(mockStatus).toHaveBeenCalledWith(201);
      expect(mockJson).toHaveBeenCalledWith({
        message: "Vendor created successfully",
        data: mockVendor,
      });
    });

    it("should return 400 if required fields are missing", async () => {
      mockRequest.body = {
        name: "John Smith",
        // email and company_name missing
      };

      await createVendor(mockRequest as Request, mockResponse as Response);

      expect(mockStatus).toHaveBeenCalledWith(400);
      expect(mockJson).toHaveBeenCalledWith({
        error: "name, email, and company_name are required",
      });
    });

    it("should return 400 if email format is invalid", async () => {
      mockRequest.body = {
        name: "John Smith",
        email: "invalid-email",
        company_name: "Tech Corp",
      };

      await createVendor(mockRequest as Request, mockResponse as Response);

      expect(mockStatus).toHaveBeenCalledWith(400);
      expect(mockJson).toHaveBeenCalledWith({
        error: "Invalid email format",
      });
    });

    it("should return 409 if vendor with email already exists", async () => {
      const existingVendor = {
        id: "1",
        name: "John Smith",
        email: "john@example.com",
        company_name: "Tech Corp",
        status: "active",
        created_at: new Date(),
        updated_at: new Date(),
      };

      mockRequest.body = {
        name: "John Smith",
        email: "john@example.com",
        company_name: "Tech Corp",
      };

      (VendorModel.findByEmail as jest.Mock).mockResolvedValue(existingVendor);

      await createVendor(mockRequest as Request, mockResponse as Response);

      expect(mockStatus).toHaveBeenCalledWith(409);
      expect(mockJson).toHaveBeenCalledWith({
        error: "Vendor with email john@example.com already exists",
      });
    });
  });

  describe("updateVendor", () => {
    it("should update a vendor successfully", async () => {
      const existingVendor = {
        id: "1",
        name: "John Smith",
        email: "john@example.com",
        company_name: "Tech Corp",
        status: "active",
        created_at: new Date(),
        updated_at: new Date(),
      };

      const updatedVendor = {
        ...existingVendor,
        name: "John Updated",
      };

      mockRequest.params = { id: "1" };
      mockRequest.body = { name: "John Updated" };

      (VendorModel.findById as jest.Mock).mockResolvedValue(existingVendor);
      (VendorModel.update as jest.Mock).mockResolvedValue(updatedVendor);

      await updateVendor(mockRequest as Request, mockResponse as Response);

      expect(VendorModel.findById).toHaveBeenCalledWith("1");
      expect(VendorModel.update).toHaveBeenCalledWith("1", {
        name: "John Updated",
      });
      expect(mockStatus).toHaveBeenCalledWith(200);
      expect(mockJson).toHaveBeenCalledWith({
        message: "Vendor updated successfully",
        data: updatedVendor,
      });
    });

    it("should return 404 if vendor not found", async () => {
      mockRequest.params = { id: "1" };
      mockRequest.body = { name: "John Updated" };

      (VendorModel.findById as jest.Mock).mockResolvedValue(null);

      await updateVendor(mockRequest as Request, mockResponse as Response);

      expect(mockStatus).toHaveBeenCalledWith(404);
      expect(mockJson).toHaveBeenCalledWith({
        error: "Vendor not found",
      });
    });

    it("should return 400 if email format is invalid", async () => {
      const existingVendor = {
        id: "1",
        name: "John Smith",
        email: "john@example.com",
        company_name: "Tech Corp",
        status: "active",
        created_at: new Date(),
        updated_at: new Date(),
      };

      mockRequest.params = { id: "1" };
      mockRequest.body = { email: "invalid-email" };

      (VendorModel.findById as jest.Mock).mockResolvedValue(existingVendor);

      await updateVendor(mockRequest as Request, mockResponse as Response);

      expect(mockStatus).toHaveBeenCalledWith(400);
      expect(mockJson).toHaveBeenCalledWith({
        error: "Invalid email format",
      });
    });

    it("should return 409 if email already exists", async () => {
      const existingVendor = {
        id: "1",
        name: "John Smith",
        email: "john@example.com",
        company_name: "Tech Corp",
        status: "active",
        created_at: new Date(),
        updated_at: new Date(),
      };

      const conflictingVendor = {
        id: "2",
        name: "Jane Doe",
        email: "jane@example.com",
        company_name: "Other Corp",
        status: "active",
        created_at: new Date(),
        updated_at: new Date(),
      };

      mockRequest.params = { id: "1" };
      mockRequest.body = { email: "jane@example.com" };

      (VendorModel.findById as jest.Mock).mockResolvedValue(existingVendor);
      (VendorModel.findByEmail as jest.Mock).mockResolvedValue(
        conflictingVendor
      );

      await updateVendor(mockRequest as Request, mockResponse as Response);

      expect(mockStatus).toHaveBeenCalledWith(409);
      expect(mockJson).toHaveBeenCalledWith({
        error: "Vendor with email jane@example.com already exists",
      });
    });
  });

  describe("deleteVendor", () => {
    it("should delete a vendor successfully", async () => {
      mockRequest.params = { id: "1" };
      (VendorModel.delete as jest.Mock).mockResolvedValue(true);

      await deleteVendor(mockRequest as Request, mockResponse as Response);

      expect(VendorModel.delete).toHaveBeenCalledWith("1");
      expect(mockStatus).toHaveBeenCalledWith(200);
      expect(mockJson).toHaveBeenCalledWith({
        message: "Vendor deleted successfully",
      });
    });

    it("should return 404 if vendor not found", async () => {
      mockRequest.params = { id: "1" };
      (VendorModel.delete as jest.Mock).mockResolvedValue(false);

      await deleteVendor(mockRequest as Request, mockResponse as Response);

      expect(mockStatus).toHaveBeenCalledWith(404);
      expect(mockJson).toHaveBeenCalledWith({
        error: "Vendor not found",
      });
    });
  });
});

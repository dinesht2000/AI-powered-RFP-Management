import { Request, Response } from "express";
import {
  RFPModel,
  CreateRFPInput,
  UpdateRFPInput,
  RFPStatus,
} from "../models/RFP";
import { VendorModel } from "../models/Vendor";
import { RFPGenerationService } from "../services/rfpGenerationService";
import { AIService } from "../services/aiService";
import { EmailService } from "../services/emailService";
import { ComparisonService } from "../services/comparisonService";
import { RecommendationService } from "../services/recommendationService";

// Initialize AI service (will throw error if API keys are not configured)
let aiService: AIService;
let rfpGenerationService: RFPGenerationService;

try {
  aiService = AIService.fromEnvironment();
  rfpGenerationService = new RFPGenerationService(aiService);
} catch (error) {
  console.warn(
    "AI service not initialized:",
    error instanceof Error ? error.message : "Unknown error"
  );
  console.warn("RFP generation from natural language will not be available");
}

// Initialize Email service
let emailService: EmailService;

try {
  emailService = EmailService.fromEnvironment();
  if (!emailService.isEmailConfigured()) {
    console.warn(
      "Email service is not configured. Email sending will be disabled."
    );
  }
} catch (error) {
  console.warn(
    "Email service not initialized:",
    error instanceof Error ? error.message : "Unknown error"
  );
  console.warn("Email sending will not be available");
}

// Initialize Comparison and Recommendation services
let comparisonService: ComparisonService;
let recommendationService: RecommendationService | null = null;

try {
  comparisonService = new ComparisonService();
  // Initialize recommendation service only if AI service is available
  if (aiService) {
    recommendationService = new RecommendationService(
      aiService,
      comparisonService
    );
  }
} catch (error) {
  console.warn(
    "Comparison service initialization issue:",
    error instanceof Error ? error.message : "Unknown error"
  );
}

/**
 * Generate RFP from natural language
 * POST /api/rfps/create
 */
export const createRFPFromNaturalLanguage = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const { naturalLanguageInput, createdBy } = req.body;
    console.log("naturalLanguageInput-->", naturalLanguageInput);

    if (!naturalLanguageInput || typeof naturalLanguageInput !== "string") {
      res.status(400).json({
        error: "naturalLanguageInput is required and must be a string",
      });
      return;
    }

    if (naturalLanguageInput.trim().length === 0) {
      res.status(400).json({
        error: "naturalLanguageInput cannot be empty",
      });
      return;
    }

    if (!rfpGenerationService) {
      res.status(503).json({
        error:
          "AI service is not configured. Please set AI_PROVIDER and corresponding API key in environment variables.",
      });
      return;
    }

    const result = await rfpGenerationService.generateRFP({
      naturalLanguageInput: naturalLanguageInput.trim(),
      createdBy: createdBy || (req.headers["x-user-id"] as string) || undefined,
    });

    res.status(201).json({
      message: "RFP generated successfully",
      data: result,
    });
  } catch (error) {
    console.error("Error generating RFP:", error);
    res.status(500).json({
      error: error instanceof Error ? error.message : "Failed to generate RFP",
    });
  }
};

/**
 * Create RFP manually (traditional endpoint)
 * POST /api/rfps
 */
export const createRFP = async (req: Request, res: Response): Promise<void> => {
  try {
    const input: CreateRFPInput = req.body;

    if (!input.title || !input.rfp_number) {
      res.status(400).json({
        error: "title and rfp_number are required",
      });
      return;
    }

    // Check if RFP number already exists
    const existingRFP = await RFPModel.findByRFPNumber(input.rfp_number);
    if (existingRFP) {
      res.status(409).json({
        error: `RFP with number ${input.rfp_number} already exists`,
      });
      return;
    }

    const rfp = await RFPModel.create({
      ...input,
      created_by:
        input.created_by || (req.headers["x-user-id"] as string) || undefined,
    });

    res.status(201).json({
      message: "RFP created successfully",
      data: rfp,
    });
  } catch (error) {
    console.error("Error creating RFP:", error);
    res.status(500).json({
      error: error instanceof Error ? error.message : "Failed to create RFP",
    });
  }
};

/**
 * Get all RFPs
 * GET /api/rfps
 */
export const getAllRFPs = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const status = req.query.status as string | undefined;

    const rfps = await RFPModel.find(
      status ? { status: status as RFPStatus } : {}
    );

    res.status(200).json({
      message: "RFPs retrieved successfully",
      data: rfps,
      count: rfps.length,
    });
  } catch (error) {
    console.error("Error fetching RFPs:", error);
    res.status(500).json({
      error: error instanceof Error ? error.message : "Failed to fetch RFPs",
    });
  }
};

/**
 * Get RFP by ID
 * GET /api/rfps/:id
 */
export const getRFPById = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const { id } = req.params;
    const rfp = await RFPModel.findById(id);

    if (!rfp) {
      res.status(404).json({
        error: "RFP not found",
      });
      return;
    }

    res.status(200).json({
      message: "RFP retrieved successfully",
      data: rfp,
    });
  } catch (error) {
    console.error("Error fetching RFP:", error);
    res.status(500).json({
      error: error instanceof Error ? error.message : "Failed to fetch RFP",
    });
  }
};

/**
 * Update RFP
 * PUT /api/rfps/:id
 */
export const updateRFP = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const input: UpdateRFPInput = req.body;

    // Check if RFP exists
    const existingRFP = await RFPModel.findById(id);
    if (!existingRFP) {
      res.status(404).json({
        error: "RFP not found",
      });
      return;
    }

    // If updating RFP number, check for conflicts
    if (input.rfp_number && input.rfp_number !== existingRFP.rfp_number) {
      const conflictingRFP = await RFPModel.findByRFPNumber(input.rfp_number);
      if (conflictingRFP) {
        res.status(409).json({
          error: `RFP with number ${input.rfp_number} already exists`,
        });
        return;
      }
    }

    const updatedRFP = await RFPModel.update(id, input);

    res.status(200).json({
      message: "RFP updated successfully",
      data: updatedRFP,
    });
  } catch (error) {
    console.error("Error updating RFP:", error);
    res.status(500).json({
      error: error instanceof Error ? error.message : "Failed to update RFP",
    });
  }
};

/**
 * Delete RFP
 * DELETE /api/rfps/:id
 */
export const deleteRFP = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const deleted = await RFPModel.delete(id);

    if (!deleted) {
      res.status(404).json({
        error: "RFP not found",
      });
      return;
    }

    res.status(200).json({
      message: "RFP deleted successfully",
    });
  } catch (error) {
    console.error("Error deleting RFP:", error);
    res.status(500).json({
      error: error instanceof Error ? error.message : "Failed to delete RFP",
    });
  }
};

/**
 * Associate vendors with an RFP
 * POST /api/rfps/:id/vendors
 */
export const associateVendors = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const { id } = req.params;
    const { vendor_ids, invited_by } = req.body;

    // Check if RFP exists
    const rfp = await RFPModel.findById(id);
    if (!rfp) {
      res.status(404).json({
        error: "RFP not found",
      });
      return;
    }

    // Validate vendor_ids
    if (!vendor_ids || !Array.isArray(vendor_ids) || vendor_ids.length === 0) {
      res.status(400).json({
        error: "vendor_ids is required and must be a non-empty array",
      });
      return;
    }

    // Validate all vendor IDs exist
    for (const vendorId of vendor_ids) {
      const vendor = await VendorModel.findById(vendorId);
      if (!vendor) {
        res.status(400).json({
          error: `Vendor with id ${vendorId} not found`,
        });
        return;
      }
    }

    const result = await RFPModel.associateVendors(
      id,
      vendor_ids,
      invited_by || (req.headers["x-user-id"] as string) || undefined
    );

    res.status(200).json({
      message: "Vendors associated successfully",
      data: {
        associated: result.associated,
        skipped: result.skipped,
      },
    });
  } catch (error) {
    console.error("Error associating vendors:", error);
    res.status(500).json({
      error:
        error instanceof Error ? error.message : "Failed to associate vendors",
    });
  }
};

/**
 * Get vendors for an RFP
 * GET /api/rfps/:id/vendors
 */
export const getRFPVendors = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const { id } = req.params;

    // Check if RFP exists
    const rfp = await RFPModel.findById(id);
    if (!rfp) {
      res.status(404).json({
        error: "RFP not found",
      });
      return;
    }

    const vendors = await RFPModel.getVendors(id);

    res.status(200).json({
      message: "Vendors retrieved successfully",
      data: vendors,
      count: vendors.length,
    });
  } catch (error) {
    console.error("Error fetching RFP vendors:", error);
    res.status(500).json({
      error: error instanceof Error ? error.message : "Failed to fetch vendors",
    });
  }
};

/**
 * Remove a vendor from an RFP
 * DELETE /api/rfps/:id/vendors/:vendorId
 */
export const removeVendorFromRFP = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const { id, vendorId } = req.params;

    // Check if RFP exists
    const rfp = await RFPModel.findById(id);
    if (!rfp) {
      res.status(404).json({
        error: "RFP not found",
      });
      return;
    }

    // Check if vendor exists
    const vendor = await VendorModel.findById(vendorId);
    if (!vendor) {
      res.status(404).json({
        error: "Vendor not found",
      });
      return;
    }

    const removed = await RFPModel.removeVendor(id, vendorId);

    if (!removed) {
      res.status(404).json({
        error: "Vendor is not associated with this RFP",
      });
      return;
    }

    res.status(200).json({
      message: "Vendor removed from RFP successfully",
    });
  } catch (error) {
    console.error("Error removing vendor from RFP:", error);
    res.status(500).json({
      error: error instanceof Error ? error.message : "Failed to remove vendor",
    });
  }
};

/**
 * Send RFP to selected vendors via email
 * POST /api/rfps/:id/send
 */
export const sendRFP = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { vendor_ids, sender_name, sender_email, company_name } = req.body;

    // Check if RFP exists
    const rfp = await RFPModel.findById(id);
    if (!rfp) {
      res.status(404).json({
        error: "RFP not found",
      });
      return;
    }

    // Check if email service is configured
    if (!emailService || !emailService.isEmailConfigured()) {
      res.status(503).json({
        error:
          "Email service is not configured. Please set email configuration in environment variables.",
      });
      return;
    }

    // Get vendors to send to
    let vendorsToSend: any[] = [];

    if (vendor_ids && Array.isArray(vendor_ids) && vendor_ids.length > 0) {
      // Send to specific vendors
      for (const vendorId of vendor_ids) {
        const vendor = await VendorModel.findById(vendorId);
        if (!vendor) {
          res.status(400).json({
            error: `Vendor with id ${vendorId} not found`,
          });
          return;
        }
        vendorsToSend.push(vendor);
      }
    } else {
      // Send to all associated vendors
      vendorsToSend = await RFPModel.getVendors(id);

      if (vendorsToSend.length === 0) {
        res.status(400).json({
          error:
            "No vendors associated with this RFP. Please associate vendors first.",
        });
        return;
      }
    }

    // Send emails to all vendors
    const results = await Promise.allSettled(
      vendorsToSend.map((vendor) =>
        emailService.sendRFPEmail({
          rfp,
          vendor,
          senderName: sender_name,
          senderEmail: sender_email,
          companyName: company_name,
        })
      )
    );

    // Process results
    const sent: string[] = [];
    const failed: Array<{
      vendor_id: string;
      vendor_name: string;
      error?: string;
    }> = [];

    results.forEach((result, index) => {
      const vendor = vendorsToSend[index];
      if (result.status === "fulfilled" && result.value.success) {
        sent.push(vendor.id);
      } else {
        const error =
          result.status === "fulfilled"
            ? result.value.error
            : result.reason instanceof Error
            ? result.reason.message
            : "Unknown error";
        failed.push({
          vendor_id: vendor.id,
          vendor_name: vendor.name,
          error,
        });
      }
    });

    // Update RFP status to 'sent' if at least one email was sent successfully
    if (sent.length > 0 && rfp.status === "draft") {
      await RFPModel.update(id, { status: "sent" });
    }

    res.status(200).json({
      message: `RFP sent to ${sent.length} vendor(s)${
        failed.length > 0 ? `, ${failed.length} failed` : ""
      }`,
      data: {
        total: vendorsToSend.length,
        sent: sent.length,
        failed: failed.length,
        sent_vendor_ids: sent,
        failed_vendors: failed,
      },
    });
  } catch (error) {
    console.error("Error sending RFP:", error);
    res.status(500).json({
      error: error instanceof Error ? error.message : "Failed to send RFP",
    });
  }
};

/**
 * Compare proposals for an RFP
 * GET /api/rfps/:id/compare
 */
export const compareProposals = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const { id } = req.params;

    // Check if RFP exists
    const rfp = await RFPModel.findById(id);
    if (!rfp) {
      res.status(404).json({
        error: "RFP not found",
      });
      return;
    }

    // Compare proposals
    const comparison = await comparisonService.compareProposals(id);

    res.status(200).json({
      message: "Proposal comparison retrieved successfully",
      data: comparison,
    });
  } catch (error) {
    console.error("Error comparing proposals:", error);
    res.status(500).json({
      error:
        error instanceof Error ? error.message : "Failed to compare proposals",
    });
  }
};

/**
 * Get AI recommendation for an RFP
 * GET /api/rfps/:id/recommendation
 */
export const getRecommendation = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const { id } = req.params;

    // Check if RFP exists
    const rfp = await RFPModel.findById(id);
    if (!rfp) {
      res.status(404).json({
        error: "RFP not found",
      });
      return;
    }

    // Check if recommendation service is available
    if (!recommendationService) {
      res.status(503).json({
        error:
          "AI service is not configured. Please set AI_PROVIDER and corresponding API key in environment variables.",
      });
      return;
    }

    // Generate recommendation
    const recommendation = await recommendationService.generateRecommendation(
      id
    );

    res.status(200).json({
      message: "Recommendation generated successfully",
      data: recommendation,
    });
  } catch (error) {
    console.error("Error generating recommendation:", error);
    res.status(500).json({
      error:
        error instanceof Error
          ? error.message
          : "Failed to generate recommendation",
    });
  }
};

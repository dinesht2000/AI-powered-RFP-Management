import { Decision } from "../models/Decision";
import { Request, Response } from "express";
import { z } from "zod";
import {
  RFPModel,
  RFPStatus,
} from "../models/RFP";
import { VendorModel } from "../models/Vendor";
import { RFPGenerationService } from "../services/rfpGenerationService";
import { AIService } from "../services/aiService";
import { ComparisonService } from "../services/comparisonService";
import { RecommendationService } from "../services/recommendationService";

// Initialize AI service (will throw error if API keys are not configured)
let aiService: AIService | undefined;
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
    const { naturalLanguageInput } = req.body;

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
      createdBy: res.locals.user.username,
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
const rfpFields = z.object({
  title: z.string().trim().min(1).max(250).regex(/^[^\r\n]+$/),
  rfp_number: z.string().trim().min(1).max(100).regex(/^[^\r\n]+$/),
  description: z.string().max(100000).nullish(),
  status: z.enum(["draft", "sent", "in_review", "closed", "cancelled"]).optional(),
  due_date: z.union([z.iso.date(), z.iso.datetime({ offset: true })]).transform(date => new Date(date)).nullish(),
});

export const createRFP = async (req: Request, res: Response): Promise<void> => {
  try {
    const parsed = rfpFields.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Check title, rfp_number, description, status and due_date." });
      return;
    }
    const input = parsed.data;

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
      created_by: res.locals.user.username,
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
    const parsed = rfpFields.partial().extend({expectedUpdatedAt:z.iso.datetime().optional()}).safeParse(req.body);
    if (!parsed.success || !Object.keys(parsed.data).length) {
      res.status(400).json({ error: "Provide valid RFP fields to update." });
      return;
    }
    const {expectedUpdatedAt, ...input} = parsed.data;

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

    const updatedRFP = await RFPModel.findOneAndUpdate(
      {_id:id, ...(expectedUpdatedAt ? {updated_at:new Date(expectedUpdatedAt)} : {})},
      {$set:input}, {new:true,runValidators:true}
    );
    if (!updatedRFP) {
      res.status(409).json({error:"The RFP changed. Reload it before editing."});
      return;
    }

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
    if (await Decision.exists({rfpId:id})) {
      res.status(409).json({error: "This RFP has decision history. Close it instead of deleting it."});
      return;
    }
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
    const { vendor_ids } = req.body;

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
      res.locals?.user?.username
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

export { sendRFPToVendors as sendRFP } from "./vendorController";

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

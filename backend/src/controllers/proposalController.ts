import { Request, Response } from "express";
import {
  ProposalModel,
  CreateProposalInput,
  UpdateProposalInput,
} from "../models/Proposal";
import { RFPModel } from "../models/RFP";
import { VendorModel } from "../models/Vendor";
import { EmailLogModel } from "../models/EmailLog";
import { ProposalParsingService } from "../services/proposalParsingService";
import { AIService } from "../services/aiService";

// Initialize AI service (will throw error if API keys are not configured)
let aiService: AIService;
let proposalParsingService: ProposalParsingService;

try {
  aiService = AIService.fromEnvironment();
  proposalParsingService = new ProposalParsingService(aiService);
} catch (error) {
  console.warn(
    "AI service not initialized:",
    error instanceof Error ? error.message : "Unknown error"
  );
  console.warn("Proposal parsing will not be available");
}

/**
 * Parse proposal from email content
 * POST /api/proposals/parse
 */
export const parseProposal = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const {
      email_body,
      email_subject,
      attachments,
      rfp_id,
      vendor_id,
      email_log_id,
    } = req.body;

    // Validate required fields
    if (!email_body || typeof email_body !== "string") {
      res.status(400).json({
        error: "email_body is required and must be a string",
      });
      return;
    }

    if (!rfp_id || typeof rfp_id !== "string") {
      res.status(400).json({
        error: "rfp_id is required and must be a string",
      });
      return;
    }

    if (!vendor_id || typeof vendor_id !== "string") {
      res.status(400).json({
        error: "vendor_id is required and must be a string",
      });
      return;
    }

    // Validate RFP exists
    const rfp = await RFPModel.findById(rfp_id);
    if (!rfp) {
      res.status(404).json({
        error: "RFP not found",
      });
      return;
    }

    // Validate vendor exists
    const vendor = await VendorModel.findById(vendor_id);
    if (!vendor) {
      res.status(404).json({
        error: "Vendor not found",
      });
      return;
    }

    if (!proposalParsingService) {
      res.status(503).json({
        error:
          "AI service is not configured. Please set AI_PROVIDER and corresponding API key in environment variables.",
      });
      return;
    }

    const result = await proposalParsingService.parseProposal({
      emailBody: email_body,
      emailSubject: email_subject,
      attachments: attachments || undefined,
      rfpId: rfp_id,
      vendorId: vendor_id,
      emailLogId: email_log_id,
    });

    res.status(200).json({
      message: "Proposal parsed successfully",
      data: result,
    });
  } catch (error) {
    console.error("Error parsing proposal:", error);
    res.status(500).json({
      error:
        error instanceof Error ? error.message : "Failed to parse proposal",
    });
  }
};

/**
 * Parse proposal from email log ID
 * POST /api/proposals/parse/email/:emailLogId
 */
export const parseProposalFromEmailLog = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const { emailLogId } = req.params;
    const { rfp_id, vendor_id } = req.body;

    // Validate required fields
    if (!rfp_id || typeof rfp_id !== "string") {
      res.status(400).json({
        error: "rfp_id is required and must be a string",
      });
      return;
    }

    if (!vendor_id || typeof vendor_id !== "string") {
      res.status(400).json({
        error: "vendor_id is required and must be a string",
      });
      return;
    }

    // Get email log
    const emailLog = await EmailLogModel.findById(emailLogId);
    if (!emailLog) {
      res.status(404).json({
        error: "Email log not found",
      });
      return;
    }

    // Validate RFP exists
    const rfp = await RFPModel.findById(rfp_id);
    if (!rfp) {
      res.status(404).json({
        error: "RFP not found",
      });
      return;
    }

    // Validate vendor exists
    const vendor = await VendorModel.findById(vendor_id);
    if (!vendor) {
      res.status(404).json({
        error: "Vendor not found",
      });
      return;
    }

    if (!proposalParsingService) {
      res.status(503).json({
        error:
          "AI service is not configured. Please set AI_PROVIDER and corresponding API key in environment variables.",
      });
      return;
    }

    const result = await proposalParsingService.parseProposalFromEmailLog(
      emailLog,
      rfp_id,
      vendor_id
    );

    // Update email log with proposal ID
    await EmailLogModel.update(emailLogId, {
      // Note: EmailLogModel.update doesn't support proposal_id, but we can add it if needed
    });

    res.status(200).json({
      message: "Proposal parsed successfully from email log",
      data: result,
    });
  } catch (error) {
    console.error("Error parsing proposal from email log:", error);
    res.status(500).json({
      error:
        error instanceof Error ? error.message : "Failed to parse proposal",
    });
  }
};

/**
 * Create proposal manually (traditional endpoint)
 * POST /api/proposals
 */
export const createProposal = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const input: CreateProposalInput = req.body;

    if (!input.rfp_id || !input.vendor_id) {
      res.status(400).json({
        error: "rfp_id and vendor_id are required",
      });
      return;
    }

    // Check if RFP exists
    const rfp = await RFPModel.findById(input.rfp_id);
    if (!rfp) {
      res.status(404).json({
        error: "RFP not found",
      });
      return;
    }

    // Check if vendor exists
    const vendor = await VendorModel.findById(input.vendor_id);
    if (!vendor) {
      res.status(404).json({
        error: "Vendor not found",
      });
      return;
    }

    // Check if proposal already exists
    const existingProposal = await ProposalModel.findByRFPAndVendor(
      input.rfp_id,
      input.vendor_id
    );
    if (existingProposal) {
      res.status(409).json({
        error: "Proposal already exists for this RFP and vendor",
      });
      return;
    }

    const proposal = await ProposalModel.create(input);

    res.status(201).json({
      message: "Proposal created successfully",
      data: proposal,
    });
  } catch (error) {
    console.error("Error creating proposal:", error);
    res.status(500).json({
      error:
        error instanceof Error ? error.message : "Failed to create proposal",
    });
  }
};

/**
 * Get all proposals
 * GET /api/proposals
 */
export const getAllProposals = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const status = req.query.status as string | undefined;
    const rfp_id = req.query.rfp_id as string | undefined;
    const vendor_id = req.query.vendor_id as string | undefined;

    let proposals;

    if (rfp_id) {
      proposals = await ProposalModel.findByRFPId(rfp_id);
    } else if (vendor_id) {
      proposals = await ProposalModel.findByVendorId(vendor_id);
    } else {
      proposals = await ProposalModel.find(status as any);
    }

    // Filter by status if provided
    if (status && !rfp_id && !vendor_id) {
      proposals = proposals.filter((p) => p.status === status);
    }

    res.status(200).json({
      message: "Proposals retrieved successfully",
      data: proposals,
      count: proposals.length,
    });
  } catch (error) {
    console.error("Error fetching proposals:", error);
    res.status(500).json({
      error:
        error instanceof Error ? error.message : "Failed to fetch proposals",
    });
  }
};

/**
 * Get proposal by ID
 * GET /api/proposals/:id
 */
export const getProposalById = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const { id } = req.params;
    const includeRelations = req.query.include === "relations";

    let proposal;
    if (includeRelations) {
      proposal = await ProposalModel.findByIdWithRelations(id);
    } else {
      proposal = await ProposalModel.findById(id);
    }

    if (!proposal) {
      res.status(404).json({
        error: "Proposal not found",
      });
      return;
    }

    res.status(200).json({
      message: "Proposal retrieved successfully",
      data: proposal,
    });
  } catch (error) {
    console.error("Error fetching proposal:", error);
    res.status(500).json({
      error:
        error instanceof Error ? error.message : "Failed to fetch proposal",
    });
  }
};

/**
 * Update proposal
 * PUT /api/proposals/:id
 */
export const updateProposal = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const { id } = req.params;
    const input: UpdateProposalInput = req.body;

    // Check if proposal exists
    const existingProposal = await ProposalModel.findById(id);
    if (!existingProposal) {
      res.status(404).json({
        error: "Proposal not found",
      });
      return;
    }

    const updatedProposal = await ProposalModel.update(id, input);

    res.status(200).json({
      message: "Proposal updated successfully",
      data: updatedProposal,
    });
  } catch (error) {
    console.error("Error updating proposal:", error);
    res.status(500).json({
      error:
        error instanceof Error ? error.message : "Failed to update proposal",
    });
  }
};

/**
 * Delete proposal
 * DELETE /api/proposals/:id
 */
export const deleteProposal = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const { id } = req.params;
    const deleted = await ProposalModel.delete(id);

    if (!deleted) {
      res.status(404).json({
        error: "Proposal not found",
      });
      return;
    }

    res.status(200).json({
      message: "Proposal deleted successfully",
    });
  } catch (error) {
    console.error("Error deleting proposal:", error);
    res.status(500).json({
      error:
        error instanceof Error ? error.message : "Failed to delete proposal",
    });
  }
};

/**
 * Get proposals by RFP ID
 * GET /api/proposals/rfp/:rfpId
 */
export const getProposalsByRFP = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const { rfpId } = req.params;

    // Check if RFP exists
    const rfp = await RFPModel.findById(rfpId);
    if (!rfp) {
      res.status(404).json({
        error: "RFP not found",
      });
      return;
    }

    const proposals = await ProposalModel.findByRFPId(rfpId);

    res.status(200).json({
      message: "Proposals retrieved successfully",
      data: proposals,
      count: proposals.length,
    });
  } catch (error) {
    console.error("Error fetching proposals by RFP:", error);
    res.status(500).json({
      error:
        error instanceof Error ? error.message : "Failed to fetch proposals",
    });
  }
};

/**
 * Get proposals by Vendor ID
 * GET /api/proposals/vendor/:vendorId
 */
export const getProposalsByVendor = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const { vendorId } = req.params;

    // Check if vendor exists
    const vendor = await VendorModel.findById(vendorId);
    if (!vendor) {
      res.status(404).json({
        error: "Vendor not found",
      });
      return;
    }

    const proposals = await ProposalModel.findByVendorId(vendorId);

    res.status(200).json({
      message: "Proposals retrieved successfully",
      data: proposals,
      count: proposals.length,
    });
  } catch (error) {
    console.error("Error fetching proposals by vendor:", error);
    res.status(500).json({
      error:
        error instanceof Error ? error.message : "Failed to fetch proposals",
    });
  }
};

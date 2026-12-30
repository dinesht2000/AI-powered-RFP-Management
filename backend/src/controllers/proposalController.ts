import { z } from "zod";
import { Request, Response } from "express";
import {
  ProposalModel,
} from "../models/Proposal";
import { RFPModel, RFPVendorModel } from "../models/RFP";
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

    if (await ProposalModel.exists({rfp_id, vendor_id})) {
      res.status(409).json({error: "This vendor already has a proposal for the RFP."});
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

    if (emailLog.status !== "received" || emailLog.rfp_id?.toString() !== rfp_id ||
        emailLog.vendor_id?.toString() !== vendor_id || emailLog.proposal_id) {
      res.status(409).json({ error: "Check the inbox match and existing proposal first." });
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

    if (vendor.email.toLowerCase() !== emailLog.sender_email?.toLowerCase() ||
        !["sent", "in_review"].includes(rfp.status) ||
        !await RFPVendorModel.exists({ rfp_id, vendor_id, status: { $in: ["invited", "accepted"] } })) {
      res.status(409).json({ error: "Sender must match an invited vendor on an open RFP." });
      return;
    }

    const existing = await ProposalModel.findByRFPAndVendor(rfp_id, vendor_id);
    if (existing && existing.source_email_id?.toString() !== emailLog.id) {
      res.status(409).json({error: "Review the existing proposal before adding another."});
      return;
    }
    const manual = req.body.manual === true;
    if (!existing && !manual && !proposalParsingService) {
      res.status(503).json({error: "AI is unavailable. Review the quote manually."});
      return;
    }
    // A retry after a successful insert can repair the inbox link without invoking AI again.
    let result;
    if (existing) {
      result = {proposal:existing};
    } else if (manual) {
      result = {proposal: await ProposalModel.create({
        rfp_id, vendor_id, source_email_id:emailLog.id, proposal_text:emailLog.body,
        status:"pending", submitted_at:emailLog.received_at,
      })};
    } else {
      result = await proposalParsingService.parseProposalFromEmailLog(emailLog, rfp_id, vendor_id);
    }
    const linked = await EmailLogModel.updateOne({
      _id:emailLogId, rfp_id, vendor_id, proposal_id:null,
    }, {proposal_id:result.proposal.id});
    if (!linked.matchedCount) {
      res.status(409).json({error:"Message changed. Refresh the inbox."});
      return;
    }

    res.status(200).json({
      message: "Proposal parsed successfully from email log",
      data: result,
    });
  } catch (error) {
    if ((error as {code?:number}).code === 11000) {
      res.status(409).json({error:"A proposal was already stored. Refresh the inbox."});
      return;
    }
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
const objectId = z.string().regex(/^[a-f0-9]{24}$/i);
const proposalStatus = z.enum(["pending", "submitted", "under_review", "accepted", "rejected"]);
const proposalFields = z.object({
  status: proposalStatus.optional(),
  proposal_document_url: z.string().max(2048).nullish(),
  proposal_text: z.string().max(1000000).nullish(),
  submitted_at: z.iso.datetime({offset: true}).transform(s => new Date(s)).optional(),
  notes: z.string().max(10000).optional(),
});
const newProposal = proposalFields.extend({rfp_id: objectId, vendor_id: objectId});

export const createProposal = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const parsed = newProposal.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: "Check the RFP, vendor and proposal fields."});
      return;
    }
    const input = parsed.data;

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

    const proposal = await ProposalModel.create({
      ...input, ...(input.status && input.status !== "pending"
        ? {reviewed_by:res.locals.user.username,reviewed_at:new Date()} : {}),
    });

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
    const filters = z.object({
      status: proposalStatus.optional(), rfp_id: objectId.optional(), vendor_id: objectId.optional(),
    }).safeParse(req.query);
    if (!filters.success) {
      res.status(400).json({error: "Invalid proposal filters."});
      return;
    }
    const query = ProposalModel.find(filters.data).sort({created_at: -1});
    if (req.query.summary === "true") query.select("rfp_id vendor_id status");
    const proposals = await query;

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
    const fields = proposalFields.extend({
      expectedUpdatedAt: z.iso.datetime().optional(),
    }).safeParse(req.body);
    if (!fields.success || !Object.keys(fields.data).length || !objectId.safeParse(id).success) {
      res.status(400).json({error: "Invalid proposal update."});
      return;
    }
    const {expectedUpdatedAt, ...updates} = fields.data;
    const review = fields.data.status && fields.data.status !== "pending"
      ? {reviewed_at: new Date(), reviewed_by: res.locals.user.username}
      : updates.proposal_text !== undefined || updates.status === "pending"
        ? {status:"pending",reviewed_at:null,reviewed_by:null} : {};
    const updatedProposal = await ProposalModel.findOneAndUpdate({
      _id:id, ...(expectedUpdatedAt ? {updated_at: new Date(expectedUpdatedAt)} : {}),
    }, {
      $set: {...updates, ...review},
    }, {new: true, runValidators: true});
    if (!updatedProposal && expectedUpdatedAt) {
      res.status(409).json({error: "Quote changed. Reopen it before confirming."});
      return;
    }
    if (!updatedProposal) {
      res.status(404).json({error: "Proposal not found"});
      return;
    }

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
    if (await EmailLogModel.exists({proposal_id:id})) {
      res.status(409).json({error:"This proposal is linked to the inbox. Retain it for review."});
      return;
    }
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

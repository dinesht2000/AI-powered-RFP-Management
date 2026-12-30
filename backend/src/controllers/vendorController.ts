import { z } from "zod";
import { Request, Response } from "express";
import {
  VendorModel,
  VendorStatus,
} from "../models/Vendor";
import { EmailLogModel, EmailLog } from "../models/EmailLog";
import { EmailService } from "../services/emailService";
import { RFPModel } from "../models/RFP";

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

/**
 * Get all vendors
 * GET /api/vendors
 */
export const getAllVendors = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const status = req.query.status as string | undefined;
    const search = req.query.search as string | undefined;
    
    let vendors = await VendorModel.findAll(status as VendorStatus | undefined);
    
    // Apply search filter if provided
    if (search && search.trim()) {
      const searchLower = search.toLowerCase().trim();
      vendors = vendors.filter((vendor) => 
        vendor.name.toLowerCase().includes(searchLower) ||
        vendor.email.toLowerCase().includes(searchLower) ||
        vendor.company_name.toLowerCase().includes(searchLower) ||
        (vendor.contact_person && vendor.contact_person.toLowerCase().includes(searchLower))
      );
    }

    res.status(200).json({
      message: "Vendors retrieved successfully",
      data: vendors,
      count: vendors.length,
    });
  } catch (error) {
    console.error("Error fetching vendors:", error);
    res.status(500).json({
      error: error instanceof Error ? error.message : "Failed to fetch vendors",
    });
  }
};

/**
 * Get vendor by ID
 * GET /api/vendors/:id
 */
export const getVendorById = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const { id } = req.params;
    const vendor = await VendorModel.findById(id);

    if (!vendor) {
      res.status(404).json({
        error: "Vendor not found",
      });
      return;
    }

    res.status(200).json({
      message: "Vendor retrieved successfully",
      data: vendor,
    });
  } catch (error) {
    console.error("Error fetching vendor:", error);
    res.status(500).json({
      error: error instanceof Error ? error.message : "Failed to fetch vendor",
    });
  }
};

/**
 * Create a new vendor
 * POST /api/vendors
 */
const vendorFields = z.object({
  name: z.string().trim().min(1).max(250).regex(/^[^\r\n]+$/),
  email: z.string().trim().toLowerCase().pipe(z.email()),
  company_name: z.string().trim().min(1).max(250),
  phone: z.string().max(100).optional(),
  address: z.string().max(2000).optional(),
  website: z.string().max(2000).optional(),
  contact_person: z.string().max(250).optional(),
  status: z.enum(["active", "inactive", "pending"]).optional(),
});

export const createVendor = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const parsed = vendorFields.safeParse(req.body);
    if (!parsed.success) {
      const missing = !req.body?.name || !req.body?.email || !req.body?.company_name;
      res.status(400).json({error: missing ? "name, email, and company_name are required" :
        parsed.error.issues.some(issue => issue.path[0] === "email") ? "Invalid email format" : "Invalid vendor fields"});
      return;
    }
    const input = parsed.data;

    // Check if vendor with email already exists
    const existingVendor = await VendorModel.findByEmail(input.email);
    if (existingVendor) {
      res.status(409).json({
        error: `Vendor with email ${input.email} already exists`,
      });
      return;
    }

    const vendor = await VendorModel.create(input);

    res.status(201).json({
      message: "Vendor created successfully",
      data: vendor,
    });
  } catch (error) {
    console.error("Error creating vendor:", error);
    res.status(500).json({
      error: error instanceof Error ? error.message : "Failed to create vendor",
    });
  }
};

/**
 * Update a vendor
 * PUT /api/vendors/:id
 */
export const updateVendor = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const { id } = req.params;
    const parsed = vendorFields.partial().safeParse(req.body);
    if (!parsed.success || !Object.keys(parsed.data).length) {
      res.status(400).json({error: !parsed.success && parsed.error.issues.some(issue => issue.path[0] === "email")
        ? "Invalid email format" : "Invalid vendor fields"});
      return;
    }
    const input = parsed.data;

    // Check if vendor exists
    const existingVendor = await VendorModel.findById(id);
    if (!existingVendor) {
      res.status(404).json({
        error: "Vendor not found",
      });
      return;
    }

    if (input.email && input.email !== existingVendor.email.toLowerCase() && await VendorModel.findByEmail(input.email)) {
      res.status(409).json({error: `Vendor with email ${input.email} already exists`});
      return;
    }

    const updatedVendor = await VendorModel.update(id, input);

    res.status(200).json({
      message: "Vendor updated successfully",
      data: updatedVendor,
    });
  } catch (error) {
    console.error("Error updating vendor:", error);
    res.status(500).json({
      error: error instanceof Error ? error.message : "Failed to update vendor",
    });
  }
};

/**
 * Delete a vendor
 * DELETE /api/vendors/:id
 */
export const deleteVendor = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const { id } = req.params;
    const deleted = await VendorModel.delete(id);

    if (!deleted) {
      res.status(404).json({
        error: "Vendor not found",
      });
      return;
    }

    res.status(200).json({
      message: "Vendor deleted successfully",
    });
  } catch (error) {
    console.error("Error deleting vendor:", error);
    res.status(500).json({
      error: error instanceof Error ? error.message : "Failed to delete vendor",
    });
  }
};

/**
 * Get vendor email logs
 * GET /api/vendors/email-logs
 * GET /api/vendors/:id/email-logs
 */
export const getVendorEmailLogs = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const vendorId = req.params.id || req.query.vendor_id as string | undefined;
    
    const emails = await EmailLogModel.find({
      status: { $ne: "received" }, vendor_id: vendorId || { $ne: null },
    }).select("-body -attachments_json -raw_email_data").sort({ sent_at: -1 });
    res.json({ data: emails.map(publicLog) });
  } catch {
    res.status(500).json({ error: "Failed to fetch email logs" });
  }
};

function publicLog(log: EmailLog) {
  return {
    id: log.id, vendor_id: log.vendor_id?.toString(), rfp_id: log.rfp_id?.toString(),
    vendor_name: log.recipient_name, vendor_email: log.recipient_email,
    subject: log.subject, status: log.status === "pending" ? "queued" : log.status,
    timestamp: log.sent_at.toISOString(), message: log.error_message || undefined,
    message_id: log.message_id,
  };
}

const id = z.string().regex(/^[a-f0-9]{24}$/i);
const recipients = z.array(id).min(1).max(100);
const sendOptions = z.object({
  vendorIds: recipients, rfpId: id.optional(),
  preview: z.array(z.object({ id, name: z.string(), email: z.email() })).max(100).optional(),
  subject: z.string().trim().min(1).max(250).regex(/^[^\r\n]+$/),
  body: z.string().trim().min(1).max(100000),
});
const templateOptions = z.strictObject({
  vendor_ids: recipients.optional(), sender_name: z.string().max(250).optional(),
  company_name: z.string().max(250).optional(), sender_email: z.email().optional(),
});

export const sendRFPToVendors = async (req: Request, res: Response): Promise<void> => {
  try {
    const custom = !req.params.id ? sendOptions.parse(req.body) : undefined;
    const template = req.params.id ? templateOptions.parse(req.body || {}) : undefined;
    const rfpId = custom?.rfpId || (req.params.id && id.parse(req.params.id));
    const rfp = rfpId ? await RFPModel.findById(rfpId) : undefined;
    if (rfp === null) {
      res.status(404).json({ error: "RFP not found" });
      return;
    }
    if (rfp && !["draft", "sent"].includes(rfp.status)) {
      res.status(409).json({ error: "Only draft and sent RFPs can invite vendors." });
      return;
    }
    const ids = custom?.vendorIds || template?.vendor_ids;
    const vendors = ids
      ? await VendorModel.find({ _id: { $in: ids } })
      : await RFPModel.getVendors(rfpId!);
    if (new Set(vendors.map(v => v.email.toLowerCase())).size !== vendors.length || !vendors.length || vendors.length > 100 || (ids && vendors.length !== ids.length) ||
        vendors.some(v => v.status !== "active" || !z.email().safeParse(v.email).success || /[\r\n]/.test(v.name))) {
      res.status(400).json({ error: "Select 1–100 distinct active vendors with valid email addresses." });
      return;
    }
    const preview = custom?.preview;
    if (preview && (preview.length !== vendors.length || vendors.some(v =>
        !preview.some(p => p.id === v.id && p.name === v.name && p.email === v.email)))) {
      res.status(409).json({error: "Recipients changed. Refresh and preview again."});
      return;
    }
    if (!emailService?.isEmailConfigured()) {
      res.status(503).json({ error: "Configure SMTP and EMAIL_FROM before sending." });
      return;
    }

    const actor = res.locals.user.username;
    const logs: EmailLog[] = [];
    for (let i = 0; i < vendors.length; i += 4) {
      const batch = await Promise.all(vendors.slice(i, i + 4).map(vendor =>
        emailService.sendRFPEmail({
          actor, rfp, vendor, customSubject: custom?.subject, customBody: custom?.body,
          senderName: template?.sender_name, senderEmail: template?.sender_email,
          companyName: template?.company_name,
        })
      ));
      logs.push(...batch);
    }
    const sent = logs.filter(log => log.status === "sent").map(log => String(log.vendor_id));
    if (rfp && sent.length) {
      await recordInvitations(rfp.id, sent, actor);
    }
    const failed = logs.filter(log => log.status === "failed");
    res.json({
      message: `SMTP accepted ${sent.length} of ${logs.length} messages.`,
      data: {
        logs: logs.map(publicLog), total: logs.length, sent: sent.length,
        failed: failed.length, pending: logs.length - sent.length - failed.length,
        sent_vendor_ids: sent, failed_vendors: failed.map(log => ({
          vendor_id: String(log.vendor_id), vendor_name: log.recipient_name, error: log.error_message,
        })),
      },
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      res.status(400).json({ error: "Check recipients, RFP, subject and message." });
      return;
    }
    res.status(503).json({ error: "Delivery incomplete. Review logs before retrying the identical request." });
  }
};

export async function recordInvitations(rfpId: string, ids: string[], actor: string) {
  await RFPModel.associateVendors(rfpId, ids, actor);
  await RFPModel.updateOne({ _id: rfpId, status: "draft" }, { status: "sent" });
}

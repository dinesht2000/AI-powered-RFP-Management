import { Schema, model, Model, Document, Types } from "mongoose";

export type EmailType =
  | "rfp_invitation"
  | "reminder"
  | "proposal_received"
  | "vendor_response"
  | "status_update"
  | "other";
export type EmailStatus = "sent" | "received" | "failed" | "pending";

export interface EmailAttachment {
  filename: string;
  contentType: string;
  size: number;
  contentId?: string;
  cid?: string;
}

export interface EmailLog extends Document {
  rfp_id?: Types.ObjectId | null;
  vendor_id?: Types.ObjectId | null;
  proposal_id?: Types.ObjectId | null;
  recipient_email?: string | null;
  recipient_name?: string | null;
  sender_email?: string | null;
  sender_name?: string | null;
  subject: string;
  body: string;
  email_type?: EmailType | null;
  status: EmailStatus;
  sent_at: Date;
  received_at?: Date | null;
  error_message?: string | null;
  raw_email_data?: string | null;
  attachments_json?: EmailAttachment[] | null;
  message_id?: string | null;
  dedupe_key?: string;
  actor?: string;
  created_at: Date;
}

export interface CreateEmailLogInput {
  rfp_id?: string;
  vendor_id?: string;
  proposal_id?: string;
  recipient_email?: string;
  recipient_name?: string;
  sender_email?: string;
  sender_name?: string;
  subject: string;
  body: string;
  email_type?: EmailType;
  status?: EmailStatus;
  error_message?: string;
  raw_email_data?: string;
  attachments_json?: EmailAttachment[];
  message_id?: string;
  received_at?: Date;
}

export interface UpdateEmailLogInput {
  status?: EmailStatus;
  error_message?: string;
}

// Mongoose Schema
const emailLogSchema = new Schema<EmailLog>(
  {
    rfp_id: {
      type: Schema.Types.ObjectId,
      ref: "RFP",
      default: null,
      index: true,
    },
    vendor_id: {
      type: Schema.Types.ObjectId,
      ref: "Vendor",
      default: null,
      index: true,
    },
    proposal_id: {
      type: Schema.Types.ObjectId,
      ref: "Proposal",
      default: null,
    },
    recipient_email: { type: String, default: null, index: true },
    recipient_name: { type: String, default: null },
    sender_email: { type: String, default: null, index: true },
    sender_name: { type: String, default: null },
    subject: { type: String, required: true },
    body: { type: String, required: true },
    email_type: {
      type: String,
      enum: [
        "rfp_invitation",
        "reminder",
        "proposal_received",
        "vendor_response",
        "status_update",
        "other",
      ],
      default: null,
    },
    status: {
      type: String,
      enum: ["sent", "received", "failed", "pending"],
      default: "sent",
      index: true,
    },
    sent_at: { type: Date, default: Date.now, index: true },
    received_at: { type: Date, default: null, index: true },
    error_message: { type: String, default: null },
    raw_email_data: { type: String, default: null },
    attachments_json: { type: Schema.Types.Mixed, default: null },
    dedupe_key: { type: String, unique: true, sparse: true },
    actor: String,
    message_id: { type: String, default: null, index: true },
    created_at: { type: Date, default: Date.now },
  },
  {
    timestamps: false,
    toJSON: {
      transform: function (_doc, ret) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const transformed: any = ret;
        transformed.id = transformed._id.toString();
        if (transformed.rfp_id) {
          transformed.rfp_id = transformed.rfp_id.toString();
        }
        if (transformed.vendor_id) {
          transformed.vendor_id = transformed.vendor_id.toString();
        }
        if (transformed.proposal_id) {
          transformed.proposal_id = transformed.proposal_id.toString();
        }
        delete transformed._id;
        delete transformed.__v;
        return transformed;
      },
    },
  }
);

// Interface for static methods
interface EmailLogModelInterface extends Model<EmailLog> {
  findAll(status?: EmailStatus, limit?: number): Promise<EmailLog[]>;
  findByRFPId(rfpId: string): Promise<EmailLog[]>;
  findByVendorId(vendorId: string): Promise<EmailLog[]>;
  findByProposalId(proposalId: string): Promise<EmailLog[]>;
  findByRecipientEmail(email: string): Promise<EmailLog[]>;
  findBySenderEmail(email: string): Promise<EmailLog[]>;
  findByMessageId(messageId: string): Promise<EmailLog | null>;
  findByStatus(status: EmailStatus): Promise<EmailLog[]>;
  findFailed(): Promise<EmailLog[]>;
  update(id: string, input: UpdateEmailLogInput): Promise<EmailLog | null>;
  delete(id: string): Promise<boolean>;
}

// Static methods
emailLogSchema.statics.findAll = async function (
  status?: EmailStatus,
  limit?: number
): Promise<EmailLog[]> {
  // Use Model to avoid recursion with static method name
  const Model = this as Model<EmailLog>;
  const query = status ? Model.find({ status }) : Model.find({});
  const results = await query
    .sort({ received_at: -1, sent_at: -1 })
    .limit(limit || 0)
    .exec();
  return results;
};

emailLogSchema.statics.findByRFPId = async function (
  rfpId: string
): Promise<EmailLog[]> {
  const Model = this as Model<EmailLog>;
  return Model.find({ rfp_id: rfpId }).sort({ received_at: -1, sent_at: -1 }).exec();
};

emailLogSchema.statics.findByVendorId = async function (
  vendorId: string
): Promise<EmailLog[]> {
  const Model = this as Model<EmailLog>;
  return Model.find({ vendor_id: vendorId }).sort({
    received_at: -1,
    sent_at: -1,
  }).exec();
};

emailLogSchema.statics.findByProposalId = async function (
  proposalId: string
): Promise<EmailLog[]> {
  const Model = this as Model<EmailLog>;
  return Model.find({ proposal_id: proposalId }).sort({
    received_at: -1,
    sent_at: -1,
  }).exec();
};

emailLogSchema.statics.findByRecipientEmail = async function (
  email: string
): Promise<EmailLog[]> {
  const Model = this as Model<EmailLog>;
  return Model.find({ recipient_email: email }).sort({ sent_at: -1 }).exec();
};

emailLogSchema.statics.findBySenderEmail = async function (
  email: string
): Promise<EmailLog[]> {
  const Model = this as Model<EmailLog>;
  return Model.find({ sender_email: email }).sort({
    received_at: -1,
    sent_at: -1,
  }).exec();
};

emailLogSchema.statics.findByMessageId = async function (
  messageId: string
): Promise<EmailLog | null> {
  const Model = this as Model<EmailLog>;
  return Model.findOne({ message_id: messageId }).exec();
};

emailLogSchema.statics.findByStatus = async function (
  status: EmailStatus
): Promise<EmailLog[]> {
  const Model = this as Model<EmailLog>;
  return Model.find({ status }).sort({ received_at: -1, sent_at: -1 }).exec();
};

emailLogSchema.statics.findFailed = async function (): Promise<EmailLog[]> {
  const Model = this as Model<EmailLog>;
  return Model.find({ status: "failed" }).sort({ received_at: -1, sent_at: -1 }).exec();
};

emailLogSchema.statics.update = async function (
  id: string,
  input: UpdateEmailLogInput
): Promise<EmailLog | null> {
  const Model = this as Model<EmailLog>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const updateData: any = {};
  Object.entries(input).forEach(([key, value]) => {
    if (value !== undefined) {
      // Convert camelCase to snake_case for database columns
      const dbKey = key.replace(/([A-Z])/g, "_$1").toLowerCase();
      updateData[dbKey] = value;
    }
  });

  if (Object.keys(updateData).length === 0) {
    return Model.findById(id).exec();
  }

  return Model.findByIdAndUpdate(id, updateData, {
    new: true,
    runValidators: true,
  }).exec();
};

emailLogSchema.statics.delete = async function (id: string): Promise<boolean> {
  const Model = this as Model<EmailLog>;
  const result = await Model.findByIdAndDelete(id).exec();
  return result !== null;
};

// Model
const EmailLogModel = model<EmailLog, EmailLogModelInterface>(
  "EmailLog",
  emailLogSchema
);

export { EmailLogModel };

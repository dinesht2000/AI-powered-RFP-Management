import { Schema, model, Model, Document, Types } from 'mongoose';

export type ProposalStatus = 'pending' | 'submitted' | 'under_review' | 'accepted' | 'rejected';

export interface Proposal extends Document {
  source_email_id?: Types.ObjectId;
  rfp_id: Types.ObjectId;
  vendor_id: Types.ObjectId;
  status: ProposalStatus;
  proposal_document_url?: string | null;
  proposal_text?: string | null;
  submitted_at?: Date | null;
  reviewed_at?: Date | null;
  reviewed_by?: string | null;
  notes?: string | null;
  created_at: Date;
  updated_at: Date;
}

export interface ProposalWithRelations extends Omit<Proposal, keyof Document> {
  rfp?: {
    id: string;
    title: string;
    rfp_number: string;
    status: string;
  };
  vendor?: {
    id: string;
    name: string;
    company_name: string;
    email: string;
  };
}

export interface CreateProposalInput {
  source_email_id?: string;
  rfp_id: string;
  vendor_id: string;
  status?: ProposalStatus;
  proposal_document_url?: string;
  proposal_text?: string;
  submitted_at?: Date;
}

// Mongoose Schema
const proposalSchema = new Schema<Proposal>(
  {
    source_email_id: { type: Schema.Types.ObjectId, ref: 'EmailLog', unique:true, sparse:true },
    rfp_id: { type: Schema.Types.ObjectId, ref: 'RFP', required: true, index: true },
    vendor_id: { type: Schema.Types.ObjectId, ref: 'Vendor', required: true, index: true },
    status: {
      type: String,
      enum: ['pending', 'submitted', 'under_review', 'accepted', 'rejected'],
      default: 'pending',
      index: true,
    },
    proposal_document_url: { type: String, default: null },
    proposal_text: { type: String, default: null },
    submitted_at: { type: Date, default: null },
    reviewed_at: { type: Date, default: null },
    reviewed_by: { type: String, default: null },
    notes: { type: String, default: null },
    created_at: { type: Date, default: Date.now },
    updated_at: { type: Date, default: Date.now },
  },
  {
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
    toJSON: {
      versionKey: false,
      flattenObjectIds: true,
      transform: (_doc, { _id, ...fields }) => ({ ...fields, id: _id.toString() }),
    },
  }
);

// Create unique compound index for one proposal per vendor per RFP
proposalSchema.index({ rfp_id: 1, vendor_id: 1 }, { unique: true });

// Interface for static methods
interface ProposalModelInterface extends Model<Proposal> {
  findByIdWithRelations(id: string): Promise<ProposalWithRelations | null>;
  findByRFPId(rfpId: string): Promise<Proposal[]>;
  findByVendorId(vendorId: string): Promise<Proposal[]>;
  findByRFPAndVendor(rfpId: string, vendorId: string): Promise<Proposal | null>;
  findByStatus(status: ProposalStatus): Promise<Proposal[]>;
  delete(id: string): Promise<boolean>;
}

// Static methods
proposalSchema.statics.findByIdWithRelations = async function (
  id: string
): Promise<ProposalWithRelations | null> {
  const proposal = await (this as Model<Proposal>).findById(id)
    .populate<{rfp_id: NonNullable<ProposalWithRelations['rfp']> & {_id: Types.ObjectId}}>('rfp_id', 'id title rfp_number status')
    .populate<{vendor_id: NonNullable<ProposalWithRelations['vendor']> & {_id: Types.ObjectId}}>('vendor_id', 'id name company_name email');

  if (!proposal) {
    return null;
  }

  return {
    ...proposal.toObject<Proposal>({depopulate: true}),
    rfp: proposal.rfp_id
      ? {
          id: proposal.rfp_id._id.toString(),
          title: proposal.rfp_id.title,
          rfp_number: proposal.rfp_id.rfp_number,
          status: proposal.rfp_id.status,
        }
      : undefined,
    vendor: proposal.vendor_id
      ? {
          id: proposal.vendor_id._id.toString(),
          name: proposal.vendor_id.name,
          company_name: proposal.vendor_id.company_name,
          email: proposal.vendor_id.email,
        }
      : undefined,
  };
};

proposalSchema.statics.findByRFPId = async function (rfpId: string): Promise<Proposal[]> {
  const Model = this as Model<Proposal>;
  return Model.find({ rfp_id: rfpId }).sort({ created_at: -1 }).exec();
};

proposalSchema.statics.findByVendorId = async function (vendorId: string): Promise<Proposal[]> {
  const Model = this as Model<Proposal>;
  return Model.find({ vendor_id: vendorId }).sort({ created_at: -1 }).exec();
};

proposalSchema.statics.findByRFPAndVendor = async function (
  rfpId: string,
  vendorId: string
): Promise<Proposal | null> {
  const Model = this as Model<Proposal>;
  return Model.findOne({ rfp_id: rfpId, vendor_id: vendorId }).exec();
};

proposalSchema.statics.findByStatus = async function (status: ProposalStatus): Promise<Proposal[]> {
  const Model = this as Model<Proposal>;
  return Model.find({ status }).sort({ created_at: -1 }).exec();
};

proposalSchema.statics.delete = async function (id: string): Promise<boolean> {
  const Model = this as Model<Proposal>;
  const result = await Model.findByIdAndDelete(id).exec();
  return result !== null;
};

// Model
const ProposalModel = model<Proposal, ProposalModelInterface>('Proposal', proposalSchema);

export { ProposalModel };

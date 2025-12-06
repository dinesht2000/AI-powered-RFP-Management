import { Schema, model, Model, Document, Types } from 'mongoose';

export type ProposalStatus = 'pending' | 'submitted' | 'under_review' | 'accepted' | 'rejected';

export interface Proposal extends Document {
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

export interface ProposalWithRelations extends Proposal {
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
  rfp_id: string;
  vendor_id: string;
  status?: ProposalStatus;
  proposal_document_url?: string;
  proposal_text?: string;
  submitted_at?: Date;
}

export interface UpdateProposalInput {
  status?: ProposalStatus;
  proposal_document_url?: string;
  proposal_text?: string;
  submitted_at?: Date;
  reviewed_at?: Date;
  reviewed_by?: string;
  notes?: string;
}

// Mongoose Schema
const proposalSchema = new Schema<Proposal>(
  {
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
      transform: function (doc, ret) {
        ret.id = ret._id.toString();
        if (ret.rfp_id) ret.rfp_id = ret.rfp_id.toString();
        if (ret.vendor_id) ret.vendor_id = ret.vendor_id.toString();
        delete ret._id;
        delete ret.__v;
        return ret;
      },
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
  update(id: string, input: UpdateProposalInput): Promise<Proposal | null>;
  delete(id: string): Promise<boolean>;
}

// Static methods
proposalSchema.statics.findByIdWithRelations = async function (
  id: string
): Promise<ProposalWithRelations | null> {
  const proposal = await this.findById(id)
    .populate('rfp_id', 'id title rfp_number status')
    .populate('vendor_id', 'id name company_name email');

  if (!proposal) {
    return null;
  }

  return {
    ...proposal.toObject(),
    rfp: proposal.rfp_id
      ? {
          id: (proposal.rfp_id as any)._id.toString(),
          title: (proposal.rfp_id as any).title,
          rfp_number: (proposal.rfp_id as any).rfp_number,
          status: (proposal.rfp_id as any).status,
        }
      : undefined,
    vendor: proposal.vendor_id
      ? {
          id: (proposal.vendor_id as any)._id.toString(),
          name: (proposal.vendor_id as any).name,
          company_name: (proposal.vendor_id as any).company_name,
          email: (proposal.vendor_id as any).email,
        }
      : undefined,
  } as ProposalWithRelations;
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

proposalSchema.statics.update = async function (id: string, input: UpdateProposalInput): Promise<Proposal | null> {
  const Model = this as Model<Proposal>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const updateData: any = {};
  Object.entries(input).forEach(([key, value]) => {
    if (value !== undefined) {
      // Convert camelCase to snake_case for database columns
      const dbKey = key.replace(/([A-Z])/g, '_$1').toLowerCase();
      updateData[dbKey] = value;
    }
  });

  if (Object.keys(updateData).length === 0) {
    return Model.findById(id).exec();
  }

  return Model.findByIdAndUpdate(id, updateData, { new: true, runValidators: true }).exec();
};

proposalSchema.statics.delete = async function (id: string): Promise<boolean> {
  const Model = this as Model<Proposal>;
  const result = await Model.findByIdAndDelete(id).exec();
  return result !== null;
};

// Model
const ProposalModel = model<Proposal, ProposalModelInterface>('Proposal', proposalSchema);

export { ProposalModel };

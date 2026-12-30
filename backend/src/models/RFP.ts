import { Schema, model, Model, Document, Types } from 'mongoose';
import { Vendor } from './Vendor';

export type RFPStatus = 'draft' | 'sent' | 'in_review' | 'closed' | 'cancelled';

export interface RFP extends Document {
  title: string;
  description?: string | null;
  rfp_number: string;
  status: RFPStatus;
  due_date?: Date | null;
  created_by?: string | null;
  created_at: Date;
  updated_at: Date;
}

export interface CreateRFPInput {
  title: string;
  description?: string | null;
  rfp_number: string;
  status?: RFPStatus;
  due_date?: Date | null;
  created_by?: string;
}

export interface UpdateRFPInput {
  title?: string;
  description?: string | null;
  rfp_number?: string;
  status?: RFPStatus;
  due_date?: Date | null;
  created_by?: string;
}

// RFP-Vendor Association Schema (replaces junction table)
export interface RFPVendor extends Document {
  rfp_id: Types.ObjectId;
  vendor_id: Types.ObjectId;
  invited_at: Date;
  invited_by?: string | null;
  status: 'invited' | 'accepted' | 'declined' | 'removed';
  created_at: Date;
}

const rfpVendorSchema = new Schema<RFPVendor>(
  {
    rfp_id: { type: Schema.Types.ObjectId, ref: 'RFP', required: true, index: true },
    vendor_id: { type: Schema.Types.ObjectId, ref: 'Vendor', required: true, index: true },
    invited_at: { type: Date, default: Date.now },
    invited_by: { type: String, default: null },
    status: {
      type: String,
      enum: ['invited', 'accepted', 'declined', 'removed'],
      default: 'invited',
      index: true,
    },
    created_at: { type: Date, default: Date.now },
  },
  {
    timestamps: false,
  }
);

// Create unique compound index
rfpVendorSchema.index({ rfp_id: 1, vendor_id: 1 }, { unique: true });

// Create RFPVendor model first (needed by RFP static methods)
const RFPVendorModel: Model<RFPVendor> = model<RFPVendor>('RFPVendor', rfpVendorSchema);

// Mongoose Schema
const rfpSchema = new Schema<RFP>(
  {
    title: { type: String, required: true },
    description: { type: String, default: null },
    rfp_number: { type: String, required: true, unique: true, index: true },
    status: {
      type: String,
      enum: ['draft', 'sent', 'in_review', 'closed', 'cancelled'],
      default: 'draft',
      index: true,
    },
    due_date: { type: Date, default: null },
    created_by: { type: String, default: null },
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

// Interface for static methods
interface RFPModelInterface extends Model<RFP> {
  findByStatus(status: RFPStatus): Promise<RFP[]>;
  findByRFPNumber(rfpNumber: string): Promise<RFP | null>;
  associateVendors(
    rfpId: string,
    vendorIds: string[],
    invitedBy?: string
  ): Promise<{ associated: number; skipped: number }>;
  getVendors(rfpId: string): Promise<Vendor[]>;
  removeVendor(rfpId: string, vendorId: string): Promise<boolean>;
  removeAllVendors(rfpId: string): Promise<boolean>;
  delete(id: string): Promise<boolean>;
}

// Static methods
rfpSchema.statics.findByStatus = async function (status: RFPStatus): Promise<RFP[]> {
  const Model = this as Model<RFP>;
  return Model.find({ status }).sort({ created_at: -1 }).exec();
};

rfpSchema.statics.findByRFPNumber = async function (rfpNumber: string): Promise<RFP | null> {
  const Model = this as Model<RFP>;
  return Model.findOne({ rfp_number: rfpNumber }).exec();
};

rfpSchema.statics.associateVendors = async function (
  rfpId: string,
  vendorIds: string[],
  invitedBy?: string
): Promise<{ associated: number; skipped: number }> {
  if (!vendorIds.length) return {associated:0, skipped:0};
  const result = await RFPVendorModel.bulkWrite(vendorIds.map(vendor_id => ({
    updateOne: {
      filter: {rfp_id:rfpId, vendor_id},
      update: {$setOnInsert: {invited_by:invitedBy || null, status:"invited", invited_at:new Date()}},
      upsert: true,
    },
  })));
  const associated = result.upsertedCount;
  const skipped = vendorIds.length - associated;
  return { associated, skipped };
};

rfpSchema.statics.getVendors = async function (rfpId: string): Promise<Vendor[]> {
  const associations = await RFPVendorModel.find({ rfp_id: rfpId })
    .populate('vendor_id')
    .sort({ invited_at: -1 })
    .exec();

  return associations.map((assoc) => assoc.vendor_id as unknown as Vendor).filter(Boolean);
};

rfpSchema.statics.removeVendor = async function (rfpId: string, vendorId: string): Promise<boolean> {
  const result = await RFPVendorModel.deleteOne({
    rfp_id: rfpId,
    vendor_id: vendorId,
  });
  return result.deletedCount > 0;
};

rfpSchema.statics.removeAllVendors = async function (rfpId: string): Promise<boolean> {
  const result = await RFPVendorModel.deleteMany({ rfp_id: rfpId });
  return result.deletedCount > 0;
};

rfpSchema.statics.delete = async function (id: string): Promise<boolean> {
  const Model = this as Model<RFP>;
  const result = await Model.findByIdAndDelete(id).exec();
  return result !== null;
};

// Create RFP Model
const RFPModel = model<RFP, RFPModelInterface>('RFP', rfpSchema);

export { RFPModel, RFPVendorModel };

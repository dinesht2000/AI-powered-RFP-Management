import { Schema, model, Model, Document } from "mongoose";

export type VendorStatus = "active" | "inactive" | "pending";

export interface Vendor extends Document {
  name: string;
  email: string;
  company_name: string;
  phone?: string | null;
  address?: string | null;
  website?: string | null;
  contact_person?: string | null;
  status: VendorStatus;
  created_at: Date;
  updated_at: Date;
}

export interface CreateVendorInput {
  name: string;
  email: string;
  company_name: string;
  phone?: string;
  address?: string;
  website?: string;
  contact_person?: string;
  status?: VendorStatus;
}

export interface UpdateVendorInput {
  name?: string;
  email?: string;
  company_name?: string;
  phone?: string;
  address?: string;
  website?: string;
  contact_person?: string;
  status?: VendorStatus;
}

// Interface for static methods
interface VendorModelInterface extends Model<Vendor> {
  findAll(status?: VendorStatus): Promise<Vendor[]>;
  findByStatus(status: VendorStatus): Promise<Vendor[]>;
  findByEmail(email: string): Promise<Vendor | null>;
  update(id: string, input: UpdateVendorInput): Promise<Vendor | null>;
  delete(id: string): Promise<boolean>;
}

// Mongoose Schema
const vendorSchema = new Schema<Vendor>(
  {
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true, index: true },
    company_name: { type: String, required: true },
    phone: { type: String, default: null },
    address: { type: String, default: null },
    website: { type: String, default: null },
    contact_person: { type: String, default: null },
    status: {
      type: String,
      enum: ["active", "inactive", "pending"],
      default: "active",
      index: true,
    },
    created_at: { type: Date, default: Date.now },
    updated_at: { type: Date, default: Date.now },
  },
  {
    timestamps: { createdAt: "created_at", updatedAt: "updated_at" },
    toJSON: {
      transform: function (_doc, ret) {
        ret.id = ret._id.toString();
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const transformed: any = ret;
        delete transformed._id;
        delete transformed.__v;
        return transformed;
      },
    },
  }
);

// Static methods
vendorSchema.statics.findAll = async function (
  status?: VendorStatus
): Promise<Vendor[]> {
  // Use the model's query builder directly
  const Model = this as Model<Vendor>;
  if (status) {
    return Model.find({ status }).sort({ created_at: -1 }).exec();
  }
  return Model.find({}).sort({ created_at: -1 }).exec();
};

vendorSchema.statics.findByStatus = async function (
  status: VendorStatus
): Promise<Vendor[]> {
  const Model = this as Model<Vendor>;
  return Model.find({ status }).sort({ created_at: -1 }).exec();
};

vendorSchema.statics.findByEmail = async function (
  email: string
): Promise<Vendor | null> {
  const Model = this as Model<Vendor>;
  return Model.findOne({ email }).collation({locale:"en", strength:2}).exec();
};

vendorSchema.statics.update = async function (
  id: string,
  input: UpdateVendorInput
): Promise<Vendor | null> {
  const Model = this as Model<Vendor>;
  const updateData: Record<string, unknown> = {};
  Object.entries(input).forEach(([key, value]) => {
    if (value !== undefined) {
      updateData[key] = value;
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

vendorSchema.statics.delete = async function (id: string): Promise<boolean> {
  const Model = this as Model<Vendor>;
  const result = await Model.findByIdAndDelete(id).exec();
  return result !== null;
};

// Model
const VendorModel = model<Vendor, VendorModelInterface>("Vendor", vendorSchema);

export { VendorModel };

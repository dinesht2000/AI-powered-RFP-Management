import { Schema, model } from 'mongoose';

// Append-only snapshots preserve the quote behind a decision after later edits.
export const Decision = model('Decision', new Schema({
  rfpId: { type: Schema.Types.ObjectId, required: true, index: true },
  proposalId: { type: Schema.Types.ObjectId, required: true },
  vendorName: { type: String, required: true },
  quote: { type: String, required: true },
  requestId: {type:String, unique:true, sparse:true},
  reason: { type: String, required: true, maxlength: 2000 },
  decidedBy: { type: String, required: true },
  decidedAt: { type: Date, default: Date.now },
}));

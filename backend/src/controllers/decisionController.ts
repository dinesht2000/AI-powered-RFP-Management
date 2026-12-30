import { isObjectIdOrHexString } from 'mongoose';
import { z } from 'zod';
import { asyncHandler } from '../middleware/asyncHandler';
import { Decision } from '../models/Decision';
import { RFPModel } from '../models/RFP';
import { ProposalModel } from '../models/Proposal';
import { VendorModel } from '../models/Vendor';

const input = z.object({
  requestId: z.uuid().optional(),
  proposalId: z.string().regex(/^[a-f\d]{24}$/i),
  expectedQuote: z.string().max(1000000).optional(),
  reason: z.string().trim().min(1).max(2000),
});

export const decisions = asyncHandler(async (req, res) => {
  const rfpId = req.params.id;
  if (!isObjectIdOrHexString(rfpId) || !await RFPModel.exists({ _id: rfpId })) {
    res.status(404).json({error: 'RFP not found'});
    return;
  }
  if (req.method === 'POST') {
    const parsed = input.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({error: 'Select a proposal and provide a reason of up to 2000 characters.'});
      return;
    }
    const proposal = await ProposalModel.findOne({
      _id: parsed.data.proposalId, rfp_id: rfpId,
      status: { $in: ['submitted', 'under_review', 'accepted'] },
    });
    if (parsed.data.expectedQuote !== undefined && proposal?.proposal_text !== parsed.data.expectedQuote) {
      res.status(409).json({error: 'Quote changed. Reload and review the current proposal.'});
      return;
    }
    const vendor = proposal && await VendorModel.findById(proposal.vendor_id);
    if (!proposal?.proposal_text?.trim() || !proposal.reviewed_at || !proposal.reviewed_by || !vendor) {
      res.status(409).json({error: 'Select a confirmed bid with a known vendor for this RFP.'});
      return;
    }
    const decision = {
      reason: parsed.data.reason, proposalId: parsed.data.proposalId, rfpId, vendorName: vendor.company_name || vendor.name,
      quote: proposal.proposal_text, decidedBy: res.locals.user.username,
    };
    const {requestId} = parsed.data;
    if (requestId) {
      const prior = await Decision.findOneAndUpdate({requestId}, {$setOnInsert:decision}, {upsert:true,new:true});
      if (String(prior.rfpId) !== rfpId || String(prior.proposalId) !== decision.proposalId ||
          prior.reason !== decision.reason || prior.decidedBy !== decision.decidedBy || prior.quote !== decision.quote) {
        res.status(409).json({error:'Decision request changed. Refresh the history.'});
        return;
      }
    } else {
      await Decision.create(decision);
    }
    res.status(201);
  }
  const data = await Decision.find({rfpId}).sort({decidedAt: -1, _id: -1}).lean();
  res.json({data});
});

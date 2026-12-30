import express from 'express';
import { once } from 'node:events';
import { AddressInfo } from 'node:net';
import { RFPModel } from '../models/RFP';
import { ProposalModel } from '../models/Proposal';
import { VendorModel } from '../models/Vendor';
import rfpsRouter from '../routes/rfps';

jest.mock('../services/aiService');
jest.mock('../services/emailService');

afterEach(() => jest.restoreAllMocks());

it('serves the comparison page with string IDs, original quotes and missing vendors', async () => {
  const rfp = new RFPModel({ title: 'Office', rfp_number: 'R1', __v: 1 });
  const vendor = new VendorModel({ name: 'Ada', company_name: 'Acme' });
  const quote = new ProposalModel({
    rfp_id: rfp.id, vendor_id: vendor.id, proposal_text: 'Total Price: USD 1,250\nDelivery Terms: 2 weeks',
  });
  const other = new ProposalModel({ rfp_id: rfp.id, vendor_id: new VendorModel().id });
  expect(rfp.toJSON()).toMatchObject({ id: rfp.id });
  expect(rfp.toJSON()).not.toHaveProperty('__v');
  expect(quote.toJSON()).toMatchObject({ id: quote.id, rfp_id: rfp.id, vendor_id: vendor.id });
  expect(quote.toJSON()).not.toHaveProperty('_id');

  const lookup = jest.spyOn(RFPModel, 'findById').mockResolvedValue(rfp);
  jest.spyOn(ProposalModel, 'findByRFPId').mockResolvedValue([quote, other]);
  const vendors = jest.spyOn(VendorModel, 'find').mockReturnValue(
    { select: jest.fn().mockResolvedValue([vendor]) } as unknown as ReturnType<typeof VendorModel.find>
  );

  const server = express().use('/api/rfps', rfpsRouter).listen(0, '127.0.0.1');
  try {
    await once(server, 'listening');
    const { port } = server.address() as AddressInfo;
    const response = await fetch(`http://127.0.0.1:${port}/api/rfps/${rfp.id}/proposals/comparison`);
    expect(response.status).toBe(200);
    expect(lookup).toHaveBeenCalledWith(rfp.id);
    expect(vendors).toHaveBeenCalledTimes(1);
    expect(await response.json()).toMatchObject({
      data: {
        rfpTitle: 'Office',
        proposals: [
          { proposalId: quote.id, vendorName: 'Ada', pricing: { numericPrice: 1250, totalPrice: 'USD 1,250' }, terms: { deliveryTerms: '2 weeks' } },
          { proposalId: other.id, vendorName: 'Unavailable vendor', pricing: { numericPrice: null } },
        ],
      },
    });
  } finally {
    server.close();
  }
});

import { ComparisonService } from '../services/comparisonService';
import { RecommendationService } from '../services/recommendationService';
import { AIService } from '../services/aiService';
import { ProposalParsingService } from '../services/proposalParsingService';

function comparisons(second: string, pending = false, legacy = false, rejected = false) {
  const rfp = new RFPModel({ title: 'Office', rfp_number: 'R1' });
  const vendors = [new VendorModel(), new VendorModel()];
  jest.spyOn(RFPModel, 'findById').mockResolvedValue(rfp);
  jest.spyOn(ProposalModel, 'findByRFPId').mockResolvedValue(vendors.map((v,i) => new ProposalModel({
    rfp_id: rfp.id, vendor_id: v.id, status: rejected && i ? 'rejected' : pending && i ? 'pending' : 'submitted',
    reviewed_at: legacy ? null : new Date(), reviewed_by: legacy ? null : 'buyer',
    proposal_text: 'Total Price: ' + (i ? second : 'USD 10.00'),
  })));
  jest.spyOn(VendorModel, 'find').mockReturnValue(
    { select: jest.fn().mockResolvedValue(vendors) } as unknown as ReturnType<typeof VendorModel.find>
  );
  return new ComparisonService();
}

it.each(['USD €30', 'EUR 30', '$30', '30', 'BAD 30', 'USD -30', 'USD 1,2', 'USD 30–50', 'USD 30\nTotal Price: USD 35'])(
  'withholds rankings and AI for %s', async value => {
    const service = comparisons(value);
    const result = await service.compareProposals('test');
    expect(result.rankingBlockedReason).toBeTruthy();
    expect(result.summary.averagePrice).toBeNull();
    expect(result.rankings.byPrice).toEqual([]);
    expect(result.rankings.byOverallScore).toEqual([]);
    expect(result.proposals[0].scores.overallScore).toBeUndefined();
    const ai = {generateCompletion: jest.fn()};
    await new RecommendationService(ai as unknown as AIService, service).generateRecommendation('test');
    expect(ai.generateCompletion).not.toHaveBeenCalled();
  }
);

it('ranks confirmed quotes and exposes weights', async () => {
  const result = await comparisons('USD 12.50').compareProposals('test');
  expect(result.summary.averagePrice).toBe(11.25);
  expect(result.rankings.byPrice[0]).toBe(result.proposals[0].proposalId);
  expect(result.scoringWeights.price).toBe(0.4);
});

it('requires confirmation for legacy quotes without a review record', async () => {
  expect((await comparisons('USD 20',false,true).compareProposals('test')).rankings.byOverallScore).toEqual([]);
});

it('holds pending bids for human review', async () => {
  expect((await comparisons('USD 20', true).compareProposals('test')).rankings.byOverallScore).toEqual([]);
});

it.each(['{}', '{"totalPrice":-1}', 'not JSON'])('rejects malformed extraction %s', async text => {
  const lookup = jest.spyOn(ProposalModel,'findByRFPAndVendor').mockResolvedValue(null);
  const service = new ProposalParsingService({generateCompletion: async () => text} as unknown as AIService);
  await expect(service.parseProposal({emailBody:'sample', rfpId:'test', vendorId:'test'})).rejects.toThrow(/No usable proposal fields|Invalid proposal fields|Invalid JSON/);
  expect(lookup).not.toHaveBeenCalled();
});

it('counts labelled evidence and does not mistake a following line for empty terms', async () => {
  const result = await comparisons('USD 20\nPayment Terms:\nDelivery Terms: 3 weeks\n\nLine Items:\n1. Chairs\n\nTerms and Conditions:\n1. Returns allowed\n\nContact Information:\nName: Sam').compareProposals('test');
  expect(result.proposals[1].terms.paymentTerms).toBeNull();
  expect(result.proposals[1].completeness).toMatchObject({hasLineItems:true,hasConditions:true,hasContactInfo:true});
});

it('accepts a matching currency symbol and preserves the original quote', async () => {
  const result = await comparisons('USD $50,000').compareProposals('test');
  expect(result.proposals[1].pricing).toMatchObject({numericPrice:50000,totalPrice:'USD $50,000'});
  expect(result.rankingBlockedReason).toBeUndefined();
});

it('excludes rejected bids from prices and recommendation inputs', async () => {
  const result = await comparisons('EUR 5',false,false,true).compareProposals('test');
  expect(result.summary.averagePrice).toBe(10);
  expect(result.rankings.byOverallScore).toEqual([result.proposals[0].proposalId]);
  expect(result.proposals[1].scores.overallScore).toBeUndefined();
});

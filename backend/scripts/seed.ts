import { VendorModel, CreateVendorInput } from '../src/models/Vendor';
import { RFPModel, CreateRFPInput } from '../src/models/RFP';
import { ProposalModel, CreateProposalInput } from '../src/models/Proposal';
import { EmailLogModel, CreateEmailLogInput } from '../src/models/EmailLog';
import { closeConnection, connectDatabase } from '../db/connection';

/**
 * Sample vendor data for seeding
 */
const sampleVendors: CreateVendorInput[] = [
  {
    name: 'John Smith',
    email: 'john.smith@techsolutions.com',
    company_name: 'Tech Solutions Inc.',
    phone: '+1-555-0101',
    address: '123 Tech Street, San Francisco, CA 94105',
    website: 'https://techsolutions.com',
    contact_person: 'John Smith',
    status: 'active',
  },
  {
    name: 'Sarah Johnson',
    email: 'sarah.johnson@innovatecorp.com',
    company_name: 'Innovate Corp',
    phone: '+1-555-0102',
    address: '456 Innovation Ave, New York, NY 10001',
    website: 'https://innovatecorp.com',
    contact_person: 'Sarah Johnson',
    status: 'active',
  },
  {
    name: 'Michael Chen',
    email: 'michael.chen@digitaldynamics.com',
    company_name: 'Digital Dynamics LLC',
    phone: '+1-555-0103',
    address: '789 Digital Drive, Austin, TX 78701',
    website: 'https://digitaldynamics.com',
    contact_person: 'Michael Chen',
    status: 'active',
  },
  {
    name: 'Emily Rodriguez',
    email: 'emily.rodriguez@cloudservices.com',
    company_name: 'Cloud Services Group',
    phone: '+1-555-0104',
    address: '321 Cloud Boulevard, Seattle, WA 98101',
    website: 'https://cloudservices.com',
    contact_person: 'Emily Rodriguez',
    status: 'active',
  },
  {
    name: 'David Kim',
    email: 'david.kim@enterpriseit.com',
    company_name: 'Enterprise IT Solutions',
    phone: '+1-555-0105',
    address: '654 Enterprise Way, Boston, MA 02101',
    website: 'https://enterpriseit.com',
    contact_person: 'David Kim',
    status: 'pending',
  },
  {
    name: 'Lisa Anderson',
    email: 'lisa.anderson@softwaresystems.com',
    company_name: 'Software Systems Ltd.',
    phone: '+1-555-0106',
    address: '987 Software Lane, Chicago, IL 60601',
    website: 'https://softwaresystems.com',
    contact_person: 'Lisa Anderson',
    status: 'active',
  },
];

/**
 * Sample RFP data for seeding
 */
const sampleRFPs: CreateRFPInput[] = [
  {
    title: 'Website Redesign Project',
    description: 'We are seeking proposals for a complete website redesign including modern UI/UX, responsive design, and CMS integration.',
    rfp_number: 'RFP-2024-001',
    status: 'sent',
    due_date: new Date('2024-03-15T17:00:00Z'),
    created_by: 'admin@company.com',
  },
  {
    title: 'Cloud Infrastructure Migration',
    description: 'Request for proposals to migrate our on-premise infrastructure to cloud-based solutions with high availability and scalability.',
    rfp_number: 'RFP-2024-002',
    status: 'in_review',
    due_date: new Date('2024-03-20T17:00:00Z'),
    created_by: 'admin@company.com',
  },
  {
    title: 'Mobile App Development',
    description: 'Seeking proposals for developing a cross-platform mobile application for iOS and Android with backend API integration.',
    rfp_number: 'RFP-2024-003',
    status: 'draft',
    due_date: new Date('2024-04-01T17:00:00Z'),
    created_by: 'admin@company.com',
  },
];

/**
 * Seed the database with sample data
 */
async function seedDatabase(): Promise<void> {
  try {
    console.log('🌱 Starting database seeding...');

    // Seed vendors
    console.log('📦 Seeding vendors...');
    const createdVendors = [];
    for (const vendorData of sampleVendors) {
      try {
        const existingVendor = await VendorModel.findOne({ email: vendorData.email });
        if (existingVendor) {
          console.log(`  ⚠️  Vendor ${vendorData.email} already exists, skipping...`);
          createdVendors.push(existingVendor);
        } else {
          const vendor = await VendorModel.create(vendorData);
          createdVendors.push(vendor);
          console.log(`  ✅ Created vendor: ${vendor.company_name}`);
        }
      } catch (error: any) {
        console.error(`  ❌ Error creating vendor ${vendorData.email}:`, error.message);
        throw error;
      }
    }

    // Seed RFPs
    console.log('📋 Seeding RFPs...');
    const createdRFPs = [];
    for (const rfpData of sampleRFPs) {
      try {
        const existingRFP = await RFPModel.findOne({ rfp_number: rfpData.rfp_number });
        if (existingRFP) {
          console.log(`  ⚠️  RFP ${rfpData.rfp_number} already exists, skipping...`);
          createdRFPs.push(existingRFP);
        } else {
          const rfp = await RFPModel.create(rfpData);
          createdRFPs.push(rfp);
          console.log(`  ✅ Created RFP: ${rfp.rfp_number} - ${rfp.title}`);
        }
      } catch (error: any) {
        console.error(`  ❌ Error creating RFP ${rfpData.rfp_number}:`, error.message);
        throw error;
      }
    }

    // Seed proposals (link some vendors to RFPs)
    if (createdRFPs.length > 0 && createdVendors.length > 0) {
      console.log('📝 Seeding proposals...');
      const firstRFP = createdRFPs[0];
      
      // Create proposals for first 3 vendors for the first RFP
      for (let i = 0; i < Math.min(3, createdVendors.length); i++) {
        try {
          const existingProposal = await ProposalModel.findOne({
            rfp_id: firstRFP._id,
            vendor_id: createdVendors[i]._id,
          });
          
          if (existingProposal) {
            console.log(`  ⚠️  Proposal already exists, skipping...`);
          } else {
            const proposalData: CreateProposalInput = {
              rfp_id: firstRFP._id.toString(),
              vendor_id: createdVendors[i]._id.toString(),
              status: i === 0 ? 'submitted' : 'pending',
              proposal_text: `Proposal from ${createdVendors[i].company_name} for ${firstRFP.title}`,
            };
            const proposal = await ProposalModel.create(proposalData);
            console.log(`  ✅ Created proposal for ${createdVendors[i].company_name}`);
          }
        } catch (error: any) {
          console.error(`  ❌ Error creating proposal:`, error.message);
          throw error;
        }
      }
    }

    // Seed email logs
    if (createdRFPs.length > 0 && createdVendors.length > 0) {
      console.log('📧 Seeding email logs...');
      const firstRFP = createdRFPs[0];
      
      for (let i = 0; i < Math.min(2, createdVendors.length); i++) {
        const emailLogData: CreateEmailLogInput = {
          rfp_id: firstRFP._id.toString(),
          vendor_id: createdVendors[i]._id.toString(),
          recipient_email: createdVendors[i].email,
          recipient_name: createdVendors[i].name,
          subject: `RFP Invitation: ${firstRFP.title}`,
          body: `Dear ${createdVendors[i].name},\n\nWe are pleased to invite you to submit a proposal for ${firstRFP.title}.\n\nPlease find the details attached.\n\nBest regards,\nRFP Team`,
          email_type: 'rfp_invitation',
          status: 'sent',
        };
        await EmailLogModel.create(emailLogData);
        console.log(`  ✅ Created email log for ${createdVendors[i].email}`);
      }
    }

    console.log('✅ Database seeding completed successfully!');
    console.log(`\n📊 Summary:`);
    console.log(`   - Vendors: ${createdVendors.length} created`);
    console.log(`   - RFPs: ${createdRFPs.length} created`);
  } catch (error) {
    console.error('❌ Error seeding database:', error);
    throw error;
  }
}

// Run seeding if this file is executed directly
if (require.main === module) {
  (async () => {
    try {
      await connectDatabase();
      await seedDatabase();
      await closeConnection();
      console.log('✅ Seeding complete!');
      process.exit(0);
    } catch (error) {
      console.error('❌ Seeding failed:', error);
      await closeConnection();
      process.exit(1);
    }
  })();
}

export { seedDatabase };

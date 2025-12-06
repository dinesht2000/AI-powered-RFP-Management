#!/usr/bin/env node
/**
 * Comprehensive demo seed script to populate multiple vendors, RFPs, and proposals.
 * Usage:
 *    cd frontend && API_BASE_URL=http://localhost:4000/api node scripts/seed-demo.mjs
 * 
 * This script creates:
 * - 5 vendors with diverse profiles
 * - 4 RFPs with different statuses and scenarios
 * - Simulates email sending for demo purposes
 */

const API_BASE_URL = process.env.API_BASE_URL || 'http://localhost:4000/api';

// Helper function to make API calls
async function apiCall(endpoint, method = 'GET', body = null) {
  const options = {
    method,
    headers: { 'Content-Type': 'application/json' },
  };
  
  if (body) {
    options.body = JSON.stringify(body);
  }
  
  const response = await fetch(`${API_BASE_URL}${endpoint}`, options);
  const data = await response.json();
  
  if (!response.ok) {
    throw new Error(data.error || `Failed to ${method} ${endpoint}`);
  }
  
  return data;
}

// Demo vendors with realistic data
const vendors = [
  {
    name: 'Sarah Chen',
    email: 'sarah.chen@techsolutions.com',
    company_name: 'TechSolutions Inc.',
    phone: '+1-415-555-0100',
    address: '123 Innovation Drive, San Francisco, CA 94105',
    website: 'https://techsolutions.com',
    contact_person: 'Sarah Chen',
    status: 'active',
  },
  {
    name: 'Michael Rodriguez',
    email: 'm.rodriguez@globalnetworks.io',
    company_name: 'Global Networks LLC',
    phone: '+1-212-555-0200',
    address: '456 Business Plaza, New York, NY 10001',
    website: 'https://globalnetworks.io',
    contact_person: 'Michael Rodriguez',
    status: 'active',
  },
  {
    name: 'Priya Patel',
    email: 'priya@cloudinfra.com',
    company_name: 'Cloud Infrastructure Partners',
    phone: '+1-310-555-0300',
    address: '789 Tech Boulevard, Los Angeles, CA 90001',
    website: 'https://cloudinfra.com',
    contact_person: 'Priya Patel',
    status: 'active',
  },
  {
    name: 'David Kim',
    email: 'david.kim@securenetworks.com',
    company_name: 'Secure Networks Corp',
    phone: '+1-206-555-0400',
    address: '321 Security Way, Seattle, WA 98101',
    website: 'https://securenetworks.com',
    contact_person: 'David Kim',
    status: 'active',
  },
  {
    name: 'Emma Thompson',
    email: 'emma@enterpriseit.com',
    company_name: 'Enterprise IT Solutions',
    phone: '+1-617-555-0500',
    address: '654 Corporate Center, Boston, MA 02101',
    website: 'https://enterpriseit.com',
    contact_person: 'Emma Thompson',
    status: 'pending',
  },
];

// Demo RFPs with different statuses and scenarios
const rfps = [
  {
    title: 'Office Network Infrastructure Upgrade',
    description: 'Complete refresh of network hardware, cabling, and monitoring systems for headquarters. Must support zero-trust security policies, 10Gbps backbone, and seamless integration with existing cloud infrastructure. Includes wireless access points, switches, routers, and network management tools.',
    rfp_number: 'RFP-2025-001',
    status: 'sent',
    due_date: new Date(Date.now() + 21 * 24 * 60 * 60 * 1000).toISOString(), // 21 days from now
    created_by: 'procurement@ireda.com',
  },
  {
    title: 'Cloud Migration Services',
    description: 'Seeking vendor to assist with migration of on-premises applications to AWS. Scope includes assessment, planning, migration execution, and post-migration support. Must have experience with financial services compliance requirements (SOC 2, PCI-DSS).',
    rfp_number: 'RFP-2025-002',
    status: 'in_review',
    due_date: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString(), // 14 days from now
    created_by: 'it.director@ireda.com',
  },
  {
    title: 'Cybersecurity Assessment & Penetration Testing',
    description: 'Annual security assessment including penetration testing, vulnerability scanning, and security audit. Vendor must be certified (CISSP, CEH) and provide detailed remediation recommendations. Testing should cover web applications, network infrastructure, and social engineering scenarios.',
    rfp_number: 'RFP-2025-003',
    status: 'draft',
    due_date: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(), // 30 days from now
    created_by: 'security@ireda.com',
  },
  {
    title: 'Enterprise Software Licensing & Support',
    description: 'Procurement of enterprise software licenses for productivity suite, collaboration tools, and development environments. Includes multi-year licensing agreement, technical support, and training services. Must support 500+ users across multiple locations.',
    rfp_number: 'RFP-2025-004',
    status: 'closed',
    due_date: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString(), // 7 days ago
    created_by: 'procurement@ireda.com',
  },
];

async function seed() {
  console.log(`\n🌱 Seeding comprehensive demo data against ${API_BASE_URL}\n`);
  
  const createdVendors = [];
  const createdRfps = [];
  
  try {
    // Create vendors
    console.log('📦 Creating vendors...');
    for (const vendor of vendors) {
      try {
        const response = await apiCall('/vendors', 'POST', vendor);
        createdVendors.push(response.data);
        console.log(`  ✅ Created vendor: ${vendor.company_name} (${response.data.id})`);
      } catch (error) {
        console.warn(`  ⚠️  Failed to create vendor ${vendor.company_name}: ${error.message}`);
      }
    }
    
    console.log(`\n✅ Created ${createdVendors.length} vendors\n`);
    
    // Create RFPs
    console.log('📋 Creating RFPs...');
    for (const rfp of rfps) {
      try {
        const response = await apiCall('/rfps', 'POST', rfp);
        createdRfps.push(response.data);
        console.log(`  ✅ Created RFP: ${rfp.rfp_number} - ${rfp.title} (${response.data.id})`);
      } catch (error) {
        console.warn(`  ⚠️  Failed to create RFP ${rfp.rfp_number}: ${error.message}`);
      }
    }
    
    console.log(`\n✅ Created ${createdRfps.length} RFPs\n`);
    
    // Simulate sending RFP to vendors (for demo purposes)
    if (createdRfps.length > 0 && createdVendors.length > 0) {
      const firstRfp = createdRfps[0];
      const activeVendors = createdVendors.filter(v => v.status === 'active').slice(0, 3);
      
      if (activeVendors.length > 0) {
        console.log(`📧 Simulating RFP email send for ${firstRfp.rfp_number}...`);
        try {
          const emailPayload = {
            vendorIds: activeVendors.map(v => v.id),
            subject: `Invitation to Submit Proposal: ${firstRfp.rfp_number}`,
            body: `Hello {vendor_name},

We are pleased to invite you to submit a proposal for ${firstRfp.rfp_number}: ${firstRfp.title}.

${firstRfp.description}

Please review the attached RFP document and submit your proposal by ${new Date(firstRfp.due_date).toLocaleDateString()}.

If you have any questions, please contact our procurement team.

Best regards,
IREDA Procurement Team`,
            rfpId: firstRfp.id,
          };
          
          const emailResponse = await apiCall('/vendors/send-rfp', 'POST', emailPayload);
          console.log(`  ✅ Sent RFP invitations to ${activeVendors.length} vendors`);
          if (emailResponse.data?.logs) {
            emailResponse.data.logs.forEach(log => {
              console.log(`    - ${log.vendor_name}: ${log.status}`);
            });
          }
        } catch (error) {
          console.warn(`  ⚠️  Failed to send RFP emails: ${error.message}`);
          console.log(`  ℹ️  Note: Email sending may require backend email service configuration`);
        }
      }
    }
    
    // Summary
    console.log('\n' + '='.repeat(60));
    console.log('📊 DEMO DATA SEED SUMMARY');
    console.log('='.repeat(60));
    console.log(`✅ Vendors created: ${createdVendors.length}`);
    console.log(`✅ RFPs created: ${createdRfps.length}`);
    console.log('\n💡 Next steps for demo:');
    console.log('   1. Navigate to /vendors to view all vendors');
    console.log('   2. Navigate to /rfps to view all RFPs');
    console.log('   3. Open an RFP to view details and send to vendors');
    console.log('   4. Use the comparison feature once proposals are available');
    console.log('\n⚠️  Note: Proposals are typically created by the backend when');
    console.log('   vendors respond via email. For demo purposes, you may need');
    console.log('   to create proposals via backend endpoints or use mock data.');
    console.log('='.repeat(60) + '\n');
    
  } catch (error) {
    console.error('\n❌ Seed failed:', error.message);
    console.error('Stack:', error.stack);
    process.exitCode = 1;
  }
}

seed();

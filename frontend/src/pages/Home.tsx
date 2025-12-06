import { Link } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { api } from '../services/api';
import type { RFP } from '../types/rfp';
import type { Vendor } from '../types/vendor';
import type { Proposal } from '../types/proposal';
import { 
  FileText, 
  Clock, 
  Users, 
  Mail, 
  Plus,
  ArrowRight,
  Calendar
} from 'lucide-react';

export function Home() {
  const [rfps, setRfps] = useState<RFP[]>([]);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadData() {
      try {
        const [rfpsRes, vendorsRes] = await Promise.all([
          api.getAllRFPs(),
          api.getAllVendors(),
        ]);
        const rfpsData = rfpsRes.data || [];
        const vendorsData = vendorsRes.data || [];
        setRfps(rfpsData);
        setVendors(vendorsData);

        // Load proposals for all RFPs to count pending ones
        const allProposals: Proposal[] = [];
        for (const rfp of rfpsData) {
          try {
            const proposalsRes = await api.getProposalsByRfp(rfp.id);
            allProposals.push(...(proposalsRes.data || []));
          } catch (err) {
            // Ignore errors for RFPs without proposals
          }
        }
        setProposals(allProposals);
      } catch (error) {
        console.error('Failed to load dashboard data:', error);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, []);

  const totalRFPs = rfps.length;
  const activeRFPs = rfps.filter(rfp => rfp.status !== 'closed' && rfp.status !== 'cancelled').length;
  const totalVendors = vendors.length;
  const pendingProposals = proposals.filter(p => p.status === 'submitted' || p.status === 'under_review').length;

  const recentRFPs = [...rfps]
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .slice(0, 4);

  const getStatusDisplay = (status: string) => {
    switch (status) {
      case 'sent':
        return { text: '→ sent', class: 'status-sent' };
      case 'in_review':
        return { text: 'proposals received', class: 'status-in-review' };
      case 'draft':
        return { text: 'draft', class: 'status-draft' };
      case 'closed':
        return { text: 'closed', class: 'status-closed' };
      default:
        return { text: status, class: 'status-draft' };
    }
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return `${months[date.getMonth()]} ${date.getDate()}`;
  };

  if (loading) {
    return (
      <div className="dashboard-page">
        <div className="loading-state">
          <p>Loading dashboard...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="dashboard-page">
      <div className="dashboard-header">
        <div className="dashboard-header-left">
          <h1>Dashboard</h1>
          <p className="dashboard-subtitle">Overview of your RFP management system.</p>
        </div>
        <Link to="/rfps/create" className="btn btn-primary btn-large">
          <Plus size={18} />
          Create New RFP
        </Link>
      </div>

      <div className="dashboard-metrics">
        <div className="metric-card">
          <div className="metric-icon metric-icon-purple">
            <FileText size={24} />
          </div>
          <div className="metric-content">
            <div className="metric-label">Total RFPs</div>
            <div className="metric-value">{totalRFPs}</div>
          </div>
        </div>
        <div className="metric-card">
          <div className="metric-icon metric-icon-orange">
            <Clock size={24} />
          </div>
          <div className="metric-content">
            <div className="metric-label">Active RFPs</div>
            <div className="metric-value">{activeRFPs}</div>
          </div>
        </div>
        <div className="metric-card">
          <div className="metric-icon metric-icon-green">
            <Users size={24} />
          </div>
          <div className="metric-content">
            <div className="metric-label">Vendors</div>
            <div className="metric-value">{totalVendors}</div>
          </div>
        </div>
        <div className="metric-card">
          <div className="metric-icon metric-icon-purple">
            <Mail size={24} />
          </div>
          <div className="metric-content">
            <div className="metric-label">Pending Proposals</div>
            <div className="metric-value">{pendingProposals}</div>
          </div>
        </div>
      </div>

      <div className="recent-rfps-section">
        <div className="recent-rfps-header">
          <h2>Recent RFPs</h2>
          <Link to="/rfps" className="recent-rfps-view-all">
            View All <ArrowRight size={16} />
          </Link>
        </div>
        <div className="recent-rfps-list">
          {recentRFPs.length > 0 ? (
            recentRFPs.map((rfp) => {
              const statusDisplay = getStatusDisplay(rfp.status);
              return (
                <div key={rfp.id} className="recent-rfp-item">
                  <div className="recent-rfp-icon">
                    <FileText size={20} />
                  </div>
                  <div className="recent-rfp-content">
                    <div className="recent-rfp-title">{rfp.title}</div>
                    <div className="recent-rfp-meta">
                      {rfp.description && rfp.description.includes('$') 
                        ? rfp.description.match(/\$[\d,]+/)?.[0] || ''
                        : '$0'} • {rfp.description?.match(/\d+\s*days?/)?.[0] || 'N/A'} delivery
                    </div>
                  </div>
                  <div className="recent-rfp-right">
                    <span className={`status-badge ${statusDisplay.class}`}>
                      {statusDisplay.class === 'status-draft' && <Clock size={12} />}
                      {statusDisplay.text}
                    </span>
                    <div className="recent-rfp-date">
                      <Calendar size={12} />
                      {formatDate(rfp.created_at)}
                    </div>
                  </div>
                </div>
              );
            })
          ) : (
            <div className="empty-state">
              <p>No RFPs yet. Create your first RFP to get started!</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}


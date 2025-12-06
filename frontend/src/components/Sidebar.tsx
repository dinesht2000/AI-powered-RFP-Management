import { Link, useLocation } from 'react-router-dom';
import { 
  LayoutDashboard, 
  FileText, 
  Mail, 
  Users, 
  Send, 
  BarChart3,
  ChevronRight,
  Sparkles
} from 'lucide-react';

interface SidebarProps {
  isOpen?: boolean;
  onClose?: () => void;
}

export function Sidebar({ isOpen = true, onClose }: SidebarProps) {
  const location = useLocation();

  const isActive = (path: string) => {
    const pathname = location.pathname;
    
    // Dashboard: exact match only
    if (path === '/') {
      return pathname === '/';
    }
    
    // Create RFP: exact match only
    if (path === '/rfps/create') {
      return pathname === '/rfps/create';
    }
    
    // Send RFP: exact match only
    if (path === '/rfps/send') {
      return pathname === '/rfps/send';
    }
    
    // Compare Proposals: match /rfps/comparison or /rfps/:id/proposals
    if (path === '/rfps/comparison') {
      return pathname === '/rfps/comparison' || pathname.includes('/proposals');
    }
    
    // RFP List: match /rfps exactly or /rfps/:id (view page)
    // But exclude: /rfps/create, /rfps/send, /rfps/comparison, /rfps/:id/edit, /rfps/:id/proposals
    if (path === '/rfps') {
      // Exact match
      if (pathname === '/rfps') {
        return true;
      }
      
      // Must start with /rfps/
      if (!pathname.startsWith('/rfps/')) {
        return false;
      }
      
      // Exclude specific routes
      if (pathname.startsWith('/rfps/create') ||
          pathname.startsWith('/rfps/send') ||
          pathname.startsWith('/rfps/comparison') ||
          pathname.includes('/proposals') ||
          pathname.endsWith('/edit')) {
        return false;
      }
      
      // Match /rfps/:id (view page) - should be exactly 3 path segments
      const segments = pathname.split('/').filter(Boolean);
      return segments.length === 2 && segments[0] === 'rfps';
    }
    
    // Vendors: match /vendors exactly or /vendors/:id
    if (path === '/vendors') {
      if (pathname === '/vendors') {
        return true;
      }
      // Match /vendors/:id - should be exactly 3 path segments
      const segments = pathname.split('/').filter(Boolean);
      return segments.length === 2 && segments[0] === 'vendors';
    }
    
    // Default: exact match
    return pathname === path;
  };

  const menuItems = [
    { path: '/', label: 'Dashboard', icon: LayoutDashboard },
    { path: '/rfps/create', label: 'Create RFP', icon: FileText },
    { path: '/rfps', label: 'RFP List', icon: Mail },
    { path: '/vendors', label: 'Vendors', icon: Users },
    { path: '/rfps/send', label: 'Send RFP', icon: Send },
    { path: '/rfps/comparison', label: 'Compare Proposals', icon: BarChart3 },
  ];

  return (
    <aside className={`sidebar ${isOpen ? 'open' : 'closed'}`}>
      <div className="sidebar-header">
        <div className="sidebar-logo">
          <div className="sidebar-logo-icon">
            <FileText size={24} />
          </div>
        </div>
        <div className="sidebar-title">
          <h2>RFP Manager</h2>
          <p>AI-Powered Procurement</p>
        </div>
      </div>
      <nav className="sidebar-nav">
        {menuItems.map((item) => {
          const Icon = item.icon;
          const active = isActive(item.path);
          return (
            <Link
              key={item.path}
              to={item.path}
              className={`sidebar-link ${active ? 'active' : ''}`}
              onClick={onClose}
            >
              <span className="sidebar-icon">
                <Icon size={20} />
              </span>
              <span className="sidebar-label">{item.label}</span>
              {active && (
                <span className="sidebar-arrow">
                  <ChevronRight size={16} />
                </span>
              )}
            </Link>
          );
        })}
      </nav>
      <div className="sidebar-footer">
        <div className="ai-powered-box">
          <div className="ai-powered-label">
            <Sparkles size={16} style={{ display: 'inline-block', verticalAlign: 'middle', marginRight: '6px' }} />
            AI-Powered
          </div>
          <div className="ai-powered-desc">Smart RFP extraction & comparison</div>
        </div>
      </div>
    </aside>
  );
}


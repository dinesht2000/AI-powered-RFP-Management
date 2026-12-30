import { Link, useLocation } from 'react-router-dom';
import { Layers, Menu, Plus, X } from 'lucide-react';
import { Session, useCanEdit } from '../session';
import { useContext, useState } from 'react';

const links = [
  ['/', 'Overview'],
  ['/rfps', 'RFPs'],
  ['/vendors', 'Vendors'],
  ['/rfps/send', 'Send RFP'],
  ['/inbox', 'Inbox'],
  ['/rfps/comparison', 'Compare proposals'],
];

export function Header() {
  const { username, role } = useContext(Session);
  const canEdit = useCanEdit();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const section = pathname.endsWith('/proposals') ? '/rfps/comparison'
    : pathname.startsWith('/vendors/') ? '/vendors'
    : /^\/rfps\/[^/]+(\/edit)?$/.test(pathname) && !['/rfps/create', '/rfps/send', '/rfps/comparison'].includes(pathname)
      ? '/rfps' : pathname;
  const close = () => setOpen(false);
  return (
    <header className="workspace-bar" onKeyDown={event => { if (event.key === 'Escape') close(); }}>
      <div className="workspace-inner">
        <Link to="/" className="wordmark" onClick={close}><Layers aria-hidden /> RFP Manager</Link>
        <button type="button" className="menu-toggle" aria-expanded={open} aria-controls="workspace-nav"
          aria-label="Navigation" onClick={() => setOpen(!open)}>
          {open ? <X /> : <Menu />}
        </button>
        <nav id="workspace-nav" aria-label="Workspace" className={open ? 'expanded' : ''}>
          {links.filter(([path]) => canEdit || !['/rfps/send', '/inbox'].includes(path)).map(([path, label]) => (
            <Link key={path} to={path} aria-current={section === path ? 'page' : undefined} onClick={close}>{label}</Link>
          ))}
          <button className="btn btn-secondary" onClick={() => window.location.reload()}
            title={`${username} · ${role}`}>Sign out</button>
        </nav>
        {canEdit && <Link to="/rfps/create" className="btn btn-primary" onClick={close}><Plus aria-hidden /> New RFP</Link>}
      </div>
    </header>
  );
}

import { Link } from 'react-router-dom';

export function Header() {
  return (
    <header className="header">
      <div className="header-content">
        <Link to="/" className="header-logo">
          <h1>Dinesh RFP</h1>
        </Link>
        <nav className="header-nav">
          <Link to="/rfps" className="nav-link">
            RFPs
          </Link>
          <Link to="/rfps/create" className="nav-link">
            Create RFP
          </Link>
        </nav>
      </div>
    </header>
  );
}


import { InboxPage } from './pages/InboxPage';
import { useState } from 'react';
import { Session, type Account } from './session';
import { SignIn } from './components/SignIn';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import { MainLayout } from './components/MainLayout';
import { Home } from './pages/Home';
import { RFPCreationPage } from './pages/RFPCreationPage';
import { RFPListPage } from './pages/RFPListPage';
import { RFPViewPage } from './pages/RFPViewPage';
import { RFPEditPage } from './pages/RFPEditPage';
import { RFPSendPage } from './pages/RFPSendPage';
import { VendorManagementPage } from './pages/VendorManagementPage';
import { VendorDetailPage } from './pages/VendorDetailPage';
import { ProposalComparisonPage } from './pages/ProposalComparisonPage';

function App() {
  const [account, setAccount] = useState<Account>();
  if (!account) return <SignIn onSuccess={setAccount} />;
  const readOnly = account.role === 'viewer';
  const restricted = <p role="alert">Your account has read-only access. A buyer or admin can make changes.</p>;

  return (
    <Session.Provider value={account}>
      <Router>
        <MainLayout>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/rfps" element={<RFPListPage />} />
            <Route path="/rfps/create" element={readOnly ? restricted : <RFPCreationPage />} />
            <Route path="/rfps/send" element={readOnly ? restricted : <RFPSendPage />} />
            <Route path="/rfps/:id/edit" element={readOnly ? restricted : <RFPEditPage />} />
            <Route path="/rfps/:id/proposals" element={<ProposalComparisonPage />} />
            <Route path="/rfps/:id" element={<RFPViewPage />} />
            <Route path="/rfps/comparison" element={<RFPListPage />} />
            <Route path="/inbox" element={readOnly ? restricted : <InboxPage />} />
            <Route path="/vendors" element={<VendorManagementPage />} />
            <Route path="/vendors/:id" element={<VendorDetailPage />} />
          </Routes>
        </MainLayout>
      </Router>
    </Session.Provider>
  );
}

export default App;


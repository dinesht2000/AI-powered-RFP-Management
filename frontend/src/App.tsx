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
  return (
    <Router>
      <MainLayout>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/rfps" element={<RFPListPage />} />
          <Route path="/rfps/create" element={<RFPCreationPage />} />
          <Route path="/rfps/send" element={<RFPSendPage />} />
          <Route path="/rfps/:id/edit" element={<RFPEditPage />} />
          <Route path="/rfps/:id/proposals" element={<ProposalComparisonPage />} />
          <Route path="/rfps/:id" element={<RFPViewPage />} />
          <Route path="/rfps/comparison" element={<RFPListPage />} />
          <Route path="/vendors" element={<VendorManagementPage />} />
          <Route path="/vendors/:id" element={<VendorDetailPage />} />
        </Routes>
      </MainLayout>
    </Router>
  );
}

export default App;


import { BrowserRouter as Router, Routes, Route, Link, useLocation } from 'react-router-dom';
import Batches from './pages/Batches';
import BatchDetail from './pages/BatchDetail';
import CreateBatch from './pages/CreateBatch';
import AssignToStage from './pages/AssignToStage';
import CompleteAtStage from './pages/CompleteAtStage';
import TransferToNext from './pages/TransferToNext';
import Rework from './pages/Rework';
import CompleteRework from './pages/CompleteRework';
import TransferRework from './pages/TransferRework';

function Navigation() {
    const location = useLocation();

    const isActive = (path) => location.pathname === path;

    return (
        <nav className="nav">
            <div className="nav-container">
                <Link to="/" className="nav-brand">
                    Garment Tracking System
                </Link>
                <ul className="nav-links">
                    <li>
                        <Link to="/" className={`nav-link ${isActive('/') ? 'active' : ''}`}>
                            Batches
                        </Link>
                    </li>
                    <li>
                        <Link to="/create-batch" className={`nav-link ${isActive('/create-batch') ? 'active' : ''}`}>
                            New Batch
                        </Link>
                    </li>
                </ul>
            </div>
        </nav>
    );
}

function App() {
    return (
        <Router>
            <Navigation />
            <div className="container">
                <Routes>
                    <Route path="/" element={<Batches />} />
                    <Route path="/create-batch" element={<CreateBatch />} />
                    <Route path="/batch/:id" element={<BatchDetail />} />
                    <Route path="/batch/:id/assign" element={<AssignToStage />} />
                    <Route path="/batch/:id/complete" element={<CompleteAtStage />} />
                    <Route path="/batch/:id/transfer" element={<TransferToNext />} />
                    <Route path="/batch/:id/rework" element={<Rework />} />
                    <Route path="/batch/:id/complete-rework" element={<CompleteRework />} />
                    <Route path="/batch/:id/transfer-rework" element={<TransferRework />} />
                </Routes>
            </div>
        </Router>
    );
}

export default App;

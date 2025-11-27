import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import api from '../api/axios';

function Batches() {
    const [batches, setBatches] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    useEffect(() => {
        fetchBatches();
    }, []);

    const fetchBatches = async () => {
        try {
            setLoading(true);
            const response = await api.get('/batches');
            setBatches(response.data);
            setError(null);
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to fetch batches');
        } finally {
            setLoading(false);
        }
    };

    if (loading) {
        return <div className="loading">Loading batches...</div>;
    }

    if (error) {
        return (
            <div className="alert alert-error">
                {error}
            </div>
        );
    }

    return (
        <div>
            <div className="card">
                <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <h1 className="card-title">All Batches</h1>
                    <Link to="/create-batch" className="btn btn-primary">
                        + New Batch
                    </Link>
                </div>

                {batches.length === 0 ? (
                    <div className="empty-state">
                        <h3>No batches yet</h3>
                        <p>Create your first batch to get started</p>
                    </div>
                ) : (
                    <div className="table-container">
                        <table>
                            <thead>
                                <tr>
                                    <th>Batch No</th>
                                    <th>Style</th>
                                    <th>Color</th>
                                    <th>Sizes</th>
                                    <th>Total Qty</th>
                                    <th>Created</th>
                                    <th>Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {batches.map((batch) => (
                                    <tr key={batch.id}>
                                        <td><strong>{batch.batch_no}</strong></td>
                                        <td>{batch.style}</td>
                                        <td>{batch.color}</td>
                                        <td>
                                            <span className="badge badge-info">
                                                {batch.size_count || 0} size(s)
                                            </span>
                                            <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '4px' }}>
                                                {batch.sizes || 'No sizes'}
                                            </div>
                                        </td>
                                        <td>{batch.total_initial_qty || 0}</td>
                                        <td>{new Date(batch.created_at).toLocaleDateString()}</td>
                                        <td>
                                            <Link to={`/batch/${batch.id}`} className="btn btn-outline" style={{ padding: '6px 12px' }}>
                                                View Details
                                            </Link>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        </div>
    );
}

export default Batches;

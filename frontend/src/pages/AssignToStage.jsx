import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api from '../api/axios';

function AssignToStage() {
    const { id } = useParams();
    const navigate = useNavigate();

    const [stages, setStages] = useState([]);
    const [batchInfo, setBatchInfo] = useState(null);
    const [batchSizes, setBatchSizes] = useState([]);
    const [formData, setFormData] = useState({
        size: '',
        stage_id: '',
        assign_qty: '',
        remarks: ''
    });
    const [error, setError] = useState(null);
    const [success, setSuccess] = useState(false);
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        fetchStages();
        fetchBatchInfo();
    }, []);

    const fetchStages = async () => {
        try {
            const response = await api.get('/stages');
            setStages(response.data);
        } catch (err) {
            console.error('Failed to fetch stages:', err);
        }
    };

    const fetchBatchInfo = async () => {
        try {
            const response = await api.get(`/batches/${id}`);
            setBatchInfo(response.data);
            setBatchSizes(response.data.sizes || []);
        } catch (err) {
            console.error('Failed to fetch batch info:', err);
        }
    };

    const handleChange = (e) => {
        setFormData({
            ...formData,
            [e.target.name]: e.target.value
        });
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError(null);
        setSuccess(false);
        setLoading(true);

        try {
            await api.post('/transactions/assign', {
                batch_id: parseInt(id),
                size: formData.size,
                stage_id: parseInt(formData.stage_id),
                assign_qty: parseInt(formData.assign_qty),
                remarks: formData.remarks
            });

            setSuccess(true);
            setTimeout(() => {
                navigate(`/batch/${id}`);
            }, 1500);
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to assign items');
        } finally {
            setLoading(false);
        }
    };

    const selectedSize = batchSizes.find(s => s.size === formData.size);

    return (
        <div className="card">
            <div className="card-header">
                <h1 className="card-title">Assign Items to Stage</h1>
                {batchInfo && (
                    <p style={{ color: 'var(--text-secondary)', marginTop: '8px' }}>
                        Batch: {batchInfo.batch_no} • {batchInfo.style}
                    </p>
                )}
            </div>

            <div className="alert alert-info">
                <strong>ℹ️ Assign Items to Cutting:</strong>
                <p style={{ marginTop: '4px', fontSize: '14px' }}>
                    Initial items can <strong>only be assigned to Cutting stage</strong>. Other stages receive items through transfers.
                </p>
            </div>

            {error && (
                <div className="alert alert-error">
                    {error}
                </div>
            )}

            {success && (
                <div className="alert alert-success">
                    Items assigned successfully! Redirecting...
                </div>
            )}

            <form onSubmit={handleSubmit}>
                <div className="form-row">
                    <div className="form-group">
                        <label className="form-label">Select Size *</label>
                        <select
                            name="size"
                            className="form-select"
                            value={formData.size}
                            onChange={handleChange}
                            required
                        >
                            <option value="">-- Select size --</option>
                            {batchSizes.map((s) => (
                                <option key={s.size} value={s.size}>
                                    {s.size} (Initial: {s.initial_qty} units)
                                </option>
                            ))}
                        </select>
                        {selectedSize && (
                            <small style={{ color: 'var(--text-secondary)' }}>
                                Initial quantity for this size: {selectedSize.initial_qty}
                            </small>
                        )}
                    </div>

                    <div className="form-group">
                        <label className="form-label">To Stage *</label>
                        <select
                            name="stage_id"
                            className="form-select"
                            value={formData.stage_id}
                            onChange={handleChange}
                            required
                        >
                            <option value="">-- Select stage --</option>
                            {stages.filter(stage => stage.sequence === 1).map((stage) => (
                                <option key={stage.id} value={stage.id}>
                                    {stage.name} (First Stage)
                                </option>
                            ))}
                        </select>
                        <small style={{ color: 'var(--text-secondary)' }}>
                            ⚠️ Items can only be initially assigned to Cutting
                        </small>
                    </div>

                    <div className="form-group">
                        <label className="form-label">Assign Quantity *</label>
                        <input
                            type="number"
                            name="assign_qty"
                            className="form-input"
                            value={formData.assign_qty}
                            onChange={handleChange}
                            required
                            min="1"
                            placeholder="Number of items to assign"
                        />
                    </div>
                </div>

                <div className="form-group">
                    <label className="form-label">Remarks</label>
                    <textarea
                        name="remarks"
                        className="form-textarea"
                        value={formData.remarks}
                        onChange={handleChange}
                        placeholder="Optional notes (e.g., 'Initial batch for cutting')"
                    />
                </div>

                <div style={{ display: 'flex', gap: '12px', marginTop: '24px' }}>
                    <button type="submit" className="btn btn-primary" disabled={loading}>
                        {loading ? 'Assigning...' : 'Assign Items'}
                    </button>
                    <button
                        type="button"
                        className="btn btn-outline"
                        onClick={() => navigate(`/batch/${id}`)}
                        disabled={loading}
                    >
                        Cancel
                    </button>
                </div>
            </form>
        </div>
    );
}

export default AssignToStage;

import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api from '../api/axios';

function TransferToNext() {
    const { id } = useParams();
    const navigate = useNavigate();

    const [stages, setStages] = useState([]);
    const [batchInfo, setBatchInfo] = useState(null);
    const [batchSizes, setBatchSizes] = useState([]);
    const [formData, setFormData] = useState({
        size: '',
        stage_id: '',
        to_stage_id: '',
        transfer_qty: '',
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

    const getNextStage = (fromStageId) => {
        if (!fromStageId) return null;
        const fromStage = stages.find(s => s.id === parseInt(fromStageId));
        if (!fromStage) return null;
        return stages.find(s => s.sequence === fromStage.sequence + 1);
    };

    const nextStage = getNextStage(formData.stage_id);

    // Auto-set to_stage when from_stage changes
    useEffect(() => {
        if (formData.stage_id && nextStage) {
            setFormData(prev => ({ ...prev, to_stage_id: nextStage.id.toString() }));
        }
    }, [formData.stage_id, nextStage]);

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError(null);
        setSuccess(false);
        setLoading(true);

        try {
            await api.post('/transactions/transfer', {
                batch_id: parseInt(id),
                size: formData.size,
                stage_id: parseInt(formData.stage_id),
                to_stage_id: parseInt(formData.to_stage_id),
                transfer_qty: parseInt(formData.transfer_qty),
                remarks: formData.remarks
            });

            setSuccess(true);
            setTimeout(() => {
                navigate(`/batch/${id}`);
            }, 1500);
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to transfer items');
        } finally {
            setLoading(false);
        }
    };

    const selectedSize = batchSizes.find(s => s.size === formData.size);

    return (
        <div className="card">
            <div className="card-header">
                <h1 className="card-title">Transfer Finished Items</h1>
                {batchInfo && (
                    <p style={{ color: 'var(--text-secondary)', marginTop: '8px' }}>
                        Batch: {batchInfo.batch_no} • {batchInfo.style}
                    </p>
                )}
            </div>

            <div className="alert alert-info">
                <strong>→ Transfer Items:</strong>
                <p style={{ marginTop: '4px', fontSize: '14px' }}>
                    Move finished items from current stage to the NEXT sequential stage.
                </p>
                <p style={{ marginTop: '8px', fontSize: '14px' }}>
                    <strong>Example:</strong> Cutting has 300 finished items → Transfer 200 to Sewing → 100 remain at Cutting (can transfer later)
                </p>
            </div>

            {error && (
                <div className="alert alert-error">
                    {error}
                </div>
            )}

            {success && (
                <div className="alert alert-success">
                    Items transferred successfully!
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
                                Transfer finished items for size: {selectedSize.size}
                            </small>
                        )}
                    </div>
                </div>

                <div className="form-row">
                    <div className="form-group">
                        <label className="form-label">From Stage *</label>
                        <select
                            name="stage_id"
                            className="form-select"
                            value={formData.stage_id}
                            onChange={handleChange}
                            required
                        >
                            <option value="">-- Select current stage --</option>
                            {stages.filter(s => s.sequence < 5).map((stage) => (
                                <option key={stage.id} value={stage.id}>
                                    {stage.name} (Seq: {stage.sequence})
                                </option>
                            ))}
                        </select>
                        <small style={{ color: 'var(--text-secondary)' }}>
                            Where are the finished items currently?
                        </small>
                    </div>

                    <div className="form-group">
                        <label className="form-label">To Stage *</label>
                        <select
                            name="to_stage_id"
                            className="form-select"
                            value={formData.to_stage_id}
                            onChange={handleChange}
                            required
                            disabled={formData.stage_id && nextStage}
                        >
                            <option value="">-- Auto-selected --</option>
                            {nextStage && (
                                <option value={nextStage.id}>
                                    {nextStage.name} (Seq: {nextStage.sequence})
                                </option>
                            )}
                        </select>
                        {nextStage && (
                            <small style={{ color: 'var(--text-secondary)' }}>
                                Auto-selected: next sequential stage
                            </small>
                        )}
                        {formData.stage_id && !nextStage && (
                            <small style={{ color: 'var(--danger)' }}>
                                No next stage available (already at final stage)
                            </small>
                        )}
                    </div>

                    <div className="form-group">
                        <label className="form-label">Transfer Quantity *</label>
                        <input
                            type="number"
                            name="transfer_qty"
                            className="form-input"
                            value={formData.transfer_qty}
                            onChange={handleChange}
                            required
                            min="1"
                            placeholder="Number to transfer"
                        />
                        <small style={{ color: 'var(--text-secondary)' }}>
                            Must be ≤ available finished quantity
                        </small>
                    </div>
                </div>

                <div className="form-group">
                    <label className="form-label">Remarks</label>
                    <textarea
                        name="remarks"
                        className="form-textarea"
                        value={formData.remarks}
                        onChange={handleChange}
                        placeholder="Optional notes about this transfer"
                    />
                </div>

                <div style={{ display: 'flex', gap: '12px', marginTop: '24px' }}>
                    <button type="submit" className="btn btn-primary" style={{ background: 'var(--secondary)' }} disabled={loading}>
                        {loading ? 'Transferring...' : 'Transfer Items'}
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

export default TransferToNext;

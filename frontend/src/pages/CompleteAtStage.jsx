import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api from '../api/axios';

function CompleteAtStage() {
    const { id } = useParams();
    const navigate = useNavigate();

    const [stages, setStages] = useState([]);
    const [batchInfo, setBatchInfo] = useState(null);
    const [batchSizes, setBatchSizes] = useState([]);
    const [formData, setFormData] = useState({
        size: '',
        stage_id: '',
        finished_qty: '',
        damage_qty: '',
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
            await api.post('/transactions/complete', {
                batch_id: parseInt(id),
                size: formData.size,
                stage_id: parseInt(formData.stage_id),
                finished_qty: parseInt(formData.finished_qty),
                damage_qty: parseInt(formData.damage_qty),
                remarks: formData.remarks
            });

            setSuccess(true);
            setTimeout(() => {
                navigate(`/batch/${id}`);
            }, 1500);
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to complete items');
        } finally {
            setLoading(false);
        }
    };

    const selectedSize = batchSizes.find(s => s.size === formData.size);
    const totalCompleting = (parseInt(formData.finished_qty) || 0) + (parseInt(formData.damage_qty) || 0);

    return (
        <div className="card">
            <div className="card-header">
                <h1 className="card-title">Complete Items at Stage</h1>
                {batchInfo && (
                    <p style={{ color: 'var(--text-secondary)', marginTop: '8px' }}>
                        Batch: {batchInfo.batch_no} • {batchInfo.style}
                    </p>
                )}
            </div>

            <div className="alert alert-info">
                <strong>✓ Record Completion:</strong>
                <p style={{ marginTop: '4px', fontSize: '14px' }}>
                    Process pending items and record results. Items marked as "Finished" will <strong>stay at this stage</strong> until you transfer them.
                </p>
                <p style={{ marginTop: '8px', fontSize: '14px' }}>
                    <strong>Example:</strong> Cutting has 400 pending → Complete 300 finished, 100 damage → 300 items now "Finished at Cutting" (available to transfer)
                </p>
            </div>

            {error && (
                <div className="alert alert-error">
                    {error}
                </div>
            )}

            {success && (
                <div className="alert alert-success">
                    Items completed successfully! Items are now finished at the stage.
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
                                Complete pending items for size: {selectedSize.size}
                            </small>
                        )}
                    </div>

                    <div className="form-group">
                        <label className="form-label">At Stage *</label>
                        <select
                            name="stage_id"
                            className="form-select"
                            value={formData.stage_id}
                            onChange={handleChange}
                            required
                        >
                            <option value="">-- Select stage --</option>
                            {stages.map((stage) => (
                                <option key={stage.id} value={stage.id}>
                                    {stage.name} (Seq: {stage.sequence})
                                </option>
                            ))}
                        </select>
                        <small style={{ color: 'var(--text-secondary)' }}>
                            Which stage are you completing work at?
                        </small>
                    </div>
                </div>

                <div className="form-row">
                    <div className="form-group">
                        <label className="form-label">Finished Quantity *</label>
                        <input
                            type="number"
                            name="finished_qty"
                            className="form-input"
                            value={formData.finished_qty}
                            onChange={handleChange}
                            required
                            min="0"
                            placeholder="Good/completed items"
                        />
                        <small style={{ color: 'var(--secondary)' }}>
                            Successfully completed items (will be available to transfer)
                        </small>
                    </div>

                    <div className="form-group">
                        <label className="form-label">Damage Quantity *</label>
                        <input
                            type="number"
                            name="damage_qty"
                            className="form-input"
                            value={formData.damage_qty}
                            onChange={handleChange}
                            required
                            min="0"
                            placeholder="Damaged/rejected items"
                        />
                        <small style={{ color: 'var(--danger)' }}>
                            Damaged or rejected items
                        </small>
                    </div>
                </div>

                {totalCompleting > 0 && (
                    <div className="alert alert-info">
                        <strong>Total Processing: {totalCompleting} items</strong>
                        <div style={{ fontSize: '13px', marginTop: '4px' }}>
                            Finished: {formData.finished_qty || 0} + Damage: {formData.damage_qty || 0} = {totalCompleting}
                        </div>
                    </div>
                )}

                <div className="form-group">
                    <label className="form-label">Remarks</label>
                    <textarea
                        name="remarks"
                        className="form-textarea"
                        value={formData.remarks}
                        onChange={handleChange}
                        placeholder="Optional notes about this completion (e.g., 'Batch 1 cutting complete')"
                    />
                </div>

                <div style={{ display: 'flex', gap: '12px', marginTop: '24px' }}>
                    <button type="submit" className="btn btn-secondary" disabled={loading}>
                        {loading ? 'Completing...' : 'Mark as Complete'}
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

export default CompleteAtStage;

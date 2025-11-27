import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api from '../api/axios';

function CompleteRework() {
    const { id } = useParams();
    const navigate = useNavigate();

    const [stages, setStages] = useState([]);
    const [batchInfo, setBatchInfo] = useState(null);
    const [batchSizes, setBatchSizes] = useState([]);
    const [formData, setFormData] = useState({
        size: '',
        stage_id: '',
        rework_finished_qty: '',
        rework_damage_qty: '',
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
            await api.post('/transactions/complete-rework', {
                batch_id: parseInt(id),
                size: formData.size,
                stage_id: parseInt(formData.stage_id),
                rework_finished_qty: parseInt(formData.rework_finished_qty),
                rework_damage_qty: parseInt(formData.rework_damage_qty),
                remarks: formData.remarks
            });

            setSuccess(true);
            setTimeout(() => {
                navigate(`/batch/${id}`);
            }, 1500);
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to complete rework');
        } finally {
            setLoading(false);
        }
    };

    const selectedSize = batchSizes.find(s => s.size === formData.size);
    const totalCompleting = (parseInt(formData.rework_finished_qty) || 0) + (parseInt(formData.rework_damage_qty) || 0);

    return (
        <div className="card">
            <div className="card-header">
                <h1 className="card-title">Complete Rework Items</h1>
                {batchInfo && (
                    <p style={{ color: 'var(--text-secondary)', marginTop: '8px' }}>
                        Batch: {batchInfo.batch_no} • {batchInfo.style}
                    </p>
                )}
            </div>

            <div className="alert alert-info">
                <strong>🔄 Complete Rework Items:</strong>
                <p style={{ marginTop: '4px', fontSize: '14px' }}>
                    Process <strong>REWORK PENDING</strong> items (separate from regular pending items).
                </p>
                <p style={{ marginTop: '8px', fontSize: '14px' }}>
                    <strong>Example:</strong> Button sent 10 items to Cutting (rework due to cutting errors) → Cutting has "Rework Pending: 10" → Complete them here
                </p>
                <p style={{ marginTop: '8px', fontSize: '14px', color: 'var(--warning)' }}>
                    ⚠️ Rework items are tracked SEPARATELY from regular production items!
                </p>
            </div>

            {error && (
                <div className="alert alert-error">
                    {error}
                </div>
            )}

            {success && (
                <div className="alert alert-success">
                    Rework completed successfully! Items are now in "Rework Finished".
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
                                    {s.size}
                                </option>
                            ))}
                        </select>
                        {selectedSize && (
                            <small style={{ color: 'var(--text-secondary)' }}>
                                Complete rework pending items for size: {selectedSize.size}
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
                            Which stage has rework pending items?
                        </small>
                    </div>
                </div>

                <div className="form-row">
                    <div className="form-group">
                        <label className="form-label">Rework Finished Quantity *</label>
                        <input
                            type="number"
                            name="rework_finished_qty"
                            className="form-input"
                            value={formData.rework_finished_qty}
                            onChange={handleChange}
                            required
                            min="0"
                            placeholder="Successfully reworked items"
                        />
                        <small style={{ color: 'var(--secondary)' }}>
                            Rework items successfully completed
                        </small>
                    </div>

                    <div className="form-group">
                        <label className="form-label">Rework Damage Quantity *</label>
                        <input
                            type="number"
                            name="rework_damage_qty"
                            className="form-input"
                            value={formData.rework_damage_qty}
                            onChange={handleChange}
                            required
                            min="0"
                            placeholder="Still damaged after rework"
                        />
                        <small style={{ color: 'var(--danger)' }}>
                            Items still damaged even after rework
                        </small>
                    </div>
                </div>

                {totalCompleting > 0 && (
                    <div className="alert alert-info">
                        <strong>Total Rework Processing: {totalCompleting} items</strong>
                        <div style={{ fontSize: '13px', marginTop: '4px' }}>
                            Rework Finished: {formData.rework_finished_qty || 0} + Rework Damage: {formData.rework_damage_qty || 0} = {totalCompleting}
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
                        placeholder="Optional notes about this rework completion"
                    />
                </div>

                <div style={{ display: 'flex', gap: '12px', marginTop: '24px' }}>
                    <button type="submit" className="btn btn-success" disabled={loading}>
                        {loading ? 'Completing...' : 'Complete Rework Items'}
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

export default CompleteRework;

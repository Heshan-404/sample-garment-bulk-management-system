import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api from '../api/axios';

function ForwardMovement() {
    const { id } = useParams();
    const navigate = useNavigate();

    const [stages, setStages] = useState([]);
    const [batchInfo, setBatchInfo] = useState(null);
    const [batchSizes, setBatchSizes] = useState([]);
    const [formData, setFormData] = useState({
        size: '',
        from_stage_id: '',
        to_stage_id: '',
        assign_qty: '',
        good_qty: '',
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

    const getNextStage = (fromStageId) => {
        if (!fromStageId) return null;
        const fromStage = stages.find(s => s.id === parseInt(fromStageId));
        if (!fromStage) return null;
        return stages.find(s => s.sequence === fromStage.sequence + 1);
    };

    const nextStage = getNextStage(formData.from_stage_id);

    // Auto-set to_stage when from_stage changes
    useEffect(() => {
        if (formData.from_stage_id && nextStage) {
            setFormData(prev => ({ ...prev, to_stage_id: nextStage.id.toString() }));
        }
    }, [formData.from_stage_id, nextStage]);

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError(null);
        setSuccess(false);
        setLoading(true);

        try {
            await api.post('/movements/forward', {
                batch_id: parseInt(id),
                size: formData.size,
                from_stage_id: formData.from_stage_id ? parseInt(formData.from_stage_id) : null,
                to_stage_id: parseInt(formData.to_stage_id),
                assign_qty: parseInt(formData.assign_qty),
                good_qty: parseInt(formData.good_qty),
                damage_qty: parseInt(formData.damage_qty),
                remarks: formData.remarks
            });

            setSuccess(true);
            setTimeout(() => {
                navigate(`/batch/${id}`);
            }, 1500);
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to create forward movement');
        } finally {
            setLoading(false);
        }
    };

    const pendingQty = formData.assign_qty && formData.good_qty && formData.damage_qty
        ? parseInt(formData.assign_qty) - parseInt(formData.good_qty) - parseInt(formData.damage_qty)
        : 0;

    const selectedSize = batchSizes.find(s => s.size === formData.size);

    return (
        <div className="card">
            <div className="card-header">
                <h1 className="card-title">Forward Movement</h1>
                {batchInfo && (
                    <p style={{ color: 'var(--text-secondary)', marginTop: '8px' }}>
                        Batch: {batchInfo.batch_no} • {batchInfo.style}
                    </p>
                )}
            </div>

            {error && (
                <div className="alert alert-error">
                    {error}
                </div>
            )}

            {success && (
                <div className="alert alert-success">
                    Forward movement created successfully! Redirecting...
                </div>
            )}

            <form onSubmit={handleSubmit}>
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

                <div className="form-row">
                    <div className="form-group">
                        <label className="form-label">From Stage</label>
                        <select
                            name="from_stage_id"
                            className="form-select"
                            value={formData.from_stage_id}
                            onChange={handleChange}
                        >
                            <option value="">-- Select or leave empty for first entry --</option>
                            {stages.filter(s => s.sequence < 5).map((stage) => (
                                <option key={stage.id} value={stage.id}>
                                    {stage.name} (Seq: {stage.sequence})
                                </option>
                            ))}
                        </select>
                    </div>

                    <div className="form-group">
                        <label className="form-label">To Stage *</label>
                        <select
                            name="to_stage_id"
                            className="form-select"
                            value={formData.to_stage_id}
                            onChange={handleChange}
                            required
                            disabled={formData.from_stage_id && nextStage}
                        >
                            <option value="">-- Select stage --</option>
                            {!formData.from_stage_id ? (
                                stages.map((stage) => (
                                    <option key={stage.id} value={stage.id}>
                                        {stage.name} (Seq: {stage.sequence})
                                    </option>
                                ))
                            ) : nextStage ? (
                                <option value={nextStage.id}>
                                    {nextStage.name} (Seq: {nextStage.sequence})
                                </option>
                            ) : (
                                <option value="">No next stage available</option>
                            )}
                        </select>
                        {formData.from_stage_id && nextStage && (
                            <small style={{ color: 'var(--text-secondary)' }}>
                                Auto-selected based on forward sequence
                            </small>
                        )}
                    </div>
                </div>

                <div className="form-row">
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
                        />
                    </div>

                    <div className="form-group">
                        <label className="form-label">Good Quantity *</label>
                        <input
                            type="number"
                            name="good_qty"
                            className="form-input"
                            value={formData.good_qty}
                            onChange={handleChange}
                            required
                            min="0"
                        />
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
                        />
                    </div>
                </div>

                {formData.assign_qty && (
                    <div className="alert alert-info">
                        <strong>Pending Quantity: {pendingQty}</strong>
                        <div style={{ fontSize: '13px', marginTop: '4px' }}>
                            Assign ({formData.assign_qty}) - Good ({formData.good_qty || 0}) - Damage ({formData.damage_qty || 0}) = {pendingQty}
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
                        placeholder="Optional notes about this movement"
                    />
                </div>

                <div style={{ display: 'flex', gap: '12px', marginTop: '24px' }}>
                    <button type="submit" className="btn btn-primary" disabled={loading}>
                        {loading ? 'Creating...' : 'Create Forward Movement'}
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

export default ForwardMovement;

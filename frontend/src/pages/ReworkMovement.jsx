import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api from '../api/axios';

function ReworkMovement() {
    const { id } = useParams();
    const navigate = useNavigate();

    const [stages, setStages] = useState([]);
    const [batchInfo, setBatchInfo] = useState(null);
    const [batchSizes, setBatchSizes] = useState([]);
    const [formData, setFormData] = useState({
        size: '',
        from_stage_id: '',
        to_stage_id: '',
        rework_qty: '',
        cause_stage_id: '',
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

    // Get available backward stages (lower sequence than from_stage)
    const getBackwardStages = () => {
        if (!formData.from_stage_id) return [];
        const fromStage = stages.find(s => s.id === parseInt(formData.from_stage_id));
        if (!fromStage) return [];
        return stages.filter(s => s.sequence < fromStage.sequence);
    };

    const backwardStages = getBackwardStages();

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError(null);
        setSuccess(false);
        setLoading(true);

        try {
            await api.post('/movements/rework', {
                batch_id: parseInt(id),
                size: formData.size,
                from_stage_id: parseInt(formData.from_stage_id),
                to_stage_id: parseInt(formData.to_stage_id),
                rework_qty: parseInt(formData.rework_qty),
                cause_stage_id: parseInt(formData.cause_stage_id),
                remarks: formData.remarks
            });

            setSuccess(true);
            setTimeout(() => {
                navigate(`/batch/${id}`);
            }, 1500);
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to create rework movement');
        } finally {
            setLoading(false);
        }
    };

    const selectedSize = batchSizes.find(s => s.size === formData.size);

    return (
        <div className="card">
            <div className="card-header">
                <h1 className="card-title">Rework Movement</h1>
                {batchInfo && (
                    <p style={{ color: 'var(--text-secondary)', marginTop: '8px' }}>
                        Batch: {batchInfo.batch_no} • {batchInfo.style}
                    </p>
                )}
            </div>

            <div className="alert alert-info">
                <strong>ℹ️ Rework Movement Rules:</strong>
                <ul style={{ marginTop: '8px', marginLeft: '20px', fontSize: '14px' }}>
                    <li>Rework can go to ANY lower sequence stage (backward)</li>
                    <li>Example: Iron (4) → Button (3), Iron (4) → Cutting (1), etc.</li>
                    <li>Rework quantity will be deducted from the source stage</li>
                    <li>Rework quantity will be added to the target stage</li>
                    <li>Each size is tracked independently</li>
                </ul>
            </div>

            {error && (
                <div className="alert alert-error">
                    {error}
                </div>
            )}

            {success && (
                <div className="alert alert-success">
                    Rework movement created successfully! Redirecting...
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
                        <label className="form-label">From Stage (Current) *</label>
                        <select
                            name="from_stage_id"
                            className="form-select"
                            value={formData.from_stage_id}
                            onChange={(e) => {
                                handleChange(e);
                                setFormData(prev => ({ ...prev, to_stage_id: '' }));
                            }}
                            required
                        >
                            <option value="">-- Select current stage --</option>
                            {stages.filter(s => s.sequence > 1).map((stage) => (
                                <option key={stage.id} value={stage.id}>
                                    {stage.name} (Seq: {stage.sequence})
                                </option>
                            ))}
                        </select>
                    </div>

                    <div className="form-group">
                        <label className="form-label">To Stage (Target) *</label>
                        <select
                            name="to_stage_id"
                            className="form-select"
                            value={formData.to_stage_id}
                            onChange={handleChange}
                            required
                            disabled={!formData.from_stage_id}
                        >
                            <option value="">-- Select target stage --</option>
                            {backwardStages.map((stage) => (
                                <option key={stage.id} value={stage.id}>
                                    {stage.name} (Seq: {stage.sequence})
                                </option>
                            ))}
                        </select>
                        {formData.from_stage_id && backwardStages.length === 0 && (
                            <small style={{ color: 'var(--danger)' }}>
                                No backward stages available from this stage
                            </small>
                        )}
                        {formData.from_stage_id && backwardStages.length > 0 && (
                            <small style={{ color: 'var(--text-secondary)' }}>
                                Can rework to any of {backwardStages.length} earlier stage(s)
                            </small>
                        )}
                    </div>
                </div>

                <div className="form-row">
                    <div className="form-group">
                        <label className="form-label">Rework Quantity *</label>
                        <input
                            type="number"
                            name="rework_qty"
                            className="form-input"
                            value={formData.rework_qty}
                            onChange={handleChange}
                            required
                            min="1"
                            placeholder="Number of units to rework"
                        />
                    </div>

                    <div className="form-group">
                        <label className="form-label">Cause Stage *</label>
                        <select
                            name="cause_stage_id"
                            className="form-select"
                            value={formData.cause_stage_id}
                            onChange={handleChange}
                            required
                        >
                            <option value="">-- Where did the damage originate? --</option>
                            {stages.map((stage) => (
                                <option key={stage.id} value={stage.id}>
                                    {stage.name} (Seq: {stage.sequence})
                                </option>
                            ))}
                        </select>
                        <small style={{ color: 'var(--text-secondary)' }}>
                            Which stage caused the issue that requires rework?
                        </small>
                    </div>
                </div>

                <div className="form-group">
                    <label className="form-label">Remarks *</label>
                    <textarea
                        name="remarks"
                        className="form-textarea"
                        value={formData.remarks}
                        onChange={handleChange}
                        required
                        placeholder="Describe the issue requiring rework (e.g., 'Wrong seam alignment', 'Button loose')"
                    />
                    <small style={{ color: 'var(--text-secondary)' }}>
                        Please provide details about why this rework is needed
                    </small>
                </div>

                <div style={{ display: 'flex', gap: '12px', marginTop: '24px' }}>
                    <button type="submit" className="btn btn-secondary" disabled={loading}>
                        {loading ? 'Creating...' : 'Create Rework Movement'}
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

export default ReworkMovement;

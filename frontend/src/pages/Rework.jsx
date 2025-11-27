import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api from '../api/axios';

function Rework() {
    const { id } = useParams();
    const navigate = useNavigate();

    const [stages, setStages] = useState([]);
    const [batchInfo, setBatchInfo] = useState(null);
    const [batchSizes, setBatchSizes] = useState([]);
    const [available, setAvailable] = useState(null);
    const [formData, setFormData] = useState({
        size: '',
        stage_id: '',
        rework_to_stage_id: '',
        rework_qty: '',
        cause_stage_id: '',
        rework_from_damage: false,
        remarks: ''
    });
    const [error, setError] = useState(null);
    const [success, setSuccess] = useState(false);
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        fetchStages();
        fetchBatchInfo();
    }, []);

    // Fetch available quantities when size and stage change
    useEffect(() => {
        if (formData.size && formData.stage_id) {
            fetchAvailable();
        }
    }, [formData.size, formData.stage_id]);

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

    const fetchAvailable = async () => {
        try {
            const response = await api.get(`/transactions/available/${id}/${formData.size}/${formData.stage_id}`);
            setAvailable(response.data);
        } catch (err) {
            console.error('Failed to fetch available:', err);
        }
    };

    const handleChange = (e) => {
        const { name, value, type, checked } = e.target;
        setFormData({
            ...formData,
            [name]: type === 'checkbox' ? checked : value
        });
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError(null);
        setSuccess(false);
        setLoading(true);

        try {
            await api.post('/transactions/rework', {
                batch_id: parseInt(id),
                size: formData.size,
                stage_id: parseInt(formData.stage_id),
                rework_to_stage_id: parseInt(formData.rework_to_stage_id),
                rework_qty: parseInt(formData.rework_qty),
                cause_stage_id: parseInt(formData.cause_stage_id),
                rework_from_damage: formData.rework_from_damage,
                remarks: formData.remarks
            });

            setSuccess(true);
            setTimeout(() => {
                navigate(`/batch/${id}`);
            }, 1500);
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to create rework');
        } finally {
            setLoading(false);
        }
    };

    const getBackwardStages = () => {
        if (!formData.stage_id) return [];
        const fromStage = stages.find(s => s.id === parseInt(formData.stage_id));
        if (!fromStage) return [];
        return stages.filter(s => s.sequence < fromStage.sequence);
    };

    const backwardStages = getBackwardStages();
    const selectedSize = batchSizes.find(s => s.size === formData.size);
    const maxAvailable = formData.rework_from_damage ?
        (available?.damage_available || 0) :
        (available?.finished_available || 0);

    return (
        <div className="card">
            <div className="card-header">
                <h1 className="card-title">Send Items to Rework</h1>
                {batchInfo && (
                    <p style={{ color: 'var(--text-secondary)', marginTop: '8px' }}>
                        Batch: {batchInfo.batch_no} • {batchInfo.style}
                    </p>
                )}
            </div>

            <div className="alert alert-info">
                <strong>↩ Send Items to Rework:</strong>
                <p style={{ marginTop: '4px', fontSize: '14px' }}>
                    Send finished OR damaged items back to an earlier stage for rework.
                </p>
            </div>

            {error && (
                <div className="alert alert-error">
                    {error}
                </div>
            )}

            {success && (
                <div className="alert alert-success">
                    Rework created successfully!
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
                                {s.size}
                            </option>
                        ))}
                    </select>
                </div>

                <div className="form-row">
                    <div className="form-group">
                        <label className="form-label">From Stage (Current) *</label>
                        <select
                            name="stage_id"
                            className="form-select"
                            value={formData.stage_id}
                            onChange={(e) => {
                                handleChange(e);
                                setFormData(prev => ({ ...prev, rework_to_stage_id: '' }));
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
                            name="rework_to_stage_id"
                            className="form-select"
                            value={formData.rework_to_stage_id}
                            onChange={handleChange}
                            required
                            disabled={!formData.stage_id}
                        >
                            <option value="">-- Select target stage --</option>
                            {backwardStages.map((stage) => (
                                <option key={stage.id} value={stage.id}>
                                    {stage.name} (Seq: {stage.sequence})
                                </option>
                            ))}
                        </select>
                        {formData.stage_id && backwardStages.length === 0 && (
                            <small style={{ color: 'var(--danger)' }}>
                                No backward stages available
                            </small>
                        )}
                    </div>
                </div>

                {/* NEW: Radio buttons for finished vs damage */}
                <div className="form-group">
                    <label className="form-label">Rework From *</label>
                    <div style={{ display: 'flex', gap: '20px', marginTop: '8px' }}>
                        <label style={{ display: 'flex', alignItems: 'center', cursor: 'pointer' }}>
                            <input
                                type="radio"
                                name="rework_from_damage"
                                checked={!formData.rework_from_damage}
                                onChange={() => setFormData({ ...formData, rework_from_damage: false })}
                                style={{ marginRight: '8px' }}
                            />
                            <span>Finished Items (Good quality)</span>
                        </label>
                        <label style={{ display: 'flex', alignItems: 'center', cursor: 'pointer' }}>
                            <input
                                type="radio"
                                name="rework_from_damage"
                                checked={formData.rework_from_damage}
                                onChange={() => setFormData({ ...formData, rework_from_damage: true })}
                                style={{ marginRight: '8px' }}
                            />
                            <span>Damaged Items</span>
                        </label>
                    </div>
                    <small style={{ color: 'var(--text-secondary)', marginTop: '4px', display: 'block' }}>
                        {formData.rework_from_damage ?
                            'Send damaged items for rework/repair' :
                            'Send finished items for rework due to quality issues'}
                    </small>
                </div>

                <div className="form-row">
                    <div className="form-group">
                        <label className="form-label">
                            Rework Quantity * {available && `(Available: ${maxAvailable})`}
                        </label>
                        <input
                            type="number"
                            name="rework_qty"
                            className="form-input"
                            value={formData.rework_qty}
                            onChange={handleChange}
                            required
                            min="1"
                            max={maxAvailable || undefined}
                            placeholder="Number of items to rework"
                        />
                        <small style={{ color: 'var(--text-secondary)' }}>
                            From {formData.rework_from_damage ? 'Damage' : 'Finished'}: Max {maxAvailable || 0}
                        </small>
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
                            <option value="">-- Which stage caused the issue? --</option>
                            {stages.map((stage) => (
                                <option key={stage.id} value={stage.id}>
                                    {stage.name} (Seq: {stage.sequence})
                                </option>
                            ))}
                        </select>
                        <small style={{ color: 'var(--text-secondary)' }}>
                            Which stage is responsible for the defect?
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
                </div>

                <div style={{ display: 'flex', gap: '12px', marginTop: '24px' }}>
                    <button type="submit" className="btn btn-danger" disabled={loading}>
                        {loading ? 'Creating...' : 'Send to Rework'}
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

export default Rework;

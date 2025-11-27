import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api from '../api/axios';

function TransferRework() {
    const { id } = useParams();
    const navigate = useNavigate();

    const [stages, setStages] = useState([]);
    const [batchInfo, setBatchInfo] = useState(null);
    const [batchSizes, setBatchSizes] = useState([]);
    const [available, setAvailable] = useState(null);
    const [formData, setFormData] = useState({
        size: '',
        stage_id: '',
        rework_transfer_to_stage_id: '',
        rework_transfer_qty: '',
        convert_to_normal_flow: false,
        remarks: ''
    });
    const [error, setError] = useState(null);
    const [success, setSuccess] = useState(false);
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        fetchStages();
        fetchBatchInfo();
    }, []);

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
            await api.post('/transactions/transfer-rework', {
                batch_id: parseInt(id),
                size: formData.size,
                stage_id: parseInt(formData.stage_id),
                rework_transfer_to_stage_id: parseInt(formData.rework_transfer_to_stage_id),
                rework_transfer_qty: parseInt(formData.rework_transfer_qty),
                convert_to_normal_flow: formData.convert_to_normal_flow,
                remarks: formData.remarks
            });

            setSuccess(true);
            setTimeout(() => {
                navigate(`/batch/${id}`);
            }, 1500);
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to transfer rework');
        } finally {
            setLoading(false);
        }
    };

    const selectedSize = batchSizes.find(s => s.size === formData.size);
    const maxAvailable = available?.rework_finished_available || 0;

    return (
        <div className="card">
            <div className="card-header">
                <h1 className="card-title">Transfer Rework Items</h1>
                {batchInfo && (
                    <p style={{ color: 'var(--text-secondary)', marginTop: '8px' }}>
                        Batch: {batchInfo.batch_no} • {batchInfo.style}
                    </p>
                )}
            </div>

            <div className="alert alert-info">
                <strong>🚀 Transfer Rework Items:</strong>
                <p style={{ marginTop: '4px', fontSize: '14px' }}>
                    Transfer rework finished items to ANY stage and optionally convert back to normal production flow.
                </p>
            </div>

            {error && (
                <div className="alert alert-error">
                    {error}
                </div>
            )}

            {success && (
                <div className="alert alert-success">
                    Rework transferred successfully!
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
                        <label className="form-label">From Stage *</label>
                        <select
                            name="stage_id"
                            className="form-select"
                            value={formData.stage_id}
                            onChange={handleChange}
                            required
                        >
                            <option value="">-- Select current stage --</option>
                            {stages.map((stage) => (
                                <option key={stage.id} value={stage.id}>
                                    {stage.name} (Seq: {stage.sequence})
                                </option>
                            ))}
                        </select>
                    </div>

                    <div className="form-group">
                        <label className="form-label">To Stage (ANY STAGE!) *</label>
                        <select
                            name="rework_transfer_to_stage_id"
                            className="form-select"
                            value={formData.rework_transfer_to_stage_id}
                            onChange={handleChange}
                            required
                        >
                            <option value="">-- Select target stage --</option>
                            {stages.map((stage) => (
                                <option key={stage.id} value={stage.id}>
                                    {stage.name} (Seq: {stage.sequence})
                                </option>
                            ))}
                        </select>
                        <small style={{ color: 'var(--success)' }}>
                            ✨ Can go to ANY stage (no restrictions!)
                        </small>
                    </div>
                </div>

                <div className="form-group">
                    <label className="form-label">
                        Rework Transfer Quantity * {available && `(Available: ${maxAvailable})`}
                    </label>
                    <input
                        type="number"
                        name="rework_transfer_qty"
                        className="form-input"
                        value={formData.rework_transfer_qty}
                        onChange={handleChange}
                        required
                        min="1"
                        max={maxAvailable || undefined}
                        placeholder="Number to transfer"
                    />
                    <small style={{ color: 'var(--text-secondary)' }}>
                        Max: {maxAvailable}
                    </small>
                </div>

                {/* Convert to Normal Flow Checkbox */}
                <div className="form-group">
                    <label style={{ display: 'flex', alignItems: 'center', cursor: 'pointer', marginBottom: '8px' }}>
                        <input
                            type="checkbox"
                            name="convert_to_normal_flow"
                            checked={formData.convert_to_normal_flow}
                            onChange={handleChange}
                            style={{ marginRight: '10px', width: '18px', height: '18px' }}
                        />
                        <strong>Convert to Normal Production Flow</strong>
                    </label>
                    <div style={{
                        padding: '12px',
                        background: formData.convert_to_normal_flow ? '#d1fae5' : 'var(--bg-main)',
                        borderRadius: '6px',
                        fontSize: '14px',
                        border: formData.convert_to_normal_flow ? '2px solid var(--success)' : '1px solid var(--border)'
                    }}>
                        {formData.convert_to_normal_flow ? (
                            <>
                                <div style={{ color: 'var(--success)', fontWeight: 'bold', marginBottom: '4px' }}>
                                    ✅ Will convert to normal flow
                                </div>
                                <div>Items will be added to <strong>Assigned</strong> and <strong>Pending</strong> at the target stage (normal production)</div>
                            </>
                        ) : (
                            <>
                                <div style={{ color: 'var(--warning)', fontWeight: 'bold', marginBottom: '4px' }}>
                                    🔄 Will stay in rework flow
                                </div>
                                <div>Items will be added to <strong>Rework Received</strong> and <strong>Rework Pending</strong> at the target stage</div>
                            </>
                        )}
                    </div>
                </div>

                <div className="form-group">
                    <label className="form-label">Remarks</label>
                    <textarea
                        name="remarks"
                        className="form-textarea"
                        value={formData.remarks}
                        onChange={handleChange}
                        placeholder="Optional notes"
                    />
                </div>

                <div style={{ display: 'flex', gap: '12px', marginTop: '24px' }}>
                    <button type="submit" className="btn btn-success" style={{ background: '#059669' }} disabled={loading}>
                        {loading ? 'Transferring...' : 'Transfer Rework Items'}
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

export default TransferRework;

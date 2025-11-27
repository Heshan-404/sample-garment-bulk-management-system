import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api/axios';

const AVAILABLE_SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL'];

function CreateBatch() {
    const navigate = useNavigate();
    const [formData, setFormData] = useState({
        batch_no: '',
        style: '',
        color: ''
    });

    const [sizes, setSizes] = useState(
        AVAILABLE_SIZES.map(size => ({ size, initial_qty: '' }))
    );

    const [error, setError] = useState(null);
    const [loading, setLoading] = useState(false);

    const handleChange = (e) => {
        setFormData({
            ...formData,
            [e.target.name]: e.target.value
        });
    };

    const handleSizeQtyChange = (size, value) => {
        setSizes(sizes.map(s =>
            s.size === size ? { ...s, initial_qty: value } : s
        ));
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError(null);
        setLoading(true);

        try {
            // Filter out sizes with no quantity
            const activeSizes = sizes.filter(s => s.initial_qty && parseInt(s.initial_qty) > 0);

            if (activeSizes.length === 0) {
                setError('Please enter quantities for at least one size');
                setLoading(false);
                return;
            }

            const response = await api.post('/batches', {
                ...formData,
                sizes: activeSizes.map(s => ({
                    size: s.size,
                    initial_qty: parseInt(s.initial_qty)
                }))
            });

            navigate(`/batch/${response.data.id}`);
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to create batch');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="card">
            <div className="card-header">
                <h1 className="card-title">Create New Batch</h1>
                <p style={{ color: 'var(--text-secondary)', marginTop: '8px' }}>
                    Enter batch details and quantities for each size
                </p>
            </div>

            {error && (
                <div className="alert alert-error">
                    {error}
                </div>
            )}

            <form onSubmit={handleSubmit}>
                <div className="form-row">
                    <div className="form-group">
                        <label className="form-label">Batch Number *</label>
                        <input
                            type="text"
                            name="batch_no"
                            className="form-input"
                            value={formData.batch_no}
                            onChange={handleChange}
                            required
                            placeholder="e.g., BATCH-001"
                        />
                    </div>

                    <div className="form-group">
                        <label className="form-label">Style *</label>
                        <input
                            type="text"
                            name="style"
                            className="form-input"
                            value={formData.style}
                            onChange={handleChange}
                            required
                            placeholder="e.g., T-Shirt"
                        />
                    </div>

                    <div className="form-group">
                        <label className="form-label">Color *</label>
                        <input
                            type="text"
                            name="color"
                            className="form-input"
                            value={formData.color}
                            onChange={handleChange}
                            required
                            placeholder="e.g., Navy Blue"
                        />
                    </div>
                </div>

                <div className="card" style={{ marginTop: '24px', background: 'var(--bg-main)' }}>
                    <h3 style={{ marginBottom: '16px', fontSize: '18px' }}>Size Quantities</h3>
                    <p style={{ color: 'var(--text-secondary)', fontSize: '14px', marginBottom: '16px' }}>
                        Enter initial quantities for each size (leave blank or 0 to skip)
                    </p>

                    <div className="grid grid-3">
                        {AVAILABLE_SIZES.map((size) => {
                            const sizeData = sizes.find(s => s.size === size);
                            return (
                                <div key={size} className="form-group">
                                    <label className="form-label">{size}</label>
                                    <input
                                        type="number"
                                        className="form-input"
                                        value={sizeData?.initial_qty || ''}
                                        onChange={(e) => handleSizeQtyChange(size, e.target.value)}
                                        min="0"
                                        placeholder="0"
                                    />
                                </div>
                            );
                        })}
                    </div>

                    <div className="alert alert-info" style={{ marginTop: '16px' }}>
                        <strong>Total Units: </strong>
                        {sizes.reduce((sum, s) => sum + (parseInt(s.initial_qty) || 0), 0)}
                    </div>
                </div>

                <div style={{ display: 'flex', gap: '12px', marginTop: '24px' }}>
                    <button type="submit" className="btn btn-primary" disabled={loading}>
                        {loading ? 'Creating...' : 'Create Batch'}
                    </button>
                    <button
                        type="button"
                        className="btn btn-outline"
                        onClick={() => navigate('/')}
                        disabled={loading}
                    >
                        Cancel
                    </button>
                </div>
            </form>
        </div>
    );
}

export default CreateBatch;

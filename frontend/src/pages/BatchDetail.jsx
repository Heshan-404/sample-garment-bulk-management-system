import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import api from '../api/axios';

function BatchDetail() {
    const { id } = useParams();
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    // Tab states
    const [activeStageTab, setActiveStageTab] = useState(0);
    const [activeFlowTab, setActiveFlowTab] = useState('normal'); // 'normal' or 'rework'

    // Rollback confirmation modal
    const [rollbackModal, setRollbackModal] = useState({
        show: false,
        transactionId: null,
        loading: false,
        error: null,
        success: false
    });

    useEffect(() => {
        fetchBatchSummary();
    }, [id]);

    const fetchBatchSummary = async () => {
        try {
            setLoading(true);
            const response = await api.get(`/batches/${id}/summary`);
            setData(response.data);
            setError(null);
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to fetch batch details');
        } finally {
            setLoading(false);
        }
    };

    const handleRollbackClick = (transactionId) => {
        setRollbackModal({
            show: true,
            transactionId,
            loading: false,
            error: null,
            success: false
        });
    };

    const handleRollbackConfirm = async () => {
        setRollbackModal(prev => ({ ...prev, loading: true, error: null }));

        try {
            await api.delete(`/transactions/${rollbackModal.transactionId}/rollback`);
            setRollbackModal(prev => ({ ...prev, success: true, loading: false }));

            // Wait a moment to show success, then close and refresh
            setTimeout(() => {
                setRollbackModal({ show: false, transactionId: null, loading: false, error: null, success: false });
                fetchBatchSummary();
            }, 1500);
        } catch (err) {
            setRollbackModal(prev => ({
                ...prev,
                loading: false,
                error: err.response?.data?.error || 'Failed to rollback transaction'
            }));
        }
    };

    const handleRollbackCancel = () => {
        setRollbackModal({ show: false, transactionId: null, loading: false, error: null, success: false });
    };

    if (loading) {
        return <div className="loading">Loading batch details...</div>;
    }

    if (error) {
        return (
            <div className="alert alert-error">
                {error}
            </div>
        );
    }

    const { batch, stage_summaries, transaction_history } = data;
    const batchSizes = batch?.sizes || [];
    const currentStage = stage_summaries?.[activeStageTab];

    return (
        <div>
            {/* Batch Info */}
            <div className="card">
                <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                        <h1 className="card-title">Batch: {batch.batch_no}</h1>
                        <p style={{ color: 'var(--text-secondary)', marginTop: '8px' }}>
                            {batch.style} • {batch.color}
                        </p>
                        <div style={{ marginTop: '12px', display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                            <strong>Initial Quantities:</strong>
                            {batchSizes.map(s => (
                                <span key={s.size} className="badge badge-info">
                                    {s.size}: {s.initial_qty}
                                </span>
                            ))}
                        </div>
                    </div>
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', maxWidth: '300px' }}>
                        <Link to={`/batch/${id}/assign`} className="btn btn-primary" style={{ fontSize: '13px', padding: '6px 12px', flex: '1' }}>
                            + Assign
                        </Link>
                        <Link to={`/batch/${id}/complete`} className="btn btn-secondary" style={{ fontSize: '13px', padding: '6px 12px', flex: '1' }}>
                            ✓ Complete
                        </Link>
                        <Link to={`/batch/${id}/transfer`} className="btn btn-primary" style={{ background: 'var(--secondary)', fontSize: '13px', padding: '6px 12px', flex: '1' }}>
                            → Transfer
                        </Link>
                        <Link to={`/batch/${id}/rework`} className="btn btn-danger" style={{ fontSize: '13px', padding: '6px 12px', flex: '1' }}>
                            ↩ Send Rework
                        </Link>
                        <Link to={`/batch/${id}/complete-rework`} className="btn btn-success" style={{ fontSize: '13px', padding: '6px 12px', flex: '1' }}>
                            ✓ Complete Rework
                        </Link>
                        <Link to={`/batch/${id}/transfer-rework`} className="btn btn-success" style={{ background: '#059669', fontSize: '13px', padding: '6px 12px', flex: '1' }}>
                            → Transfer Rework
                        </Link>
                    </div>
                </div>
            </div>

            {/* Stage Summary with Tabs */}
            <div className="card">
                <div className="card-header">
                    <h2 className="card-title">Stage Summary</h2>
                    <p style={{ color: 'var(--text-secondary)', fontSize: '14px', marginTop: '4px' }}>
                        Select a stage, then view Normal or Rework flow
                    </p>
                </div>

                {/* Main Stage Tabs */}
                <div style={{ borderBottom: '2px solid var(--border)', marginBottom: '20px' }}>
                    <div style={{ display: 'flex', gap: '4px', padding: '0 20px' }}>
                        {stage_summaries && stage_summaries.map((stage, index) => (
                            <button
                                key={stage.stage_id}
                                onClick={() => setActiveStageTab(index)}
                                style={{
                                    padding: '12px 24px',
                                    border: 'none',
                                    background: activeStageTab === index ? 'var(--primary)' : 'transparent',
                                    color: activeStageTab === index ? 'white' : 'var(--text-primary)',
                                    fontWeight: activeStageTab === index ? 'bold' : 'normal',
                                    cursor: 'pointer',
                                    borderRadius: '8px 8px 0 0',
                                    transition: 'all 0.2s',
                                    fontSize: '15px'
                                }}
                            >
                                {stage.stage_name}
                                <span style={{
                                    marginLeft: '8px',
                                    fontSize: '12px',
                                    opacity: 0.8
                                }}>
                                    ({stage.sequence})
                                </span>
                            </button>
                        ))}
                    </div>
                </div>

                {/* Sub-tabs: Normal vs Rework Flow */}
                {currentStage && (
                    <>
                        <div style={{ padding: '0 20px', marginBottom: '20px' }}>
                            <div style={{ display: 'inline-flex', gap: '8px', background: 'var(--bg-main)', padding: '4px', borderRadius: '8px' }}>
                                <button
                                    onClick={() => setActiveFlowTab('normal')}
                                    style={{
                                        padding: '8px 20px',
                                        border: 'none',
                                        background: activeFlowTab === 'normal' ? 'white' : 'transparent',
                                        color: activeFlowTab === 'normal' ? 'var(--primary)' : 'var(--text-secondary)',
                                        fontWeight: activeFlowTab === 'normal' ? 'bold' : 'normal',
                                        cursor: 'pointer',
                                        borderRadius: '6px',
                                        transition: 'all 0.2s',
                                        fontSize: '14px',
                                        boxShadow: activeFlowTab === 'normal' ? '0 2px 4px rgba(0,0,0,0.1)' : 'none'
                                    }}
                                >
                                    📦 Normal Flow
                                </button>
                                <button
                                    onClick={() => setActiveFlowTab('rework')}
                                    style={{
                                        padding: '8px 20px',
                                        border: 'none',
                                        background: activeFlowTab === 'rework' ? 'white' : 'transparent',
                                        color: activeFlowTab === 'rework' ? 'var(--warning)' : 'var(--text-secondary)',
                                        fontWeight: activeFlowTab === 'rework' ? 'bold' : 'normal',
                                        cursor: 'pointer',
                                        borderRadius: '6px',
                                        transition: 'all 0.2s',
                                        fontSize: '14px',
                                        boxShadow: activeFlowTab === 'rework' ? '0 2px 4px rgba(0,0,0,0.1)' : 'none'
                                    }}
                                >
                                    🔄 Rework Flow
                                </button>
                            </div>
                        </div>

                        {/* Content for selected flow */}
                        <div style={{ padding: '0 20px 20px 20px' }}>
                            {activeFlowTab === 'normal' ? (
                                // NORMAL FLOW TABLE
                                <div className="table-container">
                                    <table>
                                        <thead>
                                            <tr style={{ background: 'var(--primary)' }}>
                                                <th>Size</th>
                                                <th>Assigned</th>
                                                <th>Pending</th>
                                                <th>Finished</th>
                                                <th>Damage</th>
                                                <th>Available</th>
                                                <th>Transferred</th>
                                                <th>Sent to Rework</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {currentStage.sizes && currentStage.sizes.map((sizeData) => (
                                                <tr key={sizeData.size}>
                                                    <td><strong>{sizeData.size}</strong></td>
                                                    <td>{sizeData.assigned_qty}</td>
                                                    <td>
                                                        <span className={`badge ${sizeData.pending_qty > 0 ? 'badge-warning' : 'badge-success'}`}>
                                                            {sizeData.pending_qty}
                                                        </span>
                                                    </td>
                                                    <td>
                                                        <span className="badge badge-success">{sizeData.finished_qty}</span>
                                                    </td>
                                                    <td>
                                                        <span className="badge badge-danger">{sizeData.damage_qty}</span>
                                                    </td>
                                                    <td>
                                                        <strong style={{ color: 'var(--primary)' }}>{sizeData.available_to_transfer}</strong>
                                                    </td>
                                                    <td>{sizeData.transferred_qty}</td>
                                                    <td>{sizeData.sent_to_rework_qty}</td>
                                                </tr>
                                            ))}
                                            <tr style={{ background: 'var(--bg-main)', fontWeight: 'bold' }}>
                                                <td>TOTAL</td>
                                                <td>{currentStage.sizes.reduce((sum, s) => sum + s.assigned_qty, 0)}</td>
                                                <td>{currentStage.sizes.reduce((sum, s) => sum + s.pending_qty, 0)}</td>
                                                <td>{currentStage.sizes.reduce((sum, s) => sum + s.finished_qty, 0)}</td>
                                                <td>{currentStage.sizes.reduce((sum, s) => sum + s.damage_qty, 0)}</td>
                                                <td>{currentStage.sizes.reduce((sum, s) => sum + s.available_to_transfer, 0)}</td>
                                                <td>{currentStage.sizes.reduce((sum, s) => sum + s.transferred_qty, 0)}</td>
                                                <td>{currentStage.sizes.reduce((sum, s) => sum + s.sent_to_rework_qty, 0)}</td>
                                            </tr>
                                        </tbody>
                                    </table>
                                </div>
                            ) : (
                                // REWORK FLOW TABLE
                                <div className="table-container">
                                    <table>
                                        <thead>
                                            <tr style={{ background: 'var(--warning)' }}>
                                                <th>Size</th>
                                                <th>Rework Received</th>
                                                <th>Rework Pending</th>
                                                <th>Rework Finished</th>
                                                <th>Rework Damage</th>
                                                <th>Rework Available</th>
                                                <th>Rework Transferred</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {currentStage.sizes && currentStage.sizes.map((sizeData) => (
                                                <tr key={sizeData.size}>
                                                    <td><strong>{sizeData.size}</strong></td>
                                                    <td>{sizeData.rework_received_qty}</td>
                                                    <td>
                                                        <span className={`badge ${sizeData.rework_pending_qty > 0 ? 'badge-warning' : ''}`}>
                                                            {sizeData.rework_pending_qty}
                                                        </span>
                                                    </td>
                                                    <td>
                                                        <span className="badge badge-success">{sizeData.rework_finished_qty}</span>
                                                    </td>
                                                    <td>
                                                        <span className="badge badge-danger">{sizeData.rework_damage_qty}</span>
                                                    </td>
                                                    <td>
                                                        <strong style={{ color: 'var(--warning)' }}>{sizeData.rework_available_to_transfer}</strong>
                                                    </td>
                                                    <td>{sizeData.rework_transferred_qty}</td>
                                                </tr>
                                            ))}
                                            <tr style={{ background: 'var(--bg-main)', fontWeight: 'bold' }}>
                                                <td>TOTAL</td>
                                                <td>{currentStage.sizes.reduce((sum, s) => sum + s.rework_received_qty, 0)}</td>
                                                <td>{currentStage.sizes.reduce((sum, s) => sum + s.rework_pending_qty, 0)}</td>
                                                <td>{currentStage.sizes.reduce((sum, s) => sum + s.rework_finished_qty, 0)}</td>
                                                <td>{currentStage.sizes.reduce((sum, s) => sum + s.rework_damage_qty, 0)}</td>
                                                <td>{currentStage.sizes.reduce((sum, s) => sum + s.rework_available_to_transfer, 0)}</td>
                                                <td>{currentStage.sizes.reduce((sum, s) => sum + s.rework_transferred_qty, 0)}</td>
                                            </tr>
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </div>
                    </>
                )}
            </div>

            {/* Transaction History */}
            <div className="card">
                <div className="card-header">
                    <h2 className="card-title">Transaction History</h2>
                </div>

                {!transaction_history || transaction_history.length === 0 ? (
                    <div className="empty-state">
                        <h3>No transactions yet</h3>
                        <p>Start by assigning items to a stage</p>
                    </div>
                ) : (
                    <div className="table-container">
                        <table>
                            <thead>
                                <tr>
                                    <th>Type</th>
                                    <th>Size</th>
                                    <th>Stage</th>
                                    <th>Details</th>
                                    <th>Remarks</th>
                                    <th>Date</th>
                                    <th>Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {transaction_history.map((txn, index) => {
                                    let badge = 'badge-info';
                                    if (txn.transaction_type === 'COMPLETION') badge = 'badge-success';
                                    if (txn.transaction_type === 'TRANSFER') badge = 'badge-info';
                                    if (txn.transaction_type === 'REWORK') badge = 'badge-warning';
                                    if (txn.transaction_type === 'REWORK_COMPLETION') badge = 'badge-success';
                                    if (txn.transaction_type === 'REWORK_TRANSFER') badge = 'badge-warning';

                                    return (
                                        <tr key={txn.id}>
                                            <td>
                                                <span className={`badge ${badge}`}>
                                                    {txn.transaction_type}
                                                </span>
                                            </td>
                                            <td><strong>{txn.size}</strong></td>
                                            <td>
                                                {txn.stage_name}
                                                {txn.to_stage_name && ` → ${txn.to_stage_name}`}
                                                {txn.rework_to_stage_name && ` ↩ ${txn.rework_to_stage_name}`}
                                                {txn.rework_transfer_to_stage_name && ` → ${txn.rework_transfer_to_stage_name}`}
                                            </td>
                                            <td>
                                                <div style={{ fontSize: '13px' }}>
                                                    {txn.transaction_type === 'ASSIGN' && (
                                                        <div>Assigned: {txn.assign_qty}</div>
                                                    )}
                                                    {txn.transaction_type === 'COMPLETION' && (
                                                        <>
                                                            <div>Finished: {txn.finished_qty}</div>
                                                            <div>Damage: {txn.damage_qty}</div>
                                                        </>
                                                    )}
                                                    {txn.transaction_type === 'TRANSFER' && (
                                                        <div>Transferred: {txn.transfer_qty}</div>
                                                    )}
                                                    {txn.transaction_type === 'REWORK' && (
                                                        <>
                                                            <div>Rework Qty: {txn.rework_qty}</div>
                                                            <div>Cause: {txn.cause_stage_name}</div>
                                                        </>
                                                    )}
                                                    {txn.transaction_type === 'REWORK_COMPLETION' && (
                                                        <>
                                                            <div>Rework Finished: {txn.rework_finished_qty}</div>
                                                            <div>Rework Damage: {txn.rework_damage_qty}</div>
                                                        </>
                                                    )}
                                                    {txn.transaction_type === 'REWORK_TRANSFER' && (
                                                        <div>Rework Transferred: {txn.rework_transfer_qty}</div>
                                                    )}
                                                </div>
                                            </td>
                                            <td style={{ maxWidth: '200px', fontSize: '13px' }}>
                                                {txn.remarks || '-'}
                                            </td>
                                            <td style={{ fontSize: '13px' }}>
                                                {new Date(txn.created_at).toLocaleString()}
                                            </td>
                                            <td>
                                                {index === 0 && (
                                                    <button
                                                        onClick={() => handleRollbackClick(txn.id)}
                                                        className="btn btn-danger"
                                                        style={{
                                                            fontSize: '12px',
                                                            padding: '4px 8px',
                                                            background: 'var(--danger)'
                                                        }}
                                                    >
                                                        🔙 Rollback
                                                    </button>
                                                )}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

            {/* Custom Rollback Confirmation Modal */}
            {rollbackModal.show && (
                <div style={{
                    position: 'fixed',
                    top: 0,
                    left: 0,
                    right: 0,
                    bottom: 0,
                    background: 'rgba(0, 0, 0, 0.6)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    zIndex: 1000,
                    backdropFilter: 'blur(4px)'
                }}>
                    <div style={{
                        background: 'white',
                        borderRadius: '12px',
                        padding: '32px',
                        maxWidth: '480px',
                        width: '90%',
                        boxShadow: '0 20px 60px rgba(0, 0, 0, 0.3)',
                        animation: 'slideIn 0.2s ease-out'
                    }}>
                        {rollbackModal.success ? (
                            <>
                                <div style={{
                                    fontSize: '48px',
                                    textAlign: 'center',
                                    marginBottom: '16px'
                                }}>
                                    ✅
                                </div>
                                <h2 style={{
                                    textAlign: 'center',
                                    color: 'var(--success)',
                                    marginBottom: '8px'
                                }}>
                                    Rollback Successful!
                                </h2>
                                <p style={{
                                    textAlign: 'center',
                                    color: 'var(--text-secondary)'
                                }}>
                                    Transaction has been rolled back. Refreshing data...
                                </p>
                            </>
                        ) : (
                            <>
                                <div style={{
                                    fontSize: '48px',
                                    textAlign: 'center',
                                    marginBottom: '16px'
                                }}>
                                    ⚠️
                                </div>
                                <h2 style={{
                                    textAlign: 'center',
                                    marginBottom: '16px',
                                    color: 'var(--danger)'
                                }}>
                                    Rollback Transaction?
                                </h2>
                                <p style={{
                                    textAlign: 'center',
                                    color: 'var(--text-secondary)',
                                    marginBottom: '8px',
                                    lineHeight: '1.6'
                                }}>
                                    Are you sure you want to rollback this transaction?
                                </p>
                                <p style={{
                                    textAlign: 'center',
                                    color: 'var(--danger)',
                                    fontWeight: 'bold',
                                    marginBottom: '24px'
                                }}>
                                    This action cannot be undone!
                                </p>

                                {rollbackModal.error && (
                                    <div className="alert alert-error" style={{ marginBottom: '16px' }}>
                                        {rollbackModal.error}
                                    </div>
                                )}

                                <div style={{
                                    display: 'flex',
                                    gap: '12px',
                                    justifyContent: 'center'
                                }}>
                                    <button
                                        onClick={handleRollbackCancel}
                                        className="btn btn-outline"
                                        disabled={rollbackModal.loading}
                                        style={{
                                            minWidth: '120px'
                                        }}
                                    >
                                        Cancel
                                    </button>
                                    <button
                                        onClick={handleRollbackConfirm}
                                        className="btn btn-danger"
                                        disabled={rollbackModal.loading}
                                        style={{
                                            minWidth: '120px',
                                            background: 'var(--danger)'
                                        }}
                                    >
                                        {rollbackModal.loading ? 'Rolling back...' : 'Yes, Rollback'}
                                    </button>
                                </div>
                            </>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}

export default BatchDetail;

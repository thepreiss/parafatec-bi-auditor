import React, { useState } from 'react';
import { FeedbackService } from '../services/FeedbackService';
import type { FeedbackType } from '../services/FeedbackService';

import { auth } from '../lib/firebase';

interface FeedbackModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSuccess?: () => void;
}

export const FeedbackModal: React.FC<FeedbackModalProps> = ({ isOpen, onClose, onSuccess }) => {
    const [loading, setLoading] = useState(false);
    const [formData, setFormData] = useState({
        tipo: 'melhoria' as FeedbackType,
        titulo: '',
        descricao: ''
    });

    if (!isOpen) return null;

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        const user = auth.currentUser;
        if (!user) return;

        if (formData.titulo.length < 5) {
            alert('O título deve ter pelo menos 5 caracteres.');
            return;
        }
        if (formData.descricao.length < 15) {
            alert('A descrição deve ter pelo menos 15 caracteres.');
            return;
        }

        setLoading(true);
        try {
            await FeedbackService.sendFeedback({
                app: 'migration',
                userId: user.email || user.uid,
                userName: user.displayName || user.email || 'Usuário',
                tipo: formData.tipo,
                titulo: formData.titulo,
                descricao: formData.descricao
            });
            
            setFormData({ tipo: 'melhoria', titulo: '', descricao: '' });
            if (onSuccess) onSuccess();
            onClose();
        } catch (error) {
            console.error('Erro ao enviar feedback:', error);
            alert('Erro ao enviar chamado. Tente novamente.');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="modal fade show" style={{ display: 'block', backgroundColor: 'rgba(0,0,0,0.5)' }} tabIndex={-1}>
            <div className="modal-dialog modal-dialog-centered">
                <div className="modal-content shadow-lg border-0" style={{ borderRadius: '12px' }}>
                    <div className="modal-header bg-primary text-white" style={{ borderTopLeftRadius: '12px', borderTopRightRadius: '12px' }}>
                        <h5 className="modal-title font-weight-bold">
                            <i className="fa fa-paper-plane mr-2"></i> Novo Chamado / Feedback
                        </h5>
                        <button type="button" className="btn-close btn-close-white shadow-none" onClick={onClose}></button>
                    </div>

                    <form onSubmit={handleSubmit}>
                        <div className="modal-body p-4">
                            <div className="mb-3">
                                <label className="form-label font-weight-bold text-muted small">TIPO DE SOLICITAÇÃO</label>
                                <select 
                                    className="form-select form-control"
                                    value={formData.tipo}
                                    onChange={e => setFormData({ ...formData, tipo: e.target.value as FeedbackType })}
                                    required
                                >
                                    <option value="melhoria">Sugerir Melhoria</option>
                                    <option value="problema">Reportar Problema</option>
                                    <option value="novo_recurso">Propor Novo Recurso</option>
                                </select>
                            </div>

                            <div className="mb-3">
                                <label className="form-label font-weight-bold text-muted small">TÍTULO (RESUMO)</label>
                                <input 
                                    type="text" 
                                    className="form-control"
                                    placeholder="Ex: Erro no relatório de mensalistas"
                                    value={formData.titulo}
                                    onChange={e => setFormData({ ...formData, titulo: e.target.value })}
                                    required
                                    minLength={5}
                                    maxLength={60}
                                />
                            </div>

                            <div className="mb-0">
                                <label className="form-label font-weight-bold text-muted small">DESCRIÇÃO DETALHADA</label>
                                <textarea 
                                    className="form-control" 
                                    rows={4} 
                                    placeholder="Descreva aqui os detalhes da sua solicitação ou o problema encontrado..."
                                    value={formData.descricao}
                                    onChange={e => setFormData({ ...formData, descricao: e.target.value })}
                                    required
                                    minLength={15}
                                    maxLength={1000}
                                ></textarea>
                                <div className="text-right mt-1">
                                    <small className="text-muted">{formData.descricao.length}/1000</small>
                                </div>
                            </div>
                        </div>

                        <div className="modal-footer bg-light p-3 border-0" style={{ borderBottomLeftRadius: '12px', borderBottomRightRadius: '12px' }}>
                            <div className="row w-100 g-2">
                                <div className="col-4">
                                    <button type="button" className="btn btn-secondary w-100 py-2" onClick={onClose} disabled={loading}>Cancelar</button>
                                </div>
                                <div className="col-8">
                                    <button type="submit" className="btn btn-primary w-100 py-2 font-weight-bold" disabled={loading}>
                                        {loading ? <span className="spinner-border spinner-border-sm mr-2"></span> : <i className="fa fa-paper-plane mr-2"></i>}
                                        ENVIAR CHAMADO
                                    </button>
                                </div>
                            </div>
                        </div>
                    </form>
                </div>
            </div>
        </div>
    );
};

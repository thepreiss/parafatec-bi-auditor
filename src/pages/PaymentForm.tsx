import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { collection, doc, getDoc, getDocs, updateDoc, setDoc, deleteDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useCollections } from '../hooks/useCollections';
import { useConfigs } from '../hooks/useConfigs';
import { useAudit } from '../hooks/useAudit';
import type { Mensalista } from '../types';

export const PaymentForm: React.FC = () => {
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const mensalistaIdParam = searchParams.get('mensalistaId');
    const paymentIdParam = searchParams.get('paymentId');
    const { getCollection } = useCollections();
    const { getPrice } = useConfigs();
    const { logAction } = useAudit();
    
    const [loading, setLoading] = useState(false);
    const isSubmitting = React.useRef(false);
    const [mensalistas, setMensalistas] = useState<Mensalista[]>([]);
    const [selectedMensalista, setSelectedMensalista] = useState<string>(mensalistaIdParam || '');
    const [showSuccessOptions, setShowSuccessOptions] = useState(false);
    const [valorInput, setValorInput] = useState<string>('0');
    const [vencimentoManual, setVencimentoManual] = useState(false);
    
    const now = new Date();
    const currentMonth = now.getMonth() + 1;
    const currentYear = now.getFullYear();

    const [formData, setFormData] = useState({
        valorPago: 0,
        mesReferencia: currentMonth,
        anoReferencia: currentYear,
        dataPagamento: now.toISOString().split('T')[0],
        dataVencimento: new Date(now.getFullYear(), now.getMonth() + 1, now.getDate()).toISOString().split('T')[0],
        formaPagamento: 1, // Dinheiro default (matches POS/Mobile)
        observacoes: ''
    });


    useEffect(() => {
        const fetchMensalistas = async () => {
            const collName = getCollection('mensalistas');
            const snap = await getDocs(collection(db, collName));
            const list = snap.docs.map(doc => ({ 
                id: doc.id, 
                ...doc.data(),
                periodo: doc.data().periodo || 3 
            } as Mensalista));
            setMensalistas(list);
        };

        const fetchExistingPayment = async () => {
            if (!paymentIdParam || !mensalistaIdParam) return;
            const collName = getCollection('mensalistas');
            const payRef = doc(db, collName, mensalistaIdParam, 'pagamentos', paymentIdParam);
            const snap = await getDoc(payRef);
            if (snap.exists()) {
                const data = snap.data();
                setFormData({
                    valorPago: data.valorPago || 0,
                    mesReferencia: data.mesReferencia,
                    anoReferencia: data.anoReferencia,
                    dataPagamento: data.dataPagamento ? data.dataPagamento.split('/').reverse().join('-') : now.toISOString().split('T')[0],
                    dataVencimento: data.dataVencimento ? data.dataVencimento.split('/').reverse().join('-') : '',
                    formaPagamento: data.formaPagamento || 1,
                    observacoes: data.observacoes || ''
                });
                setValorInput(String(data.valorPago || 0));
                setSelectedMensalista(mensalistaIdParam);
                if (data.dataVencimento) setVencimentoManual(true);
            }
        };

        fetchMensalistas();
        fetchExistingPayment();
    }, [getCollection, paymentIdParam, mensalistaIdParam]);

    const handleSuggestPrice = () => {
        if (!selectedMensalista) {
            alert("Selecione um mensalista primeiro.");
            return;
        }
        const m = mensalistas.find(m => m.id === selectedMensalista);
        if (m) {
            const tipo = m.veiculos && m.veiculos[0] ? m.veiculos[0].tipo : 2;
            const periodo = m.periodo || 3;
            const suggestedPrice = getPrice(tipo, periodo);
            setFormData(prev => ({ ...prev, valorPago: suggestedPrice }));
            setValorInput(suggestedPrice.toString());
        }
    };

    // Update dataVencimento and Reference Period when dataPagamento or selectedMensalista changes
    useEffect(() => {
        if (vencimentoManual) return; // Respect manual user input

        const m = mensalistas.find(ms => ms.id === selectedMensalista);
        
        let nextDue: Date;
        if (m) {
            const pDate = new Date(formData.dataPagamento + 'T12:00:00Z');
            
            // Default: dia do pagamento + 30 dias (Conforme solicitado)
            nextDue = new Date(pDate.getTime() + 30 * 24 * 60 * 60 * 1000);
        } else {
            const pDate = new Date(formData.dataPagamento + 'T12:00:00Z');
            nextDue = new Date(pDate.getTime() + 30 * 24 * 60 * 60 * 1000);
        }

        if (!isNaN(nextDue.getTime())) {
            const pDate = new Date(formData.dataPagamento + 'T12:00:00Z');
            setFormData(prev => ({ 
                ...prev, 
                dataVencimento: nextDue.toISOString().split('T')[0],
                mesReferencia: pDate.getUTCMonth() + 1,
                anoReferencia: pDate.getUTCFullYear()
            }));
        }
    }, [formData.dataPagamento, selectedMensalista, mensalistas, vencimentoManual]);

    // Force R$ 0,00 if "Isento" is selected
    useEffect(() => {
        if (formData.formaPagamento === 5) {
            setFormData(prev => ({ ...prev, valorPago: 0 }));
            setValorInput('0');
        }
    }, [formData.formaPagamento]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (loading || isSubmitting.current) return;
        
        if (!selectedMensalista) {
            alert("Selecione um mensalista.");
            return;
        }

        setLoading(true);
        isSubmitting.current = true;
        
        try {
            const mensalistaColl = getCollection('mensalistas');
            
            // Format dates for the DB
            const pDate = new Date(formData.dataPagamento + 'T12:00:00Z');
            const vDate = new Date(formData.dataVencimento + 'T12:00:00Z');
            const pDataStr = `${String(pDate.getUTCDate()).padStart(2, '0')}/${String(pDate.getUTCMonth() + 1).padStart(2, '0')}/${pDate.getUTCFullYear()}`;
            const vDataStr = `${String(vDate.getUTCDate()).padStart(2, '0')}/${String(vDate.getUTCMonth() + 1).padStart(2, '0')}/${vDate.getUTCFullYear()}`;

            // Deterministic ID to prevent duplicates (Idempotency)
            // Format: YYYY_MM (e.g., 2024_03)
            const paymentId = `${formData.anoReferencia}_${String(formData.mesReferencia).padStart(2, '0')}`;
            const paymentDocRef = doc(db, mensalistaColl, selectedMensalista, 'pagamentos', paymentId);

            // If we are editing and the ID changed (period changed), delete the old one
            if (paymentIdParam && paymentIdParam !== paymentId) {
                const oldPayRef = doc(db, mensalistaColl, selectedMensalista, 'pagamentos', paymentIdParam);
                await deleteDoc(oldPayRef);
            }

            // 1. Set payment record (using setDoc with deterministic ID)
            const paymentData: any = {
                mensalistaId: selectedMensalista,
                valorPago: formData.valorPago,
                dataPagamento: pDataStr,
                dataVencimento: vDataStr,
                formaPagamento: formData.formaPagamento,
                mesReferencia: Number(formData.mesReferencia),
                anoReferencia: Number(formData.anoReferencia),
                observacoes: formData.observacoes,
                registradoPor: 'ParaFatec Admin',
            };

            if (!paymentIdParam) {
                paymentData.timestamp = Date.now();
            }

            await setDoc(paymentDocRef, paymentData, { merge: true });

            // 2. Update mensalista main document consistency 
            const m = mensalistas.find(ms => ms.id === selectedMensalista);

            // Audit Log
            await logAction(
                paymentIdParam ? 'UPDATE' : 'CREATE',
                'pagamento',
                paymentId,
                `${paymentIdParam ? 'Edição' : 'Lançamento'} de pagamento para ${m?.nome || 'Mensalista'} - Ref: ${paymentId}`
            );
            
            // Unified Sync Logic: Determine if this payment is the "Newest Contractual Month"
            // We'll trust the mesReferencia/anoReferencia for identifying the latest bill
            let isMostRecent = true;
            if (m?.proximoVencimento) {
                const [, vm, vy] = m.proximoVencimento.split('/').map(Number);
                const currentDocRefVal = (vy * 100) + vm;
                const newRefVal = (Number(formData.anoReferencia) * 100) + Number(formData.mesReferencia);
                
                // If we are paying for a month that is older than the current recorded next due, 
                // it's a late payment or a backfill.
                if (newRefVal < currentDocRefVal - 1) {
                    isMostRecent = false;
                }
            }

            if (isMostRecent) {
                // If this is the newest payment, determine status based on the Vencimento date saved
                const today = new Date();
                today.setHours(0,0,0,0);
                
                // Use the user-defined vDate instead of hardcoded 30 days
                const statusDate = new Date(vDate);
                statusDate.setHours(23, 59, 59, 999); 

                const newStatus = today.getTime() <= statusDate.getTime() ? 0 : 1;

                await updateDoc(doc(db, mensalistaColl, selectedMensalista), {
                    statusPagamento: newStatus,
                    ultimaDataPagamento: pDataStr,
                    ultimoValorPago: formData.valorPago,
                    proximoVencimento: vDataStr,
                    status: newStatus === 0 ? 'ativo' : 'atrasado',
                    updatedAt: new Date().toISOString()
                });
            } else if (m?.statusPagamento === 2) {
                // If it's an old payment but we were "Não Pago", move to "Atrasado"
                await updateDoc(doc(db, mensalistaColl, selectedMensalista), {
                    statusPagamento: 1,
                    status: 'atrasado',
                    updatedAt: new Date().toISOString()
                });
            }

            if (paymentIdParam) {
                alert("Pagamento atualizado com sucesso!");
                navigate(-1);
            } else {
                setShowSuccessOptions(true);
            }
        } catch (err: any) {
            console.error("Error registering payment:", err);
            const msg = err.code === 'permission-denied' 
                ? "Erro: Permissão negada no Firestore. (Verifique o App Check ou as Regras de Segurança)" 
                : (err.message || "Erro desconhecido.");
            alert(`Erro ao registrar pagamento: ${msg}`);
        } finally {
            setLoading(false);
            isSubmitting.current = false;
        }
    };

    const handleAnotherPayment = () => {
        // Advance to next month automatically
        const nextDate = new Date(formData.dataPagamento + 'T12:00:00Z');
        nextDate.setMonth(nextDate.getMonth() + 1);
        
        setFormData(prev => ({
            ...prev,
            dataPagamento: nextDate.toISOString().split('T')[0],
            mesReferencia: nextDate.getMonth() + 1,
            anoReferencia: nextDate.getFullYear(),
            observacoes: '' // Clear notes for next payment
        }));
        
        setVencimentoManual(false); // Reset for next month suggestion
        setShowSuccessOptions(false);
    };

    return (
        <div className="">
            <div className="page-title">
                <div className="title_left">
                    <button className="btn btn-sm btn-default" onClick={() => navigate(-1)} style={{ marginRight: '10px' }}>
                        <i className="fa fa-arrow-left"></i>
                    </button>
                    <h3>{paymentIdParam ? 'Editar' : 'Registrar'} Pagamento de Mensalidade</h3>
                </div>
            </div>
            <div className="clearfix"></div>

            <div className="row">
                <div className="col-md-8 col-sm-8 mx-auto">
                    <div className="x_panel">
                        {showSuccessOptions ? (
                            <div className="x_content text-center" style={{ padding: '40px 20px' }}>
                                <i className="fa fa-check-circle text-success" style={{ fontSize: '80px', marginBottom: '20px' }}></i>
                                <h2 className="mb-4">Pagamento Registrado!</h2>
                                <p className="lead mb-5">Deseja lançar mais um mês para este mesmo mensalista?</p>
                                
                                <div className="d-flex justify-content-center gap-3" style={{ display: 'flex', justifyContent: 'center', gap: '15px' }}>
                                    <button className="btn btn-lg btn-primary" onClick={handleAnotherPayment}>
                                        <i className="fa fa-plus"></i> Lançar Próximo Mês
                                    </button>
                                    <button className="btn btn-lg btn-default" onClick={() => navigate('/pagamentos')}>
                                        <i className="fa fa-list"></i> Voltar para Lista
                                    </button>
                                </div>
                            </div>
                        ) : (
                            <div className="x_content">
                                <form className="form-horizontal form-label-left" onSubmit={handleSubmit}>
                                    <div className="item form-group">
                                        <label className="col-form-label col-md-3 col-sm-3 label-align">Mensalista <span className="required">*</span></label>
                                        <div className="col-md-6 col-sm-6">
                                            <select 
                                                className="form-control" 
                                                required 
                                                value={selectedMensalista} 
                                                onChange={e => setSelectedMensalista(e.target.value)}
                                                disabled={!!mensalistaIdParam}
                                            >
                                                <option value="">Selecione...</option>
                                                {mensalistas.map(m => (
                                                    <option key={m.id} value={m.id}>{m.nome}</option>
                                                ))}
                                            </select>
                                        </div>
                                    </div>
                                    <div className="item form-group">
                                        <label className="col-form-label col-md-3 col-sm-3 label-align">Mês Referência</label>
                                        <div className="col-md-3 col-sm-3">
                                            <input type="number" className="form-control" min="1" max="12" value={formData.mesReferencia} onChange={e => setFormData({...formData, mesReferencia: Number(e.target.value)})} />
                                        </div>
                                        <div className="col-md-3 col-sm-3">
                                            <input type="number" className="form-control" value={formData.anoReferencia} onChange={e => setFormData({...formData, anoReferencia: Number(e.target.value)})} />
                                        </div>
                                    </div>
                                    <div className="item form-group">
                                        <label className="col-form-label col-md-3 col-sm-3 label-align">Valor Pago (R$)</label>
                                        <div className="col-md-6 col-sm-6">
                                            <div className="input-group">
                                                <input 
                                                    type="text" 
                                                    className="form-control" 
                                                    placeholder="0.00"
                                                    value={valorInput} 
                                                    disabled={formData.formaPagamento === 5}
                                                    onChange={e => {
                                                        const val = e.target.value.replace(',', '.').replace(/[^0-9.]/g, '');
                                                        // Allow only one decimal point
                                                        const parts = val.split('.');
                                                        if (parts.length > 2) return;
                                                        
                                                        setValorInput(val);
                                                        setFormData({...formData, valorPago: parseFloat(val) || 0});
                                                    }}
                                                />
                                                <span className="input-group-btn">
                                                    <button 
                                                        type="button" 
                                                        className="btn btn-info" 
                                                        onClick={handleSuggestPrice}
                                                        disabled={formData.formaPagamento === 5}
                                                        title="Sugerir valor com base na configuração"
                                                    >
                                                        <i className="fa fa-magic"></i> Sugerir
                                                    </button>
                                                </span>
                                            </div>
                                            {formData.formaPagamento === 5 ? (
                                                <small className="text-warning"><strong>Isenção:</strong> Valor travado em R$ 0,00.</small>
                                            ) : (
                                                <small className="text-info">Digite o valor ou clique em <strong>Sugerir</strong> para usar o padrão.</small>
                                            )}
                                        </div>
                                    </div>
                                    <div className="item form-group">
                                        <label className="col-form-label col-md-3 col-sm-3 label-align">Data do Pagamento</label>
                                        <div className="col-md-6 col-sm-6">
                                            <input type="date" className="form-control" value={formData.dataPagamento} onChange={e => setFormData({...formData, dataPagamento: e.target.value})} />
                                        </div>
                                    </div>
                                    <div className="item form-group">
                                        <label className="col-form-label col-md-3 col-sm-3 label-align">Data do Próximo Vencimento</label>
                                        <div className="col-md-6 col-sm-6">
                                            <input 
                                                type="date" 
                                                className="form-control" 
                                                value={formData.dataVencimento} 
                                                onChange={e => {
                                                    setVencimentoManual(true);
                                                    setFormData({...formData, dataVencimento: e.target.value});
                                                }} 
                                            />
                                            <small className="text-muted">Sugerido: 1 mês após o pagamento. <strong>{vencimentoManual ? '(Editado Manulamente)' : ''}</strong></small>
                                        </div>
                                    </div>
                                    <div className="item form-group">
                                        <label className="col-form-label col-md-3 col-sm-3 label-align">Método</label>
                                        <div className="col-md-6 col-sm-6">
                                            <select className="form-control" value={formData.formaPagamento} onChange={e => setFormData({...formData, formaPagamento: Number(e.target.value)})}>
                                                <option value={1}>Dinheiro (💵)</option>
                                                <option value={2}>Pix (⚡)</option>
                                                <option value={3}>Cartão de Crédito (💳)</option>
                                                <option value={4}>Cartão de Débito (💳)</option>
                                                <option value={5}>Isento (🎓)</option>
                                            </select>
                                        </div>
                                    </div>
                                    <div className="item form-group">
                                        <label className="col-form-label col-md-3 col-sm-3 label-align">Observações</label>
                                        <div className="col-md-6 col-sm-6">
                                            <textarea 
                                                className="form-control" 
                                                rows={2} 
                                                maxLength={100} 
                                                value={formData.observacoes} 
                                                onChange={e => setFormData({...formData, observacoes: e.target.value})}
                                                placeholder="Notas adicionais..."
                                            />
                                        </div>
                                    </div>
                                    <div className="ln_solid"></div>
                                    <div className="item form-group">
                                        <div className="col-md-6 col-sm-6 offset-md-3">
                                            <button className="btn btn-primary" type="button" onClick={() => navigate(-1)} disabled={loading}>Voltar</button>
                                            <button className="btn btn-success" type="submit" disabled={loading}>
                                                {loading ? (
                                                    <span><i className="fa fa-spinner fa-spin"></i> Processando...</span>
                                                ) : 'Salvar Pagamento'}
                                            </button>
                                        </div>
                                    </div>
                                </form>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};

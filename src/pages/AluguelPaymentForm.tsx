import React, { useState, useEffect } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useCollections } from '../hooks/useCollections';
import { useAudit } from '../hooks/useAudit';

export const AluguelPaymentForm: React.FC = () => {
    const { id } = useParams<{ id: string }>(); // aluguel ID
    const navigate = useNavigate();
    const { getCollection } = useCollections();
    const { logAction } = useAudit();

    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [aluguel, setAluguel] = useState<any>(null);

    const now = new Date();
    const currentMonth = now.getMonth() + 1;
    const currentYear = now.getFullYear();

    const [formData, setFormData] = useState({
        valorPago: 0,
        mesReferencia: currentMonth,
        anoReferencia: currentYear,
        dataPagamento: now.toISOString().split('T')[0],
        dataVencimento: new Date(now.getFullYear(), now.getMonth() + 1, now.getDate()).toISOString().split('T')[0],
        formaPagamento: 1, // Dinheiro
        observacoes: ''
    });

    useEffect(() => {
        const fetchAluguel = async () => {
            if (!id) return;
            try {
                const collName = getCollection('alugueis');
                const docSnap = await getDoc(doc(db, collName, id));
                if (docSnap.exists()) {
                    const data = docSnap.data();
                    setAluguel({ id: docSnap.id, ...data });
                    setFormData(prev => ({
                        ...prev,
                        valorPago: data.valorMensal || 0
                    }));
                } else {
                    alert('Aluguel não encontrado!');
                    navigate('/alugueis');
                }
            } catch (err) {
                console.error(err);
                alert('Erro ao carregar os dados.');
            } finally {
                setLoading(false);
            }
        };
        fetchAluguel();
    }, [id, getCollection, navigate]);

    useEffect(() => {
        const pDate = new Date(formData.dataPagamento + 'T12:00:00Z');
        const nextDue = new Date(pDate.getTime() + 30 * 24 * 60 * 60 * 1000);
        if (!isNaN(nextDue.getTime())) {
            setFormData(prev => ({ 
                ...prev, 
                dataVencimento: nextDue.toISOString().split('T')[0],
                mesReferencia: pDate.getUTCMonth() + 1,
                anoReferencia: pDate.getUTCFullYear()
            }));
        }
    }, [formData.dataPagamento]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setSaving(true);
        try {
            const collName = getCollection('alugueis');
            const pDate = new Date(formData.dataPagamento + 'T12:00:00Z');
            const vDate = new Date(formData.dataVencimento + 'T12:00:00Z');
            const pDataStr = `${String(pDate.getUTCDate()).padStart(2, '0')}/${String(pDate.getUTCMonth() + 1).padStart(2, '0')}/${pDate.getUTCFullYear()}`;
            const vDataStr = `${String(vDate.getUTCDate()).padStart(2, '0')}/${String(vDate.getUTCMonth() + 1).padStart(2, '0')}/${vDate.getUTCFullYear()}`;

            const paymentId = `${formData.anoReferencia}_${String(formData.mesReferencia).padStart(2, '0')}`;
            const paymentDocRef = doc(db, collName, id!, 'pagamentos', paymentId);

            const paymentData = {
                valorPago: formData.valorPago,
                dataPagamento: pDataStr,
                dataVencimento: vDataStr,
                formaPagamento: formData.formaPagamento,
                mesReferencia: Number(formData.mesReferencia),
                anoReferencia: Number(formData.anoReferencia),
                observacoes: formData.observacoes,
                registradoPor: 'ParaFatec Admin',
                timestamp: Date.now()
            };

            await setDoc(paymentDocRef, paymentData, { merge: true });

            await logAction('CREATE', 'pagamento_aluguel', paymentId, `Pagamento recebido do aluguel ${aluguel.contratante}`);

            // Atualiza o documento principal de aluguel
            const today = new Date();
            today.setHours(0,0,0,0);
            const statusDate = new Date(vDate);
            statusDate.setHours(23, 59, 59, 999);
            const newStatusPagamento = today.getTime() <= statusDate.getTime() ? 0 : 1;

            await updateDoc(doc(db, collName, id!), {
                statusPagamento: newStatusPagamento,
                ultimaDataPagamento: pDataStr,
                proximoVencimento: vDataStr,
                updatedAt: new Date().toISOString()
            });

            alert('Pagamento registrado com sucesso!');
            navigate('/alugueis');
        } catch (err) {
            console.error('Error recording payment:', err);
            alert('Erro ao registrar o pagamento.');
        } finally {
            setSaving(false);
        }
    };

    if (loading) return <div className="text-center py-5">Carregando...</div>;

    return (
        <div className="">
            <div className="page-title">
                <div className="title_left">
                    <h3>Registrar Pagamento de Aluguel</h3>
                </div>
            </div>

            <div className="clearfix"></div>

            <div className="row">
                <div className="col-md-8 col-sm-12 mx-auto">
                    <div className="x_panel">
                        <div className="x_title">
                            <h2>{aluguel?.contratante} <small>{aluguel?.espaco}</small></h2>
                            <div className="clearfix"></div>
                        </div>
                        <div className="x_content">
                            <form className="form-horizontal form-label-left" onSubmit={handleSubmit}>
                                <div className="form-group row">
                                    <label className="control-label col-md-3 col-sm-3 text-right">Valor Mensal Previsto</label>
                                    <div className="col-md-6 col-sm-6">
                                        <input type="text" className="form-control" disabled value={`R$ ${(aluguel?.valorMensal || 0).toFixed(2)}`} />
                                    </div>
                                </div>
                                <div className="form-group row">
                                    <label className="control-label col-md-3 col-sm-3 text-right">Mês Referência</label>
                                    <div className="col-md-3 col-sm-3">
                                        <input type="number" className="form-control" min="1" max="12" value={formData.mesReferencia} onChange={e => setFormData(prev => ({...prev, mesReferencia: Number(e.target.value)}))} />
                                    </div>
                                    <div className="col-md-3 col-sm-3">
                                        <input type="number" className="form-control" value={formData.anoReferencia} onChange={e => setFormData(prev => ({...prev, anoReferencia: Number(e.target.value)}))} />
                                    </div>
                                </div>
                                <div className="form-group row">
                                    <label className="control-label col-md-3 col-sm-3 text-right">Valor Pago (R$) <span className="required">*</span></label>
                                    <div className="col-md-6 col-sm-6">
                                        <input 
                                            type="number" 
                                            step="0.01"
                                            className="form-control" 
                                            required 
                                            value={formData.valorPago}
                                            onChange={e => setFormData(prev => ({...prev, valorPago: parseFloat(e.target.value) || 0}))}
                                        />
                                    </div>
                                </div>
                                <div className="form-group row">
                                    <label className="control-label col-md-3 col-sm-3 text-right">Data do Pagamento <span className="required">*</span></label>
                                    <div className="col-md-6 col-sm-6">
                                        <input 
                                            type="date" 
                                            className="form-control" 
                                            required 
                                            value={formData.dataPagamento}
                                            onChange={e => setFormData(prev => ({...prev, dataPagamento: e.target.value}))}
                                        />
                                    </div>
                                </div>
                                <div className="form-group row">
                                    <label className="control-label col-md-3 col-sm-3 text-right">Próximo Vencimento <span className="required">*</span></label>
                                    <div className="col-md-6 col-sm-6">
                                        <input 
                                            type="date" 
                                            className="form-control" 
                                            required 
                                            value={formData.dataVencimento}
                                            onChange={e => setFormData(prev => ({...prev, dataVencimento: e.target.value}))}
                                        />
                                    </div>
                                </div>
                                <div className="form-group row">
                                    <label className="control-label col-md-3 col-sm-3 text-right">Método <span className="required">*</span></label>
                                    <div className="col-md-6 col-sm-6">
                                        <select className="form-control" value={formData.formaPagamento} onChange={e => setFormData(prev => ({...prev, formaPagamento: Number(e.target.value)}))}>
                                            <option value={1}>Dinheiro (💵)</option>
                                            <option value={2}>Pix (⚡)</option>
                                            <option value={3}>Cartão de Crédito (💳)</option>
                                            <option value={4}>Cartão de Débito (💳)</option>
                                        </select>
                                    </div>
                                </div>
                                <div className="form-group row">
                                    <label className="control-label col-md-3 col-sm-3 text-right">Observações</label>
                                    <div className="col-md-6 col-sm-6">
                                        <textarea 
                                            className="form-control" 
                                            rows={2}
                                            value={formData.observacoes}
                                            onChange={e => setFormData(prev => ({...prev, observacoes: e.target.value}))}
                                        />
                                    </div>
                                </div>

                                <div className="ln_solid"></div>
                                <div className="form-group row">
                                    <div className="col-md-9 col-sm-9 offset-md-3">
                                        <Link to="/alugueis" className="btn btn-primary mr-3">Cancelar</Link>
                                        <button type="submit" className="btn btn-success" disabled={saving}>
                                            {saving ? 'Registrando...' : 'Registrar Pagamento'}
                                        </button>
                                    </div>
                                </div>
                            </form>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

import React, { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { doc, getDoc, addDoc, updateDoc, collection } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useCollections } from '../hooks/useCollections';
import type { Expense } from '../types';

export const ExpenseForm: React.FC = () => {
    const { id } = useParams();
    const navigate = useNavigate();
    const { getCollection } = useCollections();
    const [loading, setLoading] = useState(false);

    const categories = ["Infraestrutura", "Aluguel", "Energia", "Água", "Internet", "Limpeza", "Manutenção", "Prolabore", "Segurança", "Impostos", "Marketing", "Outros"];

    const initialFormState: Partial<Expense> = {
        description: '',
        value: 0,
        type: 2, // Ocasional (Fixado conforme workflow)
        category: 'Outros',
        referenceMonth: new Date().getMonth() + 1,
        referenceYear: new Date().getFullYear(),
        dueDate: new Date().toISOString().split('T')[0],
        status: 0, // Pendente
    };

    const [formData, setFormData] = useState<Partial<Expense>>(initialFormState);
    const [valorInput, setValorInput] = useState('0.00');

    useEffect(() => {
        if (id) {
            const fetchExpense = async () => {
                const docRef = doc(db, getCollection('despesas'), id);
                const docSnap = await getDoc(docRef);
                if (docSnap.exists()) {
                    const data = docSnap.data() as Expense;
                    setFormData(data);
                    setValorInput(data.value.toString());
                }
            };
            fetchExpense();
        }
    }, [id, getCollection]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        try {
            const collName = getCollection('despesas');
            const dataToSave = {
                ...formData,
                value: parseFloat(valorInput) || 0,
                createdAt: formData.createdAt || new Date().toISOString()
            };

            if (id) {
                await updateDoc(doc(db, collName, id), dataToSave);
                alert("Despesa atualizada com sucesso!");
            } else {
                await addDoc(collection(db, collName), dataToSave);
                alert("Despesa cadastrada com sucesso!");
            }
            navigate('/financas/despesas');
        } catch (err) {
            console.error(err);
            alert("Erro ao salvar despesa.");
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="">
            <div className="page-title">
                <div className="title_left">
                    <button className="btn btn-sm btn-default" onClick={() => navigate(-1)} style={{ marginRight: '10px' }}>
                        <i className="fa fa-arrow-left"></i>
                    </button>
                    <h3>{id ? 'Editar Despesa' : 'Nova Despesa'}</h3>
                </div>
            </div>
            <div className="clearfix"></div>

            <div className="row">
                <div className="col-md-12 col-sm-12">
                    <div className="x_panel">
                        <div className="x_title">
                            <h2>Informações da Despesa <small>Controle financeiro</small></h2>
                            <div className="clearfix"></div>
                        </div>
                        <div className="x_content">
                            <br />
                            <form className="form-horizontal form-label-left" onSubmit={handleSubmit}>
                                <div className="item form-group">
                                    <label className="col-form-label col-md-3 col-sm-3 label-align">Descrição <span className="required">*</span></label>
                                    <div className="col-md-6 col-sm-6">
                                        <input 
                                            type="text" 
                                            className="form-control" 
                                            required 
                                            maxLength={100}
                                            placeholder="Ex: Aluguel da Sede, Conta de Luz..."
                                            value={formData.description} 
                                            onChange={e => setFormData({...formData, description: e.target.value})} 
                                        />
                                    </div>
                                </div>

                                <div className="item form-group">
                                    <label className="col-form-label col-md-3 col-sm-3 label-align">Categoria <span className="required">*</span></label>
                                    <div className="col-md-6 col-sm-6">
                                        <select 
                                            className="form-control" 
                                            value={formData.category} 
                                            onChange={e => setFormData({...formData, category: e.target.value})}
                                        >
                                            {categories.map(c => <option key={c} value={c}>{c}</option>)}
                                        </select>
                                    </div>
                                </div>

                                <div className="item form-group" style={{ display: 'none' }}>
                                    <label className="col-form-label col-md-3 col-sm-3 label-align">Tipo da Despesa <span className="required">*</span></label>
                                    <div className="col-md-6 col-sm-6">
                                        <input type="hidden" value={2} />
                                    </div>
                                </div>

                                <div className="item form-group">
                                    <label className="col-form-label col-md-3 col-sm-3 label-align">Valor (R$) <span className="required">*</span></label>
                                    <div className="col-md-6 col-sm-6">
                                        <input 
                                            type="text" 
                                            className="form-control" 
                                            value={valorInput} 
                                            onChange={e => setValorInput(e.target.value.replace(',', '.').replace(/[^0-9.]/g, ''))} 
                                            required
                                        />
                                    </div>
                                </div>

                                <div className="item form-group">
                                    <label className="col-form-label col-md-3 col-sm-3 label-align">Competência <span className="required">*</span></label>
                                    <div className="col-md-3 col-sm-3">
                                        <select className="form-control" value={formData.referenceMonth} onChange={e => setFormData({...formData, referenceMonth: Number(e.target.value)})}>
                                            {Array.from({ length: 12 }, (_, i) => (
                                                <option key={i + 1} value={i + 1}>
                                                    {new Date(0, i).toLocaleString('pt-BR', { month: 'long' })}
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                    <div className="col-md-3 col-sm-3">
                                        <select className="form-control" value={formData.referenceYear} onChange={e => setFormData({...formData, referenceYear: Number(e.target.value)})}>
                                            {[2024, 2025, 2026, 2027].map(y => (
                                                <option key={y} value={y}>{y}</option>
                                            ))}
                                        </select>
                                    </div>
                                </div>

                                <div className="item form-group">
                                    <label className="col-form-label col-md-3 col-sm-3 label-align">Vencimento <span className="required">*</span></label>
                                    <div className="col-md-6 col-sm-6">
                                        <input 
                                            type="date" 
                                            className="form-control" 
                                            value={formData.dueDate} 
                                            onChange={e => setFormData({...formData, dueDate: e.target.value})} 
                                            required 
                                        />
                                    </div>
                                </div>

                                <div className="item form-group">
                                    <label className="col-form-label col-md-3 col-sm-3 label-align">Status <span className="required">*</span></label>
                                    <div className="col-md-6 col-sm-6">
                                        <div className="radio">
                                            <label>
                                                <input type="radio" checked={formData.status === 0} onChange={() => setFormData({...formData, status: 0})} /> Pendente
                                            </label>
                                        </div>
                                        <div className="radio">
                                            <label>
                                                <input type="radio" checked={formData.status === 1} onChange={() => setFormData({...formData, status: 1})} /> Pago
                                            </label>
                                        </div>
                                    </div>
                                </div>

                                <div className="ln_solid"></div>
                                <div className="item form-group">
                                    <div className="col-md-6 col-sm-6 offset-md-3">
                                        <button className="btn btn-primary" type="button" onClick={() => navigate(-1)}>Cancelar</button>
                                        <button type="submit" className="btn btn-success" disabled={loading}>
                                            {loading ? 'Salvando...' : 'Salvar Despesa'}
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

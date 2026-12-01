import React, { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { doc, getDoc, addDoc, updateDoc, collection } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useCollections } from '../hooks/useCollections';
import type { Recurrence } from '../types';

export const RecurrenceForm: React.FC = () => {
    const { id } = useParams();
    const navigate = useNavigate();
    const { getCollection } = useCollections();
    const [loading, setLoading] = useState(false);

    const categories = ["Infraestrutura", "Aluguel", "Energia", "Água", "Internet", "Limpeza", "Manutenção", "Prolabore", "Segurança", "Impostos", "Marketing", "Outros"];

    const initialFormState: Partial<Recurrence> = {
        description: '',
        value: 0,
        category: 'Outros',
        frequency: 3, // Mensal
        targetDay: 1,
        targetMonth: 1,
        startDate: new Date().toISOString().split('T')[0],
        endDate: null,
        type: 1 // Fixa
    };

    const [formData, setFormData] = useState<Partial<Recurrence>>(initialFormState);
    const [valorInput, setValorInput] = useState('0.00');
    const [hasEndDate, setHasEndDate] = useState(false);

    useEffect(() => {
        if (id) {
            const fetchRecurrence = async () => {
                const docRef = doc(db, getCollection('recorrencias'), id);
                const docSnap = await getDoc(docRef);
                if (docSnap.exists()) {
                    const data = docSnap.data() as Recurrence;
                    setFormData(data);
                    setValorInput(data.value.toString());
                    setHasEndDate(!!data.endDate);
                }
            };
            fetchRecurrence();
        }
    }, [id, getCollection]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        try {
            const collName = getCollection('recorrencias');
            const dataToSave = {
                ...formData,
                value: parseFloat(valorInput) || 0,
                endDate: hasEndDate ? formData.endDate : null,
                createdAt: formData.createdAt || new Date().toISOString()
            };

            if (id) {
                await updateDoc(doc(db, collName, id), dataToSave);
                alert("Modelo de recorrência atualizado!");
            } else {
                await addDoc(collection(db, collName), dataToSave);
                alert("Modelo de recorrência cadastrado!");
            }
            navigate('/financas/recorrencias');
        } catch (err) {
            console.error(err);
            alert("Erro ao salvar recorrência.");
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
                    <h3>{id ? 'Editar Recorrência' : 'Nova Recorrência'}</h3>
                </div>
            </div>
            <div className="clearfix"></div>

            <div className="row">
                <div className="col-md-12 col-sm-12">
                    <div className="x_panel">
                        <div className="x_title">
                            <h2>Configuração de Template <small>Defina a regra de repetição</small></h2>
                            <div className="clearfix"></div>
                        </div>
                        <div className="x_content">
                            <br />
                            <form className="form-horizontal form-label-left" onSubmit={handleSubmit}>
                                <div className="item form-group">
                                    <label className="col-form-label col-md-3 col-sm-3 label-align">Descrição do Custo <span className="required">*</span></label>
                                    <div className="col-md-6 col-sm-6">
                                        <input 
                                            type="text" 
                                            className="form-control" 
                                            required 
                                            placeholder="Ex: Aluguel Mensal, Limpeza Semanal..."
                                            value={formData.description} 
                                            onChange={e => setFormData({...formData, description: e.target.value})} 
                                        />
                                    </div>
                                </div>

                                <div className="item form-group">
                                    <label className="col-form-label col-md-3 col-sm-3 label-align">Valor Unitário (R$) <span className="required">*</span></label>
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
                                    <label className="col-form-label col-md-3 col-sm-3 label-align">Frequência / Cadência <span className="required">*</span></label>
                                    <div className="col-md-6 col-sm-6">
                                        <select 
                                            className="form-control" 
                                            value={formData.frequency} 
                                            onChange={e => setFormData({...formData, frequency: Number(e.target.value) as 1|2|3|4})}
                                        >
                                            <option value={1}>Diário</option>
                                            <option value={2}>Semanal</option>
                                            <option value={3}>Mensal</option>
                                            <option value={4}>Anual</option>
                                        </select>
                                    </div>
                                </div>

                                {/* Custom Selection based on frequency */}
                                {formData.frequency === 2 && (
                                    <div className="item form-group">
                                        <label className="col-form-label col-md-3 col-sm-3 label-align">Dia da Semana <span className="required">*</span></label>
                                        <div className="col-md-6 col-sm-6">
                                            <select className="form-control" value={formData.targetDay} onChange={e => setFormData({...formData, targetDay: Number(e.target.value)})}>
                                                {["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"].map((d, i) => (
                                                    <option key={i} value={i}>{d}</option>
                                                ))}
                                            </select>
                                        </div>
                                    </div>
                                )}

                                {formData.frequency === 3 && (
                                    <div className="item form-group">
                                        <label className="col-form-label col-md-3 col-sm-3 label-align">Dia do Mês <span className="required">*</span></label>
                                        <div className="col-md-6 col-sm-6">
                                            <input 
                                                type="number" 
                                                className="form-control" 
                                                min={1} max={31} 
                                                value={formData.targetDay} 
                                                onChange={e => setFormData({...formData, targetDay: Number(e.target.value)})} 
                                            />
                                        </div>
                                    </div>
                                )}

                                {formData.frequency === 4 && (
                                    <div className="item form-group">
                                        <label className="col-form-label col-md-3 col-sm-3 label-align">Mês/Dia <span className="required">*</span></label>
                                        <div className="col-md-3 col-sm-3">
                                            <select className="form-control" value={formData.targetMonth} onChange={e => setFormData({...formData, targetMonth: Number(e.target.value)})}>
                                                {Array.from({ length: 12 }, (_, i) => (
                                                    <option key={i + 1} value={i + 1}>{new Date(0, i).toLocaleString('pt-BR', { month: 'long' })}</option>
                                                ))}
                                            </select>
                                        </div>
                                        <div className="col-md-3 col-sm-3">
                                            <input 
                                                type="number" 
                                                className="form-control" 
                                                min={1} max={31} 
                                                value={formData.targetDay} 
                                                onChange={e => setFormData({...formData, targetDay: Number(e.target.value)})} 
                                            />
                                        </div>
                                    </div>
                                )}

                                <div className="item form-group">
                                    <label className="col-form-label col-md-3 col-sm-3 label-align">Data de Início <span className="required">*</span></label>
                                    <div className="col-md-6 col-sm-6">
                                        <input 
                                            type="date" 
                                            className="form-control" 
                                            value={formData.startDate} 
                                            onChange={e => setFormData({...formData, startDate: e.target.value})} 
                                            required 
                                        />
                                    </div>
                                </div>

                                <div className="item form-group">
                                    <label className="col-form-label col-md-3 col-sm-3 label-align">Data de Término</label>
                                    <div className="col-md-6 col-sm-6">
                                        <div className="checkbox">
                                            <label>
                                                <input type="checkbox" checked={hasEndDate} onChange={e => setHasEndDate(e.target.checked)} /> Definir data fim
                                            </label>
                                        </div>
                                        {hasEndDate && (
                                            <input 
                                                type="date" 
                                                className="form-control mt-2" 
                                                value={formData.endDate || ''} 
                                                onChange={e => setFormData({...formData, endDate: e.target.value})} 
                                            />
                                        )}
                                        {!hasEndDate && <small className="text-success">Repetir indefinidamente (Para sempre)</small>}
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

                                <div className="ln_solid"></div>
                                <div className="item form-group">
                                    <div className="col-md-6 col-sm-6 offset-md-3">
                                        <button className="btn btn-primary" type="button" onClick={() => navigate(-1)}>Cancelar</button>
                                        <button type="submit" className="btn btn-success" disabled={loading}>
                                            {loading ? 'Salvando...' : 'Salvar Modelo'}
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

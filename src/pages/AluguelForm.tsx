import React, { useState, useEffect } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { collection, doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useCollections } from '../hooks/useCollections';
import { useAudit } from '../hooks/useAudit';

import type { Aluguel } from '../types';

export const AluguelForm: React.FC = () => {
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();
    const { getCollection } = useCollections();
    const { logAction } = useAudit();
    
    const [loading, setLoading] = useState(!!id);
    const [saving, setSaving] = useState(false);
    
    const [formData, setFormData] = useState<Partial<Aluguel>>({
        contratante: '',
        telefone: '',
        espaco: '',
        vagasOcupadas: 0,
        valorMensal: 0,
        dataInicio: new Date().toISOString().split('T')[0],
        status: 1,
        statusPagamento: 0
    });

    useEffect(() => {
        if (id) {
            const fetchAluguel = async () => {
                try {
                    const collName = getCollection('alugueis');
                    const docSnap = await getDoc(doc(db, collName, id));
                    if (docSnap.exists()) {
                        setFormData({
                            id: docSnap.id,
                            ...docSnap.data()
                        });
                    } else {
                        alert("Aluguel não encontrado!");
                        navigate('/alugueis');
                    }
                } catch (err) {
                    console.error("Error fetching aluguel:", err);
                    alert("Erro ao carregar os dados.");
                } finally {
                    setLoading(false);
                }
            };
            fetchAluguel();
        }
    }, [id, getCollection, navigate]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setSaving(true);

        try {
            const collName = getCollection('alugueis');
            const dataToSave = {
                ...formData,
                vagasOcupadas: Number(formData.vagasOcupadas),
                valorMensal: Number(formData.valorMensal)
            };

            if (id) {
                // Update
                delete dataToSave.id;
                await updateDoc(doc(db, collName, id), dataToSave);
                await logAction('UPDATE', 'aluguel', id, `Atualizou dados do aluguel: ${formData.contratante}`);
            } else {
                // Create
                const newDocRef = doc(collection(db, collName));
                await setDoc(newDocRef, {
                    ...dataToSave,
                    createdAt: Date.now()
                });
                await logAction('CREATE', 'aluguel', newDocRef.id, `Cadastrou novo aluguel: ${formData.contratante}`);
            }

            alert("Salvo com sucesso!");
            navigate('/alugueis');
        } catch (err) {
            console.error("Error saving aluguel:", err);
            alert("Erro ao salvar.");
        } finally {
            setSaving(false);
        }
    };

    if (loading) return <div className="text-center py-5">Carregando...</div>;

    return (
        <div className="">
            <div className="page-title">
                <div className="title_left">
                    <h3>{id ? 'Editar Aluguel' : 'Novo Aluguel de Espaço'}</h3>
                </div>
            </div>

            <div className="clearfix"></div>

            <div className="row">
                <div className="col-md-12 col-sm-12">
                    <div className="x_panel">
                        <div className="x_title">
                            <h2>Informações do Contrato <small>Preencha os dados do locatário</small></h2>
                            <div className="clearfix"></div>
                        </div>
                        <div className="x_content">
                            <br />
                            <form className="form-horizontal form-label-left" onSubmit={handleSubmit}>
                                <div className="form-group row">
                                    <label className="control-label col-md-3 col-sm-3 text-right">Contratante <span className="required">*</span></label>
                                    <div className="col-md-6 col-sm-6">
                                        <input 
                                            type="text" 
                                            className="form-control" 
                                            required 
                                            placeholder="Ex: João da Silva (Caminhoneiro)"
                                            value={formData.contratante}
                                            onChange={e => setFormData(prev => ({...prev, contratante: e.target.value}))}
                                        />
                                    </div>
                                </div>

                                <div className="form-group row">
                                    <label className="control-label col-md-3 col-sm-3 text-right">Telefone / Celular</label>
                                    <div className="col-md-6 col-sm-6">
                                        <input 
                                            type="text" 
                                            className="form-control" 
                                            placeholder="(11) 99999-9999"
                                            value={formData.telefone || ''}
                                            onChange={e => setFormData(prev => ({...prev, telefone: e.target.value}))}
                                        />
                                    </div>
                                </div>

                                <div className="form-group row">
                                    <label className="control-label col-md-3 col-sm-3 text-right">Espaço / Descrição <span className="required">*</span></label>
                                    <div className="col-md-6 col-sm-6">
                                        <input 
                                            type="text" 
                                            className="form-control" 
                                            required 
                                            placeholder="Ex: Vaga do Caminhão, Espaço para o Cavalinho..."
                                            value={formData.espaco}
                                            onChange={e => setFormData(prev => ({...prev, espaco: e.target.value}))}
                                        />
                                    </div>
                                </div>

                                <div className="form-group row">
                                    <label className="control-label col-md-3 col-sm-3 text-right">Vagas Ocupadas no Pátio (Carros)</label>
                                    <div className="col-md-3 col-sm-3">
                                        <input 
                                            type="number" 
                                            className="form-control" 
                                            min="0"
                                            value={formData.vagasOcupadas}
                                            onChange={e => setFormData(prev => ({...prev, vagasOcupadas: Number(e.target.value)}))}
                                        />
                                        <small className="text-muted">Deixe 0 se não interferir na lotação de carros e motos.</small>
                                    </div>
                                </div>

                                <div className="form-group row">
                                    <label className="control-label col-md-3 col-sm-3 text-right">Valor Mensal (R$) <span className="required">*</span></label>
                                    <div className="col-md-3 col-sm-3">
                                        <input 
                                            type="number" 
                                            step="0.01"
                                            className="form-control" 
                                            required 
                                            value={formData.valorMensal}
                                            onChange={e => setFormData(prev => ({...prev, valorMensal: parseFloat(e.target.value) || 0}))}
                                        />
                                    </div>
                                </div>

                                <div className="form-group row">
                                    <label className="control-label col-md-3 col-sm-3 text-right">Data de Início <span className="required">*</span></label>
                                    <div className="col-md-3 col-sm-3">
                                        <input 
                                            type="date" 
                                            className="form-control" 
                                            required 
                                            value={formData.dataInicio}
                                            onChange={e => setFormData(prev => ({...prev, dataInicio: e.target.value}))}
                                        />
                                    </div>
                                </div>

                                <div className="form-group row">
                                    <label className="control-label col-md-3 col-sm-3 text-right">Status</label>
                                    <div className="col-md-6 col-sm-6">
                                        <select 
                                            className="form-control"
                                            value={formData.status}
                                            onChange={e => setFormData(prev => ({...prev, status: Number(e.target.value)}))}
                                        >
                                            <option value={1}>Ativo (Cobrar Mensalmente)</option>
                                            <option value={0}>Inativo</option>
                                        </select>
                                    </div>
                                </div>

                                <div className="ln_solid"></div>
                                <div className="form-group row">
                                    <div className="col-md-9 col-sm-9 offset-md-3">
                                        <Link to="/alugueis" className="btn btn-primary mr-3">Cancelar</Link>
                                        <button type="submit" className="btn btn-success" disabled={saving}>
                                            {saving ? 'Salvando...' : 'Salvar Aluguel'}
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

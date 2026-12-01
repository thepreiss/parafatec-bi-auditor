import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { doc, updateDoc, deleteDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useExpenses } from '../hooks/useExpenses';
import { useFinancialData } from '../hooks/useFinancialData';
import { useCollections } from '../hooks/useCollections';

export const Expenses: React.FC = () => {
    const today = new Date();
    const [filterMonth, setFilterMonth] = useState(today.getMonth() + 1);
    const [filterYear, setFilterYear] = useState(today.getFullYear());
    const { expenses, loading: expensesLoading } = useExpenses(filterMonth, filterYear);
    const { 
        expensesFixas: realizedFixas, 
        expensesFixasProjected: projectedFixas,
        expensesOcasionais: realizedOcasionais,
        loading: financialLoading 
    } = useFinancialData(filterMonth, filterYear);
    const { getCollection } = useCollections();
    
    const loading = expensesLoading || financialLoading;

    const handleDelete = async (id: string) => {
        if (!confirm('Tem certeza que deseja excluir esta despesa?')) return;
        try {
            await deleteDoc(doc(db, getCollection('despesas'), id));
            alert('Despesa excluída com sucesso!');
        } catch (err) {
            console.error(err);
            alert('Erro ao excluir despesa.');
        }
    };

    const toggleStatus = async (id: string, currentStatus: number) => {
        try {
            const newStatus = currentStatus === 0 ? 1 : 0;
            await updateDoc(doc(db, getCollection('despesas'), id), { 
                status: newStatus,
                paymentDate: newStatus === 1 ? new Date().toISOString().split('T')[0] : null
            });
        } catch (err) {
            console.error(err);
            alert('Erro ao atualizar status.');
        }
    };

    const [showChoice, setShowChoice] = useState(false);

    return (
        <div className="">
            <div className="page-title" style={{ marginBottom: '20px' }}>
                <div className="title_left">
                    <h3>Gestão de Despesas</h3>
                </div>
                <div className="title_right">
                    <div className="pull-right" style={{ position: 'relative' }}>
                        <button 
                            type="button" 
                            className="btn btn-success" 
                            onClick={() => setShowChoice(!showChoice)}
                        >
                            <i className="fa fa-plus"></i> Nova Despesa <i className={`fa fa-chevron-${showChoice ? 'up' : 'down'}`} style={{ fontSize: '10px', marginLeft: '5px' }}></i>
                        </button>
                        {showChoice && (
                            <div className="dropdown-menu show" style={{ 
                                display: 'block', 
                                position: 'absolute', 
                                right: 0, 
                                top: '100%', 
                                zIndex: 1000, 
                                minWidth: '210px', 
                                padding: '15px', 
                                boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
                                border: '1px solid #ddd',
                                marginTop: '5px'
                            }}>
                                <p style={{ margin: '0 0 12px 0', fontSize: '13px', fontWeight: 'bold', color: '#73879C' }}>Qual o tipo da despesa?</p>
                                <Link 
                                    to="/financas/despesas/nova" 
                                    className="btn btn-info btn-sm btn-block" 
                                    style={{ marginBottom: '8px', textAlign: 'left' }}
                                    onClick={() => setShowChoice(false)}
                                >
                                    <i className="fa fa-shopping-cart"></i> Ocasional / Única
                                </Link>
                                <Link 
                                    to="/financas/recorrencias/nova" 
                                    className="btn btn-primary btn-sm btn-block" 
                                    style={{ textAlign: 'left' }}
                                    onClick={() => setShowChoice(false)}
                                >
                                    <i className="fa fa-refresh"></i> Recorrente / Fixa
                                </Link>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            <div className="clearfix"></div>

            <div className="row">
                <div className="col-md-12 col-sm-12">
                    <div className="x_panel">
                        <div className="x_title d-flex justify-content-between align-items-center">
                            <h2>Filtros e Resumo <small>Período de competência</small></h2>
                            <div className="d-flex gap-2 align-items-center" style={{ display: 'flex', gap: '10px' }}>
                                <select className="form-control" value={filterMonth} onChange={e => setFilterMonth(Number(e.target.value))} style={{ width: '130px' }}>
                                    {Array.from({ length: 12 }, (_, i) => (
                                        <option key={i + 1} value={i + 1}>
                                            {new Date(0, i).toLocaleString('pt-BR', { month: 'long' })}
                                        </option>
                                    ))}
                                </select>
                                <select className="form-control" value={filterYear} onChange={e => setFilterYear(Number(e.target.value))} style={{ width: '100px' }}>
                                    {[2024, 2025, 2026, 2027].map(y => (
                                        <option key={y} value={y}>{y}</option>
                                    ))}
                                </select>
                            </div>
                        </div>
                        <div className="x_content">
                            <div className="row" style={{ marginBottom: '20px' }}>
                                <div className="col-md-4">
                                    <div className="tile-stats" style={{ padding: '15px', border: '1px solid #ddd', borderRadius: '4px' }}>
                                        <div className="icon"><i className="fa fa-clock-o text-info"></i></div>
                                        <div className="count" style={{ fontSize: (realizedFixas || 0) > 9999 ? '24px' : '30px' }}>R$ {(realizedFixas || 0).toFixed(2)}</div>
                                        <h3 style={{ fontSize: '14px', margin: '5px 0' }}>Fixas / Recorrentes (Real)</h3>
                                        <p style={{ margin: '0', fontSize: '11px', color: '#73879C' }}>
                                            Previsto: <strong>R$ {(projectedFixas || 0).toFixed(2)}</strong>
                                        </p>
                                    </div>
                                </div>
                                <div className="col-md-4">
                                    <div className="tile-stats" style={{ padding: '15px', border: '1px solid #ddd', borderRadius: '4px' }}>
                                        <div className="icon"><i className="fa fa-shopping-cart text-warning"></i></div>
                                        <div className="count" style={{ fontSize: (realizedOcasionais || 0) > 9999 ? '24px' : '30px' }}>R$ {(realizedOcasionais || 0).toFixed(2)}</div>
                                        <h3 style={{ fontSize: '14px', margin: '5px 0' }}>Despesas Ocasionais</h3>
                                        <p style={{ margin: '0', fontSize: '11px', color: '#73879C' }}>Lançadas manualmente</p>
                                    </div>
                                </div>
                                <div className="col-md-4">
                                    <div className="tile-stats" style={{ padding: '15px', border: '1px solid #ddd', borderRadius: '4px', backgroundColor: '#f9f9f9' }}>
                                        <div className="icon"><i className="fa fa-calculator text-dark"></i></div>
                                        <div className="count" style={{ fontSize: ((realizedFixas || 0) + (realizedOcasionais || 0)) > 9999 ? '24px' : '30px' }}>R$ {((realizedFixas || 0) + (realizedOcasionais || 0)).toFixed(2)}</div>
                                        <h3 style={{ fontSize: '14px', margin: '5px 0' }}>Custo Total (Real)</h3>
                                        <p style={{ margin: '0', fontSize: '11px', color: '#73879C' }}>
                                            Total Previsto: <strong>R$ {((projectedFixas || 0) + (realizedOcasionais || 0)).toFixed(2)}</strong>
                                        </p>
                                    </div>
                                </div>
                            </div>

                            <div className="table-responsive">
                                <table className="table table-striped jambo_table">
                                    <thead>
                                        <tr className="headings">
                                            <th>Descrição</th>
                                            <th>Categoria</th>
                                            <th>Tipo</th>
                                            <th>Valor</th>
                                            <th>Vencimento</th>
                                            <th>Status</th>
                                            <th className="last">Ações</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {loading ? (
                                            <tr><td colSpan={7} className="text-center">Carregando...</td></tr>
                                        ) : expenses.length === 0 ? (
                                            <tr><td colSpan={7} className="text-center">Nenhuma despesa para este período.</td></tr>
                                        ) : expenses.map(e => (
                                            <tr key={e.id} className="pointer">
                                                <td>{e.description}</td>
                                                <td>{e.category || 'N/A'}</td>
                                                <td>{e.type === 1 ? <span className="label label-info">Fixa</span> : <span className="label label-warning">Ocasional</span>}</td>
                                                <td><strong>R$ {(e.value || 0).toFixed(2)}</strong></td>
                                                <td>{e.dueDate ? e.dueDate.split('-').reverse().join('/') : 'N/A'}</td>
                                                <td>
                                                    <button 
                                                        className={`btn btn-xs ${e.status === 1 ? 'btn-success' : 'btn-danger'}`}
                                                        onClick={() => toggleStatus(e.id, e.status)}
                                                    >
                                                        {e.status === 1 ? 'PAGO' : 'PENDENTE'}
                                                    </button>
                                                </td>
                                                <td className="last">
                                                    <div className="btn-group">
                                                        <Link to={`/financas/despesas/editar/${e.id}`} className="btn btn-xs btn-info"><i className="fa fa-edit"></i></Link>
                                                        <button onClick={() => handleDelete(e.id)} className="btn btn-xs btn-danger"><i className="fa fa-trash"></i></button>
                                                    </div>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

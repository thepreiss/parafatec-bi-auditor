import React from 'react';
import { Link } from 'react-router-dom';
import { doc, deleteDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useRecurrences } from '../hooks/useRecurrences';
import { useCollections } from '../hooks/useCollections';

export const Recurrences: React.FC = () => {
    const { recurrences, loading } = useRecurrences();
    const { getCollection } = useCollections();

    const handleDelete = async (id: string) => {
        if (!confirm('Tem certeza que deseja excluir este modelo de recorrência? Isso não excluirá os lançamentos já realizados, apenas parará as futuras projeções.')) return;
        try {
            await deleteDoc(doc(db, getCollection('recorrencias'), id));
            alert('Modelo de recorrência excluído!');
        } catch (err) {
            console.error(err);
            alert('Erro ao excluir modelo.');
        }
    };

    const getFrequencyLabel = (f: number) => {
        switch (f) {
            case 1: return <span className="label label-info">Diário</span>;
            case 2: return <span className="label label-primary">Semanal</span>;
            case 3: return <span className="label label-success">Mensal</span>;
            case 4: return <span className="label label-warning">Anual</span>;
            default: return 'Desconhecida';
        }
    };

    const getDayLabel = (r: any) => {
        if (r.frequency === 2) { // Semanal
            const days = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
            return days[r.targetDay] || '-';
        }
        if (r.frequency === 3) return `Todo dia ${r.targetDay || '-'}`;
        if (r.frequency === 4) return `Todo dia ${(r.targetDay || '-')}/${(r.targetMonth || '-')}`;
        return '-';
    };

    return (
        <div className="">
            <div className="page-title">
                <div className="title_left">
                    <h3>Despesas Recorrentes</h3>
                </div>
                <div className="title_right">
                    <div className="pull-right">
                        <Link to="/financas/recorrencias/nova" className="btn btn-success">
                            <i className="fa fa-plus"></i> Novo Modelo de Recorrência
                        </Link>
                    </div>
                </div>
            </div>

            <div className="clearfix"></div>

            <div className="row">
                <div className="col-md-12 col-sm-12">
                    <div className="x_panel">
                        <div className="x_title">
                            <h2>Templates de Custo Operacional <small>Geração automática de projeção</small></h2>
                            <div className="clearfix"></div>
                        </div>
                        <div className="x_content">
                            <div className="table-responsive">
                                <table className="table table-striped jambo_table">
                                    <thead>
                                        <tr className="headings">
                                            <th>Descrição</th>
                                            <th>Cadência</th>
                                            <th>Dia Ref.</th>
                                            <th>Valor</th>
                                            <th>Início</th>
                                            <th>Término</th>
                                            <th className="last">Ações</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {loading ? (
                                            <tr><td colSpan={7} className="text-center">Carregando...</td></tr>
                                        ) : recurrences.length === 0 ? (
                                            <tr><td colSpan={7} className="text-center">Nenhum modelo de recorrência cadastrado.</td></tr>
                                        ) : recurrences.map(r => (
                                            <tr key={r.id} className="pointer">
                                                <td>{r.description}</td>
                                                <td>{getFrequencyLabel(r.frequency)}</td>
                                                <td>{getDayLabel(r)}</td>
                                                <td><strong>R$ {(r.value || 0).toFixed(2)}</strong></td>
                                                <td>{r.startDate ? r.startDate.split('-').reverse().join('/') : 'N/A'}</td>
                                                <td>{r.endDate ? r.endDate.split('-').reverse().join('/') : <span className="text-success">Para sempre</span>}</td>
                                                <td className="last">
                                                    <div className="btn-group">
                                                        <Link to={`/financas/recorrencias/editar/${r.id}`} className="btn btn-xs btn-info"><i className="fa fa-edit"></i></Link>
                                                        <button onClick={() => handleDelete(r.id)} className="btn btn-xs btn-danger"><i className="fa fa-trash"></i></button>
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

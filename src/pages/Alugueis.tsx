import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { deleteDoc, doc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAlugueis } from '../hooks/useAlugueis';
import { useCollections } from '../hooks/useCollections';
import { useAudit } from '../hooks/useAudit';


export const Alugueis: React.FC = () => {
    const navigate = useNavigate();
    const { getCollection } = useCollections();
    const { alugueis, loading } = useAlugueis();
    const { logAction } = useAudit();
    const [searchTerm, setSearchTerm] = useState('');

    const filteredAlugueis = alugueis.filter(a => {
        const search = searchTerm.toLowerCase();
        return (a.contratante?.toLowerCase() || '').includes(search) ||
               (a.espaco?.toLowerCase() || '').includes(search);
    });

    const getStatusInfo = (a: any) => {
        if (a.status === 0) return { label: 'Inativo', color: 'bg-dark text-light' };
        switch(a.statusPagamento) {
            case 0: return { label: 'Em Dia', color: 'bg-success' };
            case 1: return { label: 'Em Atraso', color: 'bg-warning' };
            case 2: return { label: 'Não Pago', color: 'bg-danger' };
            default: return { label: 'Desconhecido', color: 'bg-secondary' };
        }
    };

    const handleDelete = async (id: string, name: string) => {
        if (window.confirm(`Tem certeza que deseja excluir o aluguel de ${name}? Todos os pagamentos também serão removidos.`)) {
            try {
                const collName = getCollection('alugueis');
                await deleteDoc(doc(db, collName, id));
                await logAction(
                    'DELETE',
                    'aluguel',
                    id,
                    `Aluguel excluído: ${name}`
                );
            } catch (err) {
                console.error("Error deleting:", err);
                alert("Erro ao excluir aluguel.");
            }
        }
    };

    return (
        <div className="">
            <div className="page-title">
                <div className="title_left">
                    <h3>Gerenciamento de Aluguéis de Espaço</h3>
                </div>
                <div className="title_right">
                    <div className="pull-right">
                        <Link to="/alugueis/novo" className="btn btn-success"><i className="fa fa-plus"></i> Novo Aluguel</Link>
                    </div>
                </div>
            </div>

            <div className="clearfix"></div>

            <div className="row">
                <div className="col-md-12 col-sm-12">
                    <div className="x_panel">
                        <div className="x_title d-flex justify-content-between align-items-center">
                            <h2>Lista de Aluguéis <small>{alugueis.length} registros no total</small></h2>
                            <div className="col-md-4 col-sm-4 p-0">
                                <div className="input-group">
                                    <input 
                                        type="text" 
                                        className="form-control" 
                                        placeholder="Pesquisar contratante ou espaço..." 
                                        value={searchTerm}
                                        onChange={(e) => setSearchTerm(e.target.value)}
                                    />
                                    <span className="input-group-btn">
                                        <button className="btn btn-default" type="button"><i className="fa fa-search"></i></button>
                                    </span>
                                </div>
                            </div>
                            <div className="clearfix"></div>
                        </div>

                        <div className="x_content">
                            <div className="table-responsive">
                                <table className="table table-striped jambo_table bulk_action">
                                    <thead>
                                        <tr className="headings">
                                            <th className="column-title">Contratante </th>
                                            <th className="column-title">Telefone </th>
                                            <th className="column-title">Espaço </th>
                                            <th className="column-title">Vagas </th>
                                            <th className="column-title">Valor Mensal </th>
                                            <th className="column-title">Início </th>
                                            <th className="column-title">Vencimento </th>
                                            <th className="column-title">Status </th>
                                            <th className="column-title no-link last"><span className="nobr">Ação</span></th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {loading ? (
                                            <tr><td colSpan={9} className="text-center">Carregando...</td></tr>
                                        ) : filteredAlugueis.map(a => {
                                            const status = getStatusInfo(a);
                                            return (
                                                <tr key={a.id} className="even pointer">
                                                    <td style={{ fontWeight: 'bold' }}>{a.contratante}</td>
                                                    <td>{a.telefone || '-'}</td>
                                                    <td>{a.espaco}</td>
                                                    <td>{a.vagasOcupadas || 0}</td>
                                                    <td>
                                                        <strong>R$ {(a.valorMensal || 0).toFixed(2)}</strong>
                                                    </td>
                                                    <td>
                                                        {a.dataInicio ? new Date(a.dataInicio + 'T12:00:00Z').toLocaleDateString('pt-BR') : '-'}
                                                    </td>
                                                    <td>
                                                        {a.proximoVencimento || '-'}
                                                    </td>
                                                    <td>
                                                        <span className={`badge ${status.color}`}>
                                                            {status.label.toUpperCase()}
                                                        </span>
                                                    </td>
                                                    <td className="last">
                                                        <div className="btn-group">
                                                            <button title="Editar" onClick={() => navigate(`/alugueis/editar/${a.id}`)} className="btn btn-xs btn-info"><i className="fa fa-edit"></i></button>
                                                            <button title="Registrar Pagamento" onClick={() => navigate(`/alugueis/pagamento/${a.id}`)} className="btn btn-xs btn-success"><i className="fa fa-dollar"></i></button>
                                                            <button title="Excluir" onClick={() => handleDelete(a.id, a.contratante)} className="btn btn-xs btn-danger"><i className="fa fa-trash"></i></button>
                                                        </div>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                        {filteredAlugueis.length === 0 && !loading && (
                                            <tr>
                                                <td colSpan={9} className="text-center text-muted">Nenhum aluguel encontrado.</td>
                                            </tr>
                                        )}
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

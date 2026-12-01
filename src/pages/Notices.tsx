import React, { useState } from 'react';
import { collection, addDoc, updateDoc, deleteDoc, doc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useNotices } from '../hooks/useNotices';
import { useCollections } from '../hooks/useCollections';
import { useAudit } from '../hooks/useAudit';
import type { Notice } from '../types';

export const Notices: React.FC = () => {
    const { notices } = useNotices();
    const { getCollection } = useCollections();
    const { logAction } = useAudit();
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [currentNotice, setCurrentNotice] = useState<Partial<Notice> | null>(null);

    const handleOpenModal = (notice?: Notice) => {
        if (notice) {
            setCurrentNotice(notice);
        } else {
            setCurrentNotice({
                titulo: '',
                mensagem: '',
                data: new Date().toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }),
                ativo: true
            });
        }
        setIsModalOpen(true);
    };

    const handleSave = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!currentNotice?.titulo || !currentNotice?.mensagem) return;

        try {
            const collName = getCollection('patio_avisos');
            const data = {
                ...currentNotice,
                timestamp: currentNotice.id ? currentNotice.timestamp : Date.now(),
            };
            delete (data as any).id;

            if (currentNotice.id) {
                await updateDoc(doc(db, collName, currentNotice.id), data);
                await logAction(
                    'UPDATE',
                    'aviso',
                    currentNotice.id,
                    `Edição de comunicado: ${data.titulo}`
                );
            } else {
                const newDocRef = await addDoc(collection(db, collName), data);
                await logAction(
                    'CREATE',
                    'aviso',
                    newDocRef.id,
                    `Criação de comunicado: ${data.titulo}`
                );
            }
            setIsModalOpen(false);
            setCurrentNotice(null);
        } catch (err) {
            console.error("Error saving notice:", err);
            alert("Erro ao salvar comunicado.");
        }
    };

    const handleDelete = async (id: string) => {
        if (!confirm("Deseja realmente excluir este comunicado?")) return;
        try {
            const collName = getCollection('patio_avisos');
            await deleteDoc(doc(db, collName, id));
            await logAction(
                'DELETE',
                'aviso',
                id,
                'Exclusão de comunicado'
            );
        } catch (err) {
            console.error("Error deleting notice:", err);
            alert("Erro ao excluir comunicado.");
        }
    };

    const toggleStatus = async (notice: Notice) => {
        try {
            const collName = getCollection('patio_avisos');
            await updateDoc(doc(db, collName, notice.id), {
                ativo: !notice.ativo
            });
            await logAction(
                'UPDATE',
                'aviso',
                notice.id,
                `${!notice.ativo ? 'Ativou' : 'Desativou'} comunicado: ${notice.titulo}`
            );
        } catch (err) {
            console.error("Error toggling status:", err);
        }
    };

    return (
        <div className="">
            <div className="page-title">
                <div className="title_left">
                    <h3>Comunicados (Notice Feed)</h3>
                </div>
                <div className="title_right">
                    <div className="pull-right">
                        <button className="btn btn-success" onClick={() => handleOpenModal()}>
                            <i className="fa fa-plus"></i> Novo Comunicado
                        </button>
                    </div>
                </div>
            </div>
            <div className="clearfix"></div>

            <div className="row">
                <div className="col-md-12">
                    <div className="x_panel">
                        <div className="x_title">
                            <h2>Lista de Avisos <small>Exibidos no ParaFatec Client</small></h2>
                            <div className="clearfix"></div>
                        </div>
                        <div className="x_content">
                            <div className="table-responsive">
                                <table className="table table-striped jambo_table">
                                    <thead>
                                        <tr className="headings">
                                            <th>Título</th>
                                            <th>Mensagem</th>
                                            <th>Data Exibição</th>
                                            <th>Status</th>
                                            <th className="last">Ações</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {notices.length === 0 ? (
                                            <tr><td colSpan={5} className="text-center">Nenhum comunicado cadastrado.</td></tr>
                                        ) : notices.map(notice => (
                                            <tr key={notice.id}>
                                                <td><strong>{notice.titulo}</strong></td>
                                                <td>{notice.mensagem}</td>
                                                <td>{notice.data}</td>
                                                <td>
                                                    <button 
                                                        className={`btn btn-xs ${notice.ativo ? 'btn-success' : 'btn-danger'}`}
                                                        onClick={() => toggleStatus(notice)}
                                                    >
                                                        {notice.ativo ? 'ATIVO' : 'INATIVO'}
                                                    </button>
                                                </td>
                                                <td className="last">
                                                    <div className="btn-group">
                                                        <button className="btn btn-xs btn-info" onClick={() => handleOpenModal(notice)}><i className="fa fa-edit"></i></button>
                                                        <button className="btn btn-xs btn-danger" onClick={() => handleDelete(notice.id)}><i className="fa fa-trash"></i></button>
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

            {/* Simple Modal Implementation */}
            {isModalOpen && currentNotice && (
                <div className="modal show" style={{ display: 'block', backgroundColor: 'rgba(0,0,0,0.5)' }}>
                    <div className="modal-dialog">
                        <div className="modal-content">
                            <form onSubmit={handleSave}>
                                <div className="modal-header" style={{ position: 'relative', padding: '20px 25px' }}>
                                    <h4 className="modal-title" style={{ fontWeight: 'bold' }}>
                                        {currentNotice.id ? 'Editar Comunicado' : 'Novo Comunicado'}
                                    </h4>
                                    <button 
                                        type="button" 
                                        className="close" 
                                        onClick={() => setIsModalOpen(false)}
                                        style={{ 
                                            position: 'absolute', 
                                            right: '15px', 
                                            top: '15px', 
                                            fontSize: '28px', 
                                            opacity: '0.5',
                                            border: 'none',
                                            background: 'none'
                                        }}
                                    >
                                        &times;
                                    </button>
                                </div>
                                <div className="modal-body" style={{ padding: '20px 25px' }}>
                                    <div className="form-group">
                                        <label>Título do Aviso</label>
                                        <input 
                                            type="text" 
                                            className="form-control" 
                                            required 
                                            value={currentNotice.titulo}
                                            onChange={e => setCurrentNotice({...currentNotice, titulo: e.target.value})}
                                            placeholder="Ex: Horário de Feriado"
                                        />
                                    </div>
                                    <div className="form-group">
                                        <label>Mensagem</label>
                                        <textarea 
                                            className="form-control" 
                                            rows={3} 
                                            required 
                                            value={currentNotice.mensagem}
                                            onChange={e => setCurrentNotice({...currentNotice, mensagem: e.target.value})}
                                            placeholder="Descreva o comunicado brevemente..."
                                        />
                                    </div>
                                    <div className="form-group">
                                        <label>Data para Exibição (dd/MM)</label>
                                        <input 
                                            type="text" 
                                            className="form-control" 
                                            required 
                                            value={currentNotice.data}
                                            onChange={e => setCurrentNotice({...currentNotice, data: e.target.value})}
                                            placeholder="Ex: 24/03"
                                        />
                                    </div>
                                </div>
                                <div className="modal-footer" style={{ padding: '15px 25px', display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
                                    <button type="button" className="btn btn-default" onClick={() => setIsModalOpen(false)} style={{ margin: 0 }}>
                                        Cancelar
                                    </button>
                                    <button 
                                        type="submit" 
                                        className="btn btn-primary" 
                                        style={{ 
                                            margin: 0, 
                                            minWidth: '160px', 
                                            whiteSpace: 'nowrap',
                                            fontWeight: 'bold'
                                        }}
                                    >
                                        Salvar Comunicado
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

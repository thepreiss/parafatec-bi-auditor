import React, { useEffect, useState } from 'react';
import { ContractService, type Contrato } from '../services/ContractService';
import { useCollections } from '../hooks/useCollections';

export const Contratos: React.FC = () => {
    const { isDemo } = useCollections();
    const [contratos, setContratos] = useState<Contrato[]>([]);
    const [loading, setLoading] = useState(true);
    const [showModal, setShowModal] = useState(false);
    const [novoTitulo, setNovoTitulo] = useState('');
    const [novoConteudo, setNovoConteudo] = useState('');
    const [saving, setSaving] = useState(false);
    const [previewContrato, setPreviewContrato] = useState<Contrato | null>(null);

    useEffect(() => {
        loadContratos();
    }, [isDemo]);

    const loadContratos = async () => {
        setLoading(true);
        try {
            const data = await ContractService.getAllContracts(isDemo);
            setContratos(data);
        } catch (error) {
            console.error("Erro ao carregar contratos:", error);
            alert("Erro ao carregar contratos. Verifique o console.");
        } finally {
            setLoading(false);
        }
    };

    const handleSave = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!novoTitulo || !novoConteudo) {
            alert("Preencha o título e o conteúdo do contrato.");
            return;
        }

        if (!window.confirm("Atenção: Ao criar uma nova versão, a anterior será inativada e TODOS os clientes precisarão aceitar a nova versão. Deseja continuar?")) {
            return;
        }

        setSaving(true);
        try {
            await ContractService.createNewContract(novoTitulo, novoConteudo, isDemo);
            setShowModal(false);
            setNovoTitulo('');
            setNovoConteudo('');
            await loadContratos();
        } catch (error) {
            console.error("Erro ao salvar contrato:", error);
            alert("Erro ao salvar contrato.");
        } finally {
            setSaving(false);
        }
    };

    return (
        <div>
            <div className="page-title">
                <div className="title_left">
                    <h3>Termos & Contratos de Adesão</h3>
                </div>
                <div className="title_right text-right">
                    <button 
                        className="btn btn-primary"
                        onClick={() => setShowModal(true)}
                    >
                        <i className="fa fa-plus"></i> Novo Termo (Nova Versão)
                    </button>
                </div>
            </div>

            <div className="clearfix"></div>

            <div className="row">
                <div className="col-md-12 col-sm-12">
                    <div className="x_panel">
                        <div className="x_title">
                            <h2>Histórico de Versões</h2>
                            <div className="clearfix"></div>
                        </div>
                        <div className="x_content">
                            {loading ? (
                                <p>Carregando...</p>
                            ) : contratos.length === 0 ? (
                                <p>Nenhum contrato cadastrado.</p>
                            ) : (
                                <table className="table table-striped">
                                    <thead>
                                        <tr>
                                            <th>Versão</th>
                                            <th>Título</th>
                                            <th>Data de Criação</th>
                                            <th>Status</th>
                                            <th>Ações</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {contratos.map(c => (
                                            <tr key={c.id}>
                                                <td>v{c.versao}</td>
                                                <td>{c.titulo}</td>
                                                <td>{new Date(c.createdAt).toLocaleString()}</td>
                                                <td>
                                                    {c.ativo ? (
                                                        <span className="badge badge-success" style={{ backgroundColor: '#1ABB9C' }}>Ativo (Vigente)</span>
                                                    ) : (
                                                        <span className="badge badge-secondary" style={{ backgroundColor: '#6c757d' }}>Inativo</span>
                                                    )}
                                                </td>
                                                <td>
                                                    <button 
                                                        className="btn btn-sm btn-info"
                                                        onClick={() => setPreviewContrato(c)}
                                                        title="Visualizar como o cliente vê"
                                                    >
                                                        <i className="fa fa-eye"></i> Visualizar
                                                    </button>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            )}
                        </div>
                    </div>
                </div>
            </div>

            {/* Modal Novo Contrato */}
            {showModal && (
                <div className="modal" style={{ display: 'block', backgroundColor: 'rgba(0,0,0,0.5)', zIndex: 1050 }}>
                    <div className="modal-dialog modal-xl" style={{ maxWidth: '95vw', width: '95vw' }}>
                        <div className="modal-content">
                            <form onSubmit={handleSave}>
                                <div className="modal-header">
                                    <h5 className="modal-title">Publicar Nova Versão de Contrato</h5>
                                    <button type="button" className="close" onClick={() => setShowModal(false)}>
                                        <span>&times;</span>
                                    </button>
                                </div>
                                <div className="modal-body">
                                    <div className="row">
                                        {/* Editor Side */}
                                        <div className="col-lg-7 col-md-6">
                                            <div className="alert alert-warning">
                                                <i className="fa fa-warning"></i> Ao salvar, a versão atual será inativada. Todos os clientes no App deverão aceitar este novo texto no próximo login.
                                            </div>
                                            <div className="form-group">
                                                <label>Título / Descrição da Versão</label>
                                                <input 
                                                    type="text" 
                                                    className="form-control" 
                                                    value={novoTitulo} 
                                                    onChange={e => setNovoTitulo(e.target.value)}
                                                    placeholder="Ex: Termos de Uso e Adesão v2"
                                                    required
                                                />
                                            </div>
                                            <div className="form-group mt-3">
                                                <label>Conteúdo (Pode usar HTML ou texto corrido)</label>
                                                <textarea 
                                                    className="form-control font-monospace" 
                                                    style={{ fontFamily: 'monospace', minHeight: '500px' }}
                                                    value={novoConteudo}
                                                    onChange={e => setNovoConteudo(e.target.value)}
                                                    placeholder="Digite os termos do contrato em HTML ou texto puro aqui..."
                                                    required
                                                ></textarea>
                                            </div>
                                        </div>

                                        {/* Live Preview Side */}
                                        <div className="col-lg-5 col-md-6" style={{ borderLeft: '1px solid #ddd', backgroundColor: '#f8f9fa', paddingTop: '15px', paddingBottom: '15px' }}>
                                            <div className="d-flex justify-content-between align-items-center mb-3 px-3">
                                                <label className="m-0">Preview Visual em Tempo Real</label>
                                                <small className="text-muted">Simulação de Smartphone</small>
                                            </div>
                                            <div className="d-flex justify-content-center">
                                                <div style={{ 
                                                    width: '375px', 
                                                    height: '667px', 
                                                    border: '14px solid #222', 
                                                    borderRadius: '36px',
                                                    overflow: 'hidden',
                                                    backgroundColor: '#fff',
                                                    boxShadow: '0 8px 24px rgba(0,0,0,0.15)'
                                                }}>
                                                    <iframe 
                                                        srcDoc={novoConteudo || '<div style="color:#999; text-align:center; margin-top:40px; font-family:sans-serif;">O preview do contrato aparecerá aqui...</div>'} 
                                                        style={{ width: '100%', height: '100%', border: 'none', backgroundColor: '#fff' }} 
                                                        title="Live Preview"
                                                    />
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                                <div className="modal-footer">
                                    <button type="button" className="btn btn-secondary" onClick={() => setShowModal(false)}>Cancelar</button>
                                    <button type="submit" className="btn btn-primary" disabled={saving}>
                                        {saving ? 'Salvando...' : 'Publicar Versão'}
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>
                </div>
            )}

            {/* Modal Preview Contrato */}
            {previewContrato && (
                <div className="modal" style={{ display: 'block', backgroundColor: 'rgba(0,0,0,0.5)', zIndex: 1050 }}>
                    <div className="modal-dialog modal-lg">
                        <div className="modal-content">
                            <div className="modal-header">
                                <h5 className="modal-title">
                                    Visualização do Contrato: {previewContrato.titulo} (v{previewContrato.versao})
                                </h5>
                                <button type="button" className="close" onClick={() => setPreviewContrato(null)}>
                                    <span>&times;</span>
                                </button>
                            </div>
                            <div className="modal-body bg-light">
                                <div className="card shadow-sm border-0">
                                    <div className="card-body" style={{ height: '60vh', padding: 0, overflow: 'hidden' }}>
                                        {/* Usando iframe para isolar o CSS do contrato e não quebrar o layout da página */}
                                        <iframe 
                                            srcDoc={previewContrato.conteudo} 
                                            style={{ width: '100%', height: '100%', border: 'none' }} 
                                            title="Preview Contrato"
                                        />
                                    </div>
                                </div>
                            </div>
                            <div className="modal-footer">
                                <button type="button" className="btn btn-secondary" onClick={() => setPreviewContrato(null)}>Fechar</button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

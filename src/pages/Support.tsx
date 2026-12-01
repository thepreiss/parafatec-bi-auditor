import React, { useState, useEffect } from "react";
import { FeedbackService } from "../services/FeedbackService";
import type { Feedback, FeedbackStatus, FeedbackType } from "../services/FeedbackService";
import { auth } from "../lib/firebase";
import { FeedbackModal } from "../components/FeedbackModal";

export const Support: React.FC = () => {
    const [feedbacks, setFeedbacks] = useState<Feedback[]>([]);
    const [clientFeedbacks, setClientFeedbacks] = useState<Feedback[]>([]);
    const [loading, setLoading] = useState(true);
    const [loadingClient, setLoadingClient] = useState(true);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [filterType, setFilterType] = useState<string>("");
    const [filterClientType, setFilterClientType] = useState<string>("");
    const [expandedId, setExpandedId] = useState<string | null>(null);

    const fetchFeedbacks = async () => {
        const user = auth.currentUser;
        if (!user) return;
        setLoading(true);
        try {
            const data = await FeedbackService.getUserFeedbacks(user.email || user.uid);
            setFeedbacks(data);
        } catch (error) {
            console.error("Erro ao buscar feedbacks:", error);
        } finally {
            setLoading(false);
        }
    };

    const fetchClientFeedbacks = async () => {
        setLoadingClient(true);
        try {
            const data = await FeedbackService.getAllClientFeedbacks();
            setClientFeedbacks(data);
        } catch (error) {
            console.error("Erro ao buscar feedbacks dos clientes:", error);
        } finally {
            setLoadingClient(false);
        }
    };

    useEffect(() => {
        fetchFeedbacks();
        fetchClientFeedbacks();
    }, []);

    const getStatusBadge = (status: FeedbackStatus) => {
        switch (status) {
            case 0: return <span className="badge bg-warning text-dark">ABERTO</span>;
            case 1: return <span className="badge bg-info text-dark">EM ANÁLISE</span>;
            case 2: return <span className="badge bg-success">RESOLVIDO</span>;
            default: return <span className="badge bg-secondary">DESCONHECIDO</span>;
        }
    };

    const getTypeBadge = (type: FeedbackType) => {
        switch (type) {
            case "problema": return <span className="text-danger font-bold"><i className="fa fa-bug"></i> Problema</span>;
            case "melhoria": return <span className="text-primary font-bold"><i className="fa fa-line-chart"></i> Melhoria</span>;
            case "novo_recurso": return <span className="text-success font-bold"><i className="fa fa-plus-square"></i> Novo Recurso</span>;
            default: return <span>{type}</span>;
        }
    };

    const formatDate = (ts: number) =>
        new Date(ts).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });

    const filteredFeedbacks = filterType ? feedbacks.filter(f => f.tipo === filterType) : feedbacks;
    const filteredClientFeedbacks = filterClientType ? clientFeedbacks.filter(f => f.tipo === filterClientType) : clientFeedbacks;

    return (
        <div>
            <div className="page-title">
                <div className="title_left">
                    <h3>Suporte &amp; Feedback <small>Chamados, Sugestões e Feedbacks dos Clientes</small></h3>
                </div>
                <div className="title_right">
                    <div className="pull-right">
                        <button className="btn btn-primary" onClick={() => setIsModalOpen(true)}>
                            <i className="fa fa-plus-circle mr-1"></i> NOVO CHAMADO
                        </button>
                    </div>
                </div>
            </div>

            <div className="clearfix"></div>

            {/* Secao 1: Feedbacks do Gestor */}
            <div className="row">
                <div className="col-md-12 col-sm-12">
                    <div className="x_panel">
                        <div className="x_title">
                            <h2><i className="fa fa-comments text-primary mr-1"></i> Meus Chamados <small>Feedbacks enviados por você</small></h2>
                            <div className="clearfix"></div>
                        </div>
                        <div className="x_content">
                            <div className="row mb-3">
                                <div className="col-md-3">
                                    <label className="small font-bold">Filtrar por Tipo</label>
                                    <select className="form-control" value={filterType} onChange={e => setFilterType(e.target.value)}>
                                        <option value="">Todos os Tipos</option>
                                        <option value="problema">Problemas</option>
                                        <option value="melhoria">Melhorias</option>
                                        <option value="novo_recurso">Novos Recursos</option>
                                    </select>
                                </div>
                            </div>
                            <div className="table-responsive">
                                <table className="table table-striped jambo_table">
                                    <thead>
                                        <tr className="headings">
                                            <th>Data/Hora</th>
                                            <th>Tipo</th>
                                            <th>Título</th>
                                            <th>Status</th>
                                            <th>Resposta Administrativa</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {loading ? (
                                            <tr><td colSpan={5} className="text-center">Carregando chamados...</td></tr>
                                        ) : filteredFeedbacks.length === 0 ? (
                                            <tr>
                                                <td colSpan={5} className="text-center p-5">
                                                    <div className="opacity-50">
                                                        <i className="fa fa-comments-o fa-3x mb-3"></i>
                                                        <p>Você ainda não abriu nenhum chamado ou enviou feedback.</p>
                                                        <button className="btn btn-sm btn-outline-primary" onClick={() => setIsModalOpen(true)}>Abrir primeiro chamado</button>
                                                    </div>
                                                </td>
                                            </tr>
                                        ) : filteredFeedbacks.map(f => (
                                            <tr key={f.id}>
                                                <td style={{ whiteSpace: "nowrap" }}>{formatDate(f.timestamp)}</td>
                                                <td>{getTypeBadge(f.tipo)}</td>
                                                <td>
                                                    <div className="font-bold">{f.titulo}</div>
                                                    <div className="small text-muted text-truncate" style={{ maxWidth: "300px" }}>{f.descricao}</div>
                                                </td>
                                                <td>{getStatusBadge(f.status)}</td>
                                                <td>
                                                    {f.adminFeedback ? (
                                                        <div className="p-2 bg-light border-left border-primary rounded small">
                                                            <i className="fa fa-reply mr-1"></i> {f.adminFeedback}
                                                        </div>
                                                    ) : (
                                                        <span className="text-muted small italic">Aguardando triagem...</span>
                                                    )}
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

            {/* Secao 2: Sugestoes dos Clientes */}
            <div className="row mt-2">
                <div className="col-md-12 col-sm-12">
                    <div className="x_panel" style={{ border: "2px solid #3498db22" }}>
                        <div className="x_title" style={{ borderBottom: "1px solid #3498db33" }}>
                            <h2>
                                <i className="fa fa-mobile text-info mr-1"></i>
                                Sugestões dos Clientes{" "}
                                <small style={{ color: "#3498db" }}>
                                    Enviadas pelo App do Cliente ({clientFeedbacks.length})
                                </small>
                            </h2>
                            <div className="pull-right">
                                <select
                                    className="form-control form-control-sm"
                                    style={{ width: "auto", display: "inline-block" }}
                                    value={filterClientType}
                                    onChange={e => setFilterClientType(e.target.value)}
                                >
                                    <option value="">Todos os Tipos</option>
                                    <option value="melhoria">Melhorias</option>
                                    <option value="novo_recurso">Novos Recursos</option>
                                    <option value="problema">Problemas</option>
                                </select>
                                <button className="btn btn-sm btn-outline-info ml-2" onClick={fetchClientFeedbacks} title="Recarregar">
                                    <i className="fa fa-refresh"></i>
                                </button>
                            </div>
                            <div className="clearfix"></div>
                        </div>
                        <div className="x_content">
                            {loadingClient ? (
                                <div className="text-center p-4 text-muted">
                                    <i className="fa fa-spinner fa-spin mr-2"></i> Carregando sugestões dos clientes...
                                </div>
                            ) : filteredClientFeedbacks.length === 0 ? (
                                <div className="text-center p-5 opacity-50">
                                    <i className="fa fa-inbox fa-3x mb-3"></i>
                                    <p>Nenhuma sugestão recebida dos clientes ainda.</p>
                                </div>
                            ) : (
                                <div className="table-responsive">
                                    <table className="table table-hover jambo_table">
                                        <thead>
                                            <tr className="headings">
                                                <th style={{ width: "140px" }}>Data/Hora</th>
                                                <th style={{ width: "130px" }}>Tipo</th>
                                                <th>Cliente</th>
                                                <th>Título / Descrição</th>
                                                <th style={{ width: "100px" }}>Status</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {filteredClientFeedbacks.map(f => (
                                                <React.Fragment key={f.id}>
                                                    <tr style={{ cursor: "pointer" }} onClick={() => setExpandedId(expandedId === f.id ? null : (f.id ?? null))}>
                                                        <td style={{ whiteSpace: "nowrap", fontSize: "12px" }}>{formatDate(f.timestamp)}</td>
                                                        <td>{getTypeBadge(f.tipo)}</td>
                                                        <td>
                                                            <span className="badge bg-secondary" style={{ fontSize: "11px" }}>
                                                                <i className="fa fa-user mr-1"></i>{f.userName || "Cliente"}
                                                            </span>
                                                        </td>
                                                        <td>
                                                            <div className="font-bold" style={{ fontSize: "13px" }}>{f.titulo}</div>
                                                            {expandedId !== f.id && (
                                                                <div className="small text-muted text-truncate" style={{ maxWidth: "350px" }}>{f.descricao}</div>
                                                            )}
                                                        </td>
                                                        <td>{getStatusBadge(f.status)}</td>
                                                    </tr>
                                                    {expandedId === f.id && (
                                                        <tr className="table-light">
                                                            <td colSpan={5} style={{ paddingLeft: "24px", borderTop: "none" }}>
                                                                <div className="p-3 bg-white border rounded small" style={{ borderLeft: "4px solid #3498db" }}>
                                                                    <strong>Descrição completa:</strong>
                                                                    <p className="mt-1 mb-0 text-muted">{f.descricao}</p>
                                                                </div>
                                                            </td>
                                                        </tr>
                                                    )}
                                                </React.Fragment>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                            <p className="text-muted small mt-2">
                                <i className="fa fa-info-circle"></i> Clique em qualquer linha para expandir a descrição completa da sugestão.
                            </p>
                        </div>
                    </div>
                </div>
            </div>

            <FeedbackModal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} onSuccess={fetchFeedbacks} />
        </div>
    );
};

import React, { useState } from 'react';
import { useAudit } from '../hooks/useAudit';
import { analisarSegurancaComIA, type SecurityAlertIA } from '../services/GeminiInsightService';

export const AuditLogs: React.FC = () => {
    const { logs, loading } = useAudit();
    const [filterApp, setFilterApp] = useState<string>('');
    const [filterAction, setFilterAction] = useState<string>('');

    // IA Security States
    const [securityAlert, setSecurityAlert] = useState<SecurityAlertIA | null>(null);
    const [analyzingSecurity, setAnalyzingSecurity] = useState(false);

    const handleAnalyzeLogs = async () => {
        if (logs.length === 0) return;
        
        setAnalyzingSecurity(true);
        setSecurityAlert(null);
        
        try {
            // Slicing to 30 logs to optimize token usage as planned
            const result = await analisarSegurancaComIA(logs.slice(0, 30));
            setSecurityAlert(result);
            if (!result.alerta) {
                alert("Análise concluída: Nenhuma anomalia crítica detectada nos logs recentes.");
            }
        } catch (error) {
            console.error("Erro na análise IA:", error);
            alert("Ocorreu um erro ao processar a análise com IA. Verifique sua conexão ou chave de API.");
        } finally {
            setAnalyzingSecurity(false);
        }
    };

    const filteredLogs = logs.filter(log => {
        if (filterApp && log.app !== filterApp) return false;
        if (filterAction && log.acao !== filterAction) return false;
        return true;
    });

    const formatDate = (ts: number) => {
        return new Date(ts).toLocaleString('pt-BR');
    };

    const getAppBadge = (app: string) => {
        switch (app) {
            case 'admin': return <span className="badge bg-primary">ADMIN</span>;
            case 'mobile': return <span className="badge bg-success">MOBILE</span>;
            case 'pos': return <span className="badge bg-info">POS</span>;
            default: return <span className="badge bg-secondary">{app.toUpperCase()}</span>;
        }
    };

    const getActionBadge = (action: string) => {
        switch (action) {
            case 'CREATE': return <span className="text-success"><i className="fa fa-plus-circle"></i> CRIAR</span>;
            case 'UPDATE': return <span className="text-info"><i className="fa fa-edit"></i> EDITAR</span>;
            case 'DELETE': return <span className="text-danger"><i className="fa fa-trash"></i> EXCLUIR</span>;
            case 'LOGIN': return <span className="text-primary"><i className="fa fa-sign-in"></i> LOGIN</span>;
            case 'LOGIN_FAIL': return <span className="text-warning"><i className="fa fa-warning"></i> FALHA LOGIN</span>;
            default: return <span>{action}</span>;
        }
    };

    return (
        <div className="">
            <div className="page-title">
                <div className="title_left">
                    <h3>Trilha de Auditoria <small>Rastreabilidade Multi-App</small></h3>
                </div>
                <div className="title_right">
                    <div className="pull-right">
                        <button 
                            className="btn btn-primary" 
                            onClick={handleAnalyzeLogs}
                            disabled={analyzingSecurity || logs.length === 0}
                        >
                            {analyzingSecurity ? (
                                <><i className="fa fa-spinner fa-spin"></i> Analisando...</>
                            ) : (
                                <><i className="fa fa-magic"></i> Auditoria Inteligente (IA)</>
                            )}
                        </button>
                    </div>
                </div>
            </div>

            <div className="clearfix"></div>

            {/* IA Security Alert Card */}
            {securityAlert && securityAlert.alerta && (
                <div className="row mb-4 animate-fade-in">
                    <div className="col-md-12">
                        <div className="x_panel" style={{ border: `2px solid ${securityAlert.nivel === 'alto' ? '#e74c3c' : '#f39c12'}`, backgroundColor: '#fff', boxShadow: '0 8px 30px rgba(0,0,0,0.12)' }}>
                            <div className="x_content" style={{ display: 'flex', alignItems: 'center', padding: '20px' }}>
                                <div style={{ 
                                    width: '60px', 
                                    height: '60px', 
                                    borderRadius: '50%', 
                                    backgroundColor: securityAlert.nivel === 'alto' ? '#fdeaea' : '#fff8e6', 
                                    display: 'flex', 
                                    alignItems: 'center', 
                                    justifyContent: 'center',
                                    marginRight: '20px',
                                    flexShrink: 0
                                }}>
                                    <i className={`fa ${securityAlert.nivel === 'alto' ? 'fa-shield' : 'fa-warning'}`} style={{ fontSize: '30px', color: securityAlert.nivel === 'alto' ? '#e74c3c' : '#f39c12' }}></i>
                                </div>
                                <div style={{ flexGrow: 1 }}>
                                    <div className="d-flex align-items-center mb-1">
                                        <span className="label" style={{ backgroundColor: securityAlert.nivel === 'alto' ? '#e74c3c' : '#f39c12', marginRight: '10px' }}>ALERTA DE SEGURANÇA IA</span>
                                        <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 'bold' }}>{securityAlert.titulo}</h3>
                                    </div>
                                    <p style={{ margin: '5px 0', fontSize: '15px' }}>{securityAlert.descricao}</p>
                                    <div style={{ padding: '8px 12px', background: '#f8f9fa', borderRadius: '6px', borderLeft: '4px solid #3498db', marginTop: '10px' }}>
                                        <i className="fa fa-lightbulb-o text-primary"></i> <strong>Recomendação:</strong> {securityAlert.recomendacao}
                                    </div>
                                </div>
                                <div className="ml-3">
                                    <button className="btn btn-sm btn-default" onClick={() => setSecurityAlert(null)}>Dispensar</button>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            <div className="clearfix"></div>

            <div className="row">
                <div className="col-md-12 col-sm-12">
                    <div className="x_panel">
                        <div className="x_title">
                            <h2>Filtros de Pesquisa</h2>
                            <div className="clearfix"></div>
                        </div>
                        <div className="x_content">
                            <div className="row mb-3">
                                <div className="col-md-3 col-sm-6">
                                    <label className="small font-bold">Origem (App)</label>
                                    <select className="form-control" value={filterApp} onChange={e => setFilterApp(e.target.value)}>
                                        <option value="">Todos os Apps</option>
                                        <option value="admin">Admin (Web)</option>
                                        <option value="mobile">Mobile (Smartphone)</option>
                                        <option value="pos">POS (Terminal)</option>
                                    </select>
                                </div>
                                <div className="col-md-3 col-sm-6">
                                    <label className="small font-bold">Tipo de Ação</label>
                                    <select className="form-control" value={filterAction} onChange={e => setFilterAction(e.target.value)}>
                                        <option value="">Todas as Ações</option>
                                        <option value="CREATE">Criação</option>
                                        <option value="UPDATE">Edição</option>
                                        <option value="DELETE">Exclusão</option>
                                        <option value="LOGIN">Logins com Sucesso</option>
                                        <option value="LOGIN_FAIL">Falhas de Login</option>
                                    </select>
                                </div>
                                <div className="col-md-2 col-sm-12 d-flex align-items-end">
                                    <button className="btn btn-default btn-block mb-0" onClick={() => { setFilterApp(''); setFilterAction(''); }}>
                                        <i className="fa fa-eraser"></i> Limpar
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="x_panel">
                        <div className="x_content">
                            <div className="table-responsive">
                                <table className="table table-striped jambo_table">
                                    <thead>
                                        <tr className="headings">
                                            <th>Data/Hora</th>
                                            <th>Origem</th>
                                            <th>Usuário</th>
                                            <th>Ação</th>
                                            <th>Descrição / Metadados</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {loading ? (
                                            <tr><td colSpan={5} className="text-center">Carregando logs...</td></tr>
                                        ) : filteredLogs.length === 0 ? (
                                            <tr><td colSpan={5} className="text-center">Nenhum registro encontrado.</td></tr>
                                        ) : filteredLogs.map(log => (
                                            <tr key={log.id}>
                                                <td style={{ whiteSpace: 'nowrap' }}>{formatDate(log.timestamp)}</td>
                                                <td>{getAppBadge(log.app)}</td>
                                                <td><small>{log.usuarioEmail}</small></td>
                                                <td className="font-bold">{getActionBadge(log.acao)}</td>
                                                <td>
                                                    <div className="font-bold">{log.resumo}</div>
                                                    <div className="mt-1" style={{ fontSize: '11px', display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                                                        {log.timezone && <span className="text-muted"><i className="fa fa-clock-o"></i> {log.timezone}</span>}
                                                        {log.userAgent && (
                                                            <span className="text-muted" title={log.userAgent}>
                                                                <i className="fa fa-desktop"></i> {log.userAgent.split(')')[0] + ')'}
                                                            </span>
                                                        )}
                                                        <span className="text-muted">ID Ref: {log.entidadeId}</span>
                                                    </div>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                            <div className="mt-3">
                                <p className="text-muted small">
                                    <i className="fa fa-info-circle"></i> Exibindo os últimos 100 registros de auditoria para garantir performance.
                                </p>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

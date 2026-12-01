import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { doc, updateDoc, deleteField } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useMensalistas } from '../hooks/useMensalistas';
import { useCollections } from '../hooks/useCollections';
import { useConfigs } from '../hooks/useConfigs';
import { usePayments } from '../hooks/usePayments';
import { useAudit } from '../hooks/useAudit';
import { useInconsistencies, type Inconsistency } from '../hooks/useInconsistencies';
import { useSharing } from '../hooks/useSharing';
import { MensalistaQR } from '../components/ThermalPrinter';

export const Mensalistas: React.FC = () => {
    const navigate = useNavigate();
    const { getCollection } = useCollections();
    const { mensalistas, loading: mLoading } = useMensalistas();
    const { payments, loading: pLoading } = usePayments();
    const { inconsistencies } = useInconsistencies();
    const { logAction } = useAudit();
    const { shareViaWhatsApp } = useSharing();
    const { globalConfig, loading: cLoading } = useConfigs();
    const [searchTerm, setSearchTerm] = useState('');
    const [printData, setPrintData] = useState<any>(null);
    
    // Filter States
    const [filterCity, setFilterCity] = useState('');
    const [filterCourse, setFilterCourse] = useState('');
    const [filterValue, setFilterValue] = useState('');
    const [filterStatus, setFilterStatus] = useState('');

    const loading = mLoading || pLoading || cLoading;

    const getCourseLabel = (m: any) => {
        return m.cursoNome || '-';
    };

    // Helper: Determine price (Prioritize last payment value)
    const getDisplayValue = (m: any) => {
        // 0. Fixed for Isento
        if (m.status === 'isento') return 0;

        // 1. Direct field (new standard with fallback)
        const v = m.ultimoValorPago !== undefined && m.ultimoValorPago !== null ? m.ultimoValorPago : m.ultimaValorPago;
        if (v !== undefined && v !== null) return v;
        
        // 2. Lookup in loaded payments history
        const mPayments = payments.filter(p => p.mensalistaId === m.id);
        if (mPayments.length > 0) {
            const latest = [...mPayments].sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0))[0];
            return latest.valorPago;
        }

        // 3. NO PAYMENTS -> Return 0 (no ghost values for unpaid students)
        return 0;
    };

    // Helper: Calculate advanced status for each mensalista
    const getStatusInfo = (m: any) => {
        if (m.status === 'removido') return { label: 'Removido', color: 'bg-secondary text-light' };
        // Use standard statusPagamento (0=Em Dia, 1=Em Atraso, 2=Não Pago)
        if (m.status === 'isento') return { label: 'Em Dia (Isento)', color: 'bg-info text-light' };
        
        // Fix: If marked as inactive but has no payments, show as 'Não Pago' (per user request)
        const mPayments = payments.filter(p => p.mensalistaId === m.id);
        if (m.status === 'inativo' && mPayments.length === 0) {
            return { label: 'Não Pago', color: 'bg-danger' };
        }

        if (m.status === 'inativo') return { label: 'Inativo', color: 'bg-dark text-light' };

        switch(m.statusPagamento) {
            case 0: return { label: 'Em Dia', color: 'bg-success' };
            case 1: return { label: 'Em Atraso', color: 'bg-warning' };
            case 2: return { label: 'Não Pago', color: 'bg-danger' };
            default: return { label: 'Desconhecido', color: 'bg-secondary' };
        }
    };

    const filteredMensalistas = mensalistas.filter(m => {
        // Hide removed clients by default, unless explicitly filtering by 'REMOVIDO'
        if (!filterStatus && m.status === 'removido') return false;

        const matchesSearch = (m.nome?.toLowerCase() || '').includes(searchTerm.toLowerCase()) ||
                             (m.placa?.toLowerCase() || '').includes(searchTerm.toLowerCase());
        
        if (!matchesSearch) return false;

        if (filterCity && (m.cidadeNome || '-') !== filterCity) return false;
        
        const course = getCourseLabel(m);
        if (filterCourse && course !== filterCourse) return false;

        const valor = getDisplayValue(m);
        if (filterValue && valor.toString() !== filterValue) return false;

        const status = getStatusInfo(m).label.toUpperCase();
        if (filterStatus && status !== filterStatus) return false;

        return true;
    });

    // Dynamic Options for Filters
    const cityOptions = Array.from(new Set(mensalistas.map(m => m.cidadeNome || '-'))).sort();
    const courseOptions = Array.from(new Set(mensalistas.map(m => getCourseLabel(m)))).sort();
    const valueOptions = Array.from(new Set(mensalistas.map(m => getDisplayValue(m)))).sort((a,b) => a-b);
    const statusOptions = Array.from(new Set(mensalistas.map(m => getStatusInfo(m).label.toUpperCase()))).sort();

    const handlePrintQR = (m: any) => {
        setPrintData(m);
        setTimeout(() => {
            const style = document.createElement('style');
            style.innerHTML = `
                @page { size: 80mm auto; margin: 0; }
                body * { visibility: hidden !important; }
                #thermal-print-area, #thermal-print-area * { visibility: visible !important; }
                #thermal-print-area { position: absolute; left: 0; top: 0; width: 80mm; }
            `;
            document.head.appendChild(style);
            window.print();
            document.head.removeChild(style);
            setPrintData(null);
        }, 100);
    };

    const handleDelete = async (id: string, name: string) => {
        if (window.confirm(`Tem certeza que deseja encerrar o contrato e remover os dados pessoais do mensalista ${name}? O histórico financeiro será mantido.`)) {
            try {
                const collName = getCollection('mensalistas');
                await updateDoc(doc(db, collName, id), {
                    status: 'removido',
                    telefone: '',
                    celular: '',
                    cpf: '',
                    dataNascimento: '',
                    endereco: '',
                    numero: '',
                    bairro: '',
                    veiculos: [],
                    placa: '',
                    modelo: '',
                    cor: '',
                    observacoes: 'Contrato encerrado. Dados pessoais anonimizados pelo gestor.'
                });
                await logAction(
                    'UPDATE',
                    'mensalista',
                    id,
                    `Mensalista removido e anonimizado (Soft Delete): ${name}`
                );
            } catch (err) {
                console.error("Error deleting (soft):", err);
                alert("Erro ao remover mensalista.");
            }
        }
    };

    const handleToggleStatus = async (m: any) => {
        const isInactive = m.status === 'inativo';
        const actionText = isInactive ? 'habilitar' : 'desabilitar temporariamente';
        const explText = isInactive ? 'voltará a aparecer nas cobranças e relatórios de atraso.' : 'ficará oculto das notificações de atraso e cobranças.';
        
        if (window.confirm(`Tem certeza que deseja ${actionText} o mensalista ${m.nome}?\n\nEle ${explText}`)) {
            try {
                const collName = getCollection('mensalistas');
                await updateDoc(doc(db, collName, m.id), {
                    status: isInactive ? deleteField() : 'inativo'
                });
                await logAction(
                    'UPDATE',
                    'mensalista',
                    m.id,
                    `Mensalista ${isInactive ? 'habilitado' : 'desabilitado'}: ${m.nome}`
                );
            } catch (err) {
                console.error("Error updating status:", err);
                alert("Erro ao alterar o status do mensalista.");
            }
        }
    };


    return (
        <div className="">
            <div className="page-title">
                <div className="title_left">
                    <h3>Gerenciamento de Mensalistas</h3>
                </div>
                <div className="title_right">
                    <div className="pull-right">
                        <Link to="/mensalistas/novo" className="btn btn-success"><i className="fa fa-plus"></i> Novo Mensalista</Link>
                        <Link to="/pagamentos/novo" className="btn btn-info"><i className="fa fa-credit-card"></i> Novo Pagamento</Link>
                    </div>
                </div>
            </div>

            <div className="clearfix"></div>

            <div className="row">
                <div className="col-md-12 col-sm-12">
                    <div className="x_panel">
                        <div className="x_title d-flex justify-content-between align-items-center">
                            <h2>Lista de Mensalistas <small>{mensalistas.length} registros no total</small></h2>
                            <div className="col-md-4 col-sm-4 p-0">
                                <div className="input-group">
                                    <input 
                                        type="text" 
                                        className="form-control" 
                                        placeholder="Pesquisar por nome ou placa..." 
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
                        
                        {/* Filters Toolbar */}
                        <div className="x_content pb-0">
                            <div className="row mb-3">
                                <div className="col-md-3 col-sm-6 mb-2">
                                    <label className="small font-bold">Filtrar por Cidade</label>
                                    <select className="form-control" value={filterCity} onChange={e => setFilterCity(e.target.value)}>
                                        <option value="">Todas as Cidades</option>
                                        {cityOptions.map(opt => <option key={opt} value={opt}>{opt}</option>)}
                                    </select>
                                </div>
                                <div className="col-md-3 col-sm-6 mb-2">
                                    <label className="small font-bold">Filtrar por Curso</label>
                                    <select className="form-control" value={filterCourse} onChange={e => setFilterCourse(e.target.value)}>
                                        <option value="">Todos os Cursos</option>
                                        {courseOptions.map(opt => <option key={opt} value={opt}>{opt}</option>)}
                                    </select>
                                </div>
                                <div className="col-md-2 col-sm-6 mb-2">
                                    <label className="small font-bold">Filtrar por Valor</label>
                                    <select className="form-control" value={filterValue} onChange={e => setFilterValue(e.target.value)}>
                                        <option value="">Todos os Valores</option>
                                        {valueOptions.map(opt => <option key={opt} value={opt.toString()}>R$ {opt.toFixed(2)}</option>)}
                                    </select>
                                </div>
                                <div className="col-md-2 col-sm-6 mb-2">
                                    <label className="small font-bold">Filtrar por Status</label>
                                    <select className="form-control" value={filterStatus} onChange={e => setFilterStatus(e.target.value)}>
                                        <option value="">Todos os Status</option>
                                        {statusOptions.map(opt => <option key={opt} value={opt}>{opt}</option>)}
                                    </select>
                                </div>
                                <div className="col-md-2 col-sm-12 mb-2 d-flex align-items-end">
                                    <button 
                                        className="btn btn-default btn-block mb-0" 
                                        onClick={() => { setFilterCity(''); setFilterCourse(''); setFilterValue(''); setFilterStatus(''); setSearchTerm(''); }}
                                        title="Limpar Filtros"
                                    >
                                        <i className="fa fa-eraser"></i> Limpar
                                    </button>
                                </div>
                            </div>
                        </div>

                        <div className="x_content">
                            <div className="table-responsive">
                                <table className="table table-striped jambo_table bulk_action">
                                    <thead>
                                        <tr className="headings">
                                            <th className="column-title">Nome </th>
                                            <th className="column-title">Telefone </th>
                                            <th className="column-title">Cidade </th>
                                            <th className="column-title">Curso </th>
                                            <th className="column-title">Valor </th>
                                            <th className="column-title">Status </th>
                                            <th className="column-title no-link last"><span className="nobr">Ação</span></th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {loading ? (
                                            <tr><td colSpan={8} className="text-center">Sincronizando dados...</td></tr>
                                        ) : filteredMensalistas.map(m => {
                                            const status = getStatusInfo(m);
                                            const valor = getDisplayValue(m);
                                            const mInconsistencies = inconsistencies.filter(inc => inc.mensalistaId === m.id);
                                            const hasError = mInconsistencies.some((i: Inconsistency) => i.severity === 'error');

                                            return (
                                                <tr key={m.id} className="even pointer">
                                                    <td>{m.nome || 'N/A'}</td>
                                                    <td>{m.telefone || 'N/A'}</td>
                                                    <td>{m.cidadeNome || '-'}</td>
                                                    <td>{getCourseLabel(m)}</td>
                                                    <td>
                                                        <div className="d-flex align-items-center">
                                                            <strong style={{ marginRight: '8px', color: m.status === 'isento' ? '#2980b9' : 'inherit' }}>
                                                                {m.status === 'isento' ? 'ISENTO' : `R$ ${(valor || 0).toFixed(2)}`}
                                                            </strong>
                                                            {mInconsistencies.length > 0 && (
                                                                <i 
                                                                    className={`fa fa-circle ${hasError ? 'text-danger' : 'text-warning'}`} 
                                                                    style={{ fontSize: '10px', cursor: 'help' }}
                                                                    title={mInconsistencies.map((i: Inconsistency) => i.message).join('\n')}
                                                                ></i>
                                                            )}
                                                        </div>
                                                    </td>
                                                    <td>
                                                        <span className={`badge ${status.color}`}>
                                                            {status.label.toUpperCase()}
                                                        </span>
                                                    </td>
                                                    <td className="last">
                                                        <div className="btn-group">
                                                            <button title="Imprimir QR de Acesso" onClick={() => handlePrintQR(m)} className="btn btn-xs btn-default"><i className="fa fa-print"></i></button>
                                                            <button title="Compartilhar Acesso (WhatsApp)" onClick={() => shareViaWhatsApp(m)} className="btn btn-xs btn-success"><i className="fab fa-whatsapp"></i></button>
                                                            <button title="Ver Perfil" onClick={() => navigate(`/mensalistas/perfil/${m.id}`)} className="btn btn-xs btn-primary"><i className="fa fa-user"></i></button>
                                                            <button 
                                                                title={m.status === 'inativo' ? 'Habilitar Mensalista' : 'Desabilitar Temporariamente'} 
                                                                onClick={() => handleToggleStatus(m)} 
                                                                className={`btn btn-xs ${m.status === 'inativo' ? 'btn-success' : 'btn-warning'}`}
                                                            >
                                                                <i className={`fa ${m.status === 'inativo' ? 'fa-play' : 'fa-pause'}`}></i>
                                                            </button>
                                                            <button title="Editar" onClick={() => navigate(`/mensalistas/editar/${m.id}`)} className="btn btn-xs btn-info"><i className="fa fa-edit"></i></button>
                                                            <button title="Excluir" onClick={() => handleDelete(m.id, m.nome || '')} className="btn btn-xs btn-danger"><i className="fa fa-trash"></i></button>
                                                        </div>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* Hidden Thermal Area */}
            <div id="thermal-print-area" style={{ display: 'none' }}>
                {printData && (
                    <MensalistaQR 
                        nome={printData.nome}
                        token={printData.qrToken || printData.placa}
                        parkingInfo={globalConfig}
                    />
                )}
            </div>

            <style>{`
                @media print {
                    #thermal-print-area { display: block !important; }
                }
            `}</style>
        </div>
    );
};

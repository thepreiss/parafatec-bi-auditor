import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useData } from '../hooks/useData';
import { usePatio } from '../hooks/usePatio';
import { useMensalistas } from '../hooks/useMensalistas';
import { useInconsistencies, type Inconsistency } from '../hooks/useInconsistencies';
import { useAutoRegistration } from '../hooks/useAutoRegistration';
import { useConfigs } from '../hooks/useConfigs';
import { useAlugueis } from '../hooks/useAlugueis';
import { usePendentesRenovacao } from '../hooks/usePendentesRenovacao';
import { useAuth } from '../hooks/useAuth';
import { QRScannerModal } from '../components/QRScannerModal';
import { CheckInModal } from '../components/CheckInModal';
import { CheckOutModal } from '../components/CheckOutModal';
import { SwapCapaceteModal } from '../components/SwapCapaceteModal';
import { formatDuration } from '../lib/dateUtils';

// Helper component for the due tables to reduce repetition
const DueTable = ({ data, navigate, color }: { data: any[], navigate: any, color: string }) => (
    <table className="table table-hover mb-0">
        <thead>
            <tr>
                <th>Nome</th>
                <th>Vencimento</th>
                <th className="text-right">Ações</th>
            </tr>
        </thead>
        <tbody>
            {data.map((m: any) => (
                <tr key={m.id}>
                    <td style={{ fontWeight: 'bold' }}>{m.nome}</td>
                    <td>
                        <span className={`${color} font-weight-bold`}>{m.dueDate || 'N/A'}</span>
                    </td>
                    <td className="text-right">
                        <div className="btn-group">
                            <button 
                                className="btn btn-xs btn-primary" 
                                onClick={() => navigate(`/mensalistas/perfil/${m.id}`)}
                                title="Ver Perfil"
                            >
                                <i className="fa fa-search"></i>
                            </button>
                            {(m.celular || m.telefone) && (
                                <a 
                                    href={`https://web.whatsapp.com/send?phone=55${(m.celular || m.telefone || '').replace(/\D/g, '')}&text=Olá%20${encodeURIComponent(m.nome || 'Cliente')}!%20Identificamos%20que%20seu%20vencimento%20está%20próximo%20(${m.dueDate || ''}).`} 
                                    target="whatsapp_session"
                                    rel="noreferrer" 
                                    className="btn btn-xs btn-success"
                                    title="Enviar WhatsApp"
                                >
                                    <i className="fab fa-whatsapp"></i>
                                </a>
                            )}
                        </div>
                    </td>
                </tr>
            ))}
        </tbody>
    </table>
);

export const Home = () => {
    const { 
        vencidos, 
        vencendoHoje, 
        vencendo3Dias, 
        vencendo7Dias, 
        loading: loadingData 
    } = useData();
    const { presence, loading: loadingPatio } = usePatio();
    const { mensalistas } = useMensalistas();
    const { inconsistencies, loading: loadingInc } = useInconsistencies();
    const { pendingTokens, completedUnpaid, cancelToken, markAsConcludedManually, loading: loadingAuto } = useAutoRegistration();
    const { config, loading: loadingConfig } = useConfigs();
    const { activeAlugueis, loading: loadingAlugueis } = useAlugueis();
    const { pendentes, confirmarRenovacao, cancelarRenovacao, loading: loadingPendentes } = usePendentesRenovacao();
    const { user } = useAuth();
    const navigate = useNavigate();


    const [is3DaysExpanded, setIs3DaysExpanded] = useState(false);
    const [is7DaysExpanded, setIs7DaysExpanded] = useState(false);

    const [isScannerOpen, setIsScannerOpen] = useState(false);
    const [isCheckInOpen, setIsCheckInOpen] = useState(false);
    const [isCheckOutOpen, setIsCheckOutOpen] = useState(false);
    const [isSwapCapaceteOpen, setIsSwapCapaceteOpen] = useState(false);
    const [swapTarget, setSwapTarget] = useState<any>(null);
    const [selectedVehicle, setSelectedVehicle] = useState<any>(null);
    const [initialCheckInData, setInitialCheckInData] = useState<any>(null);

    const loading = loadingData || loadingPatio || loadingInc || loadingAuto || loadingConfig || loadingAlugueis || loadingPendentes;

    if (loading) {
        return (
            <div className="d-flex justify-content-center align-items-center" style={{ height: '300px' }}>
                <div className="spinner-border text-primary" role="status"></div>
            </div>
        );
    }

    const formatTime = (ts: number) => {
        if (!ts) return '--:--';
        const date = new Date(ts);
        return date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    };

    const alugueisVagasOcupadas = activeAlugueis?.reduce((acc: number, a: any) => acc + (a.vagasOcupadas || 0), 0) || 0;
    const totalCarros = presence.filter(p => p.veiculoTipo === 2).length;
    const vagasCarroDisponiveis = Math.max(0, (config?.vagasCarroDiurno || 0) - totalCarros - alugueisVagasOcupadas);

    const getDuration = (ts: number) => {
        const diff = Date.now() - ts;
        const mins = Math.floor(diff / 60000);
        return formatDuration(mins);
    };

    const getMensalistaName = (id: string) => {
        const m = mensalistas.find(m => m.id === id);
        return m ? m.nome : 'Mensalista';
    };

    const handleQRScan = (text: string) => {
        setIsScannerOpen(false);
        const originalText = text.trim();
        const plateMatch = originalText.toUpperCase();
        
        console.log("Processando QR:", originalText);

        // 1. Check if matches qrToken of a mensalista
        const mensalista = mensalistas.find(m => m.qrToken === originalText || m.id === originalText);
        if (mensalista) {
            console.log("Mensalista encontrado:", mensalista.nome);
            // Check if already in lot
            const inLot = presence.find(p => p.mensalIstaIdRef === mensalista.id);
            if (inLot) {
                setSelectedVehicle(inLot);
                setIsCheckOutOpen(true);
            } else {
                setInitialCheckInData({
                    mensalistaId: mensalista.id,
                    placa: mensalista.placa || ''
                });
                setIsCheckInOpen(true);
            }
            return;
        }

        // 2. Check if it's a known plate in the lot (Check-Out)
        const inLotByPlate = presence.find(p => p.placa.toUpperCase() === plateMatch);
        if (inLotByPlate) {
            console.log("Veículo no pátio encontrado pela placa:", plateMatch);
            setSelectedVehicle(inLotByPlate);
            setIsCheckOutOpen(true);
            return;
        }

        // 3. Fallback to Check-In if it looks like a plate
        const isPlate = /^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/.test(plateMatch);
        if (isPlate) {
            console.log("Placa válida detectada via QR, abrindo Check-In:", plateMatch);
            setInitialCheckInData({ placa: plateMatch });
            setIsCheckInOpen(true);
        } else {
            console.warn("QR Code não reconhecido:", originalText);
            alert(`QR Code não reconhecido: "${originalText}". Se for um mensalista, verifique se o QR Token está correto no cadastro.`);
        }
    };

    const copyToClipboard = (text: string) => {
        navigator.clipboard.writeText(text);
        // Simple visual feedback could be added if toast is available, but for now alerted by user
    };

    return (
        <>

            {inconsistencies.length > 0 && (
                <div className="row mb-4">
                    <div className="col-md-12">
                        <div className="x_panel" style={{ border: '2px solid #f39c12', backgroundColor: '#fcf8e3', boxShadow: '0 4px 12px rgba(243, 156, 18, 0.2)' }}>
                            <div className="x_title" style={{ padding: '10px 15px', borderBottom: '1px solid #f39c1266' }}>
                                <h2 style={{ color: '#e67e22', fontWeight: 'bold' }}>
                                   <i className="fa fa-warning"></i> Central de Alertas <small style={{ color: '#d35400' }}>{inconsistencies.length} pendência(s) de integridade</small>
                                </h2>
                                <div className="clearfix"></div>
                            </div>
                            <div className="x_content" style={{ padding: '15px' }}>
                                <div className="alert-list">
                                    {inconsistencies.slice(0, 5).map((inc: Inconsistency, idx: number) => (
                                        <div key={idx} className="d-flex align-items-center mb-3" style={{ padding: '10px', backgroundColor: '#fff', borderRadius: '8px', borderLeft: `5px solid ${inc.severity === 'error' ? '#e74c3c' : '#f1c40f'}`, boxShadow: '0 2px 4px rgba(0,0,0,0.05)' }}>
                                            <div style={{ flexGrow: 1 }}>
                                                <strong style={{ display: 'block', fontSize: '14px' }}>{inc.mensalistaNome}</strong>
                                                <span className="text-muted" style={{ fontSize: '13px' }}>{inc.message}</span>
                                            </div>
                                            <div className="text-right">
                                                <button 
                                                    className="btn btn-sm btn-warning" 
                                                    style={{ marginBottom: 0 }}
                                                    onClick={() => navigate(`/mensalistas/perfil/${inc.mensalistaId}`)}
                                                >
                                                    <i className="fa fa-pencil"></i> Corrigir
                                                </button>
                                            </div>
                                        </div>
                                    ))}
                                    {inconsistencies.length > 5 && (
                                        <p className="text-center mb-0 mt-2">
                                            <small className="text-muted">E mais {inconsistencies.length - 5} alertas... Revise a lista de mensalistas para ver todos.</small>
                                        </p>
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            )}
            <div className="row">
                {/* Vencimentos */}
                <div className="col-md-7">
                    {(vencidos.length > 0 || vencendoHoje.length > 0 || vencendo3Dias.length > 0 || vencendo7Dias.length > 0) ? (
                        <div className="x_panel" style={{ border: '2px solid #3498db', boxShadow: '0 4px 12px rgba(52, 152, 219, 0.15)' }}>
                            <div className="x_title" style={{ padding: '10px 15px', borderBottom: '1px solid #3498db66' }}>
                                <h2 style={{ color: '#2980b9', fontWeight: 'bold' }}>
                                    <i className="fa fa-calendar-check text-primary"></i> Central de Vencimentos
                                </h2>
                                <div className="clearfix"></div>
                            </div>
                            <div className="x_content" style={{ padding: '0px' }}>
                                
                                {/* 1. VENCIMENTOS PASSADOS */}
                                {vencidos.length > 0 && (
                                    <div style={{ marginBottom: '15px' }}>
                                        <div style={{ backgroundColor: '#fdf2f2', padding: '8px 15px', borderLeft: '5px solid #d9534f', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                            <h4 style={{ margin: 0, fontSize: '14px', color: '#d9534f', fontWeight: 'bold' }}>
                                                <i className="fa fa-warning"></i> VENCIMENTOS ATRASADOS
                                            </h4>
                                            <span className="badge bg-red">{vencidos.length}</span>
                                        </div>
                                        <div className="table-responsive" style={{ padding: '0 10px' }}>
                                            <DueTable data={vencidos} navigate={navigate} color="text-danger" />
                                        </div>
                                    </div>
                                )}

                                {/* 2. VENCIMENTOS HOJE */}
                                {vencendoHoje.length > 0 && (
                                    <div style={{ marginBottom: '15px' }}>
                                        <div style={{ backgroundColor: '#fff9e6', padding: '8px 15px', borderLeft: '5px solid #f0ad4e', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                            <h4 style={{ margin: 0, fontSize: '14px', color: '#8a6d3b', fontWeight: 'bold' }}>
                                                <i className="fa fa-clock"></i> VENCENDO HOJE
                                            </h4>
                                            <span className="badge bg-orange">{vencendoHoje.length}</span>
                                        </div>
                                        <div className="table-responsive" style={{ padding: '0 10px' }}>
                                            <DueTable data={vencendoHoje} navigate={navigate} color="text-warning" />
                                        </div>
                                    </div>
                                )}

                                {/* 3. PRÓXIMOS 3 DIAS */}
                                {vencendo3Dias.length > 0 && (
                                    <div style={{ borderTop: '1px solid #eee' }}>
                                        <div 
                                            onClick={() => setIs3DaysExpanded(!is3DaysExpanded)}
                                            style={{ cursor: 'pointer', padding: '12px 15px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', transition: 'background 0.2s' }}
                                            onMouseOver={(e) => e.currentTarget.style.backgroundColor = '#f8f9fa'}
                                            onMouseOut={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
                                        >
                                            <h4 style={{ margin: 0, fontSize: '14px', color: '#337ab7', fontWeight: 'normal' }}>
                                                <i className={`fa fa-chevron-${is3DaysExpanded ? 'down' : 'right'} mr-2`} style={{ fontSize: '10px', width: '15px' }}></i>
                                                Próximos 3 Dias (Até {new Date(Date.now() + 3 * 86400000).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })})
                                            </h4>
                                            <span className="badge bg-blue">{vencendo3Dias.length} mensalista(s)</span>
                                        </div>
                                        {is3DaysExpanded && (
                                            <div className="table-responsive" style={{ padding: '0 10px 15px 10px', backgroundColor: '#fafafa' }}>
                                                <DueTable data={vencendo3Dias} navigate={navigate} color="text-primary" />
                                            </div>
                                        )}
                                    </div>
                                )}

                                {/* 4. PRÓXIMOS 4-7 DIAS */}
                                {vencendo7Dias.length > 0 && (
                                    <div style={{ borderTop: '1px solid #eee' }}>
                                        <div 
                                            onClick={() => setIs7DaysExpanded(!is7DaysExpanded)}
                                            style={{ cursor: 'pointer', padding: '12px 15px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', transition: 'background 0.2s' }}
                                            onMouseOver={(e) => e.currentTarget.style.backgroundColor = '#f8f9fa'}
                                            onMouseOut={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
                                        >
                                            <h4 style={{ margin: 0, fontSize: '14px', color: '#73879C', fontWeight: 'normal' }}>
                                                <i className={`fa fa-chevron-${is7DaysExpanded ? 'down' : 'right'} mr-2`} style={{ fontSize: '10px', width: '15px' }}></i>
                                                Próximos 4 a 7 Dias
                                            </h4>
                                            <span className="badge bg-info">{vencendo7Dias.length} mensalista(s)</span>
                                        </div>
                                        {is7DaysExpanded && (
                                            <div className="table-responsive" style={{ padding: '0 10px 15px 10px', backgroundColor: '#fafafa' }}>
                                                <DueTable data={vencendo7Dias} navigate={navigate} color="text-muted" />
                                            </div>
                                        )}
                                    </div>
                                )}

                            </div>
                        </div>
                    ) : (
                        <div className="text-center py-5 x_panel">
                            <h3>Tudo em dia! ✅</h3>
                            <p>Nenhum vencimento pendente para a próxima semana.</p>
                            <Link to="/financas/dashboard" className="btn btn-primary mt-3">Ver Painel Financeiro</Link>
                        </div>
                    )}
                </div>
                {/* Pátio em Tempo Real */}
                <div className="col-md-5">
                    <div className="x_panel" style={{ border: '2px solid #1ABB9C', boxShadow: '0 4px 12px rgba(26, 187, 156, 0.1)' }}>
                        <div className="x_title" style={{ padding: '10px 15px', borderBottom: '1px solid #1abb9c66' }}>
                            <h2 style={{ color: '#16a085', fontWeight: 'bold' }}>
                                <i className="fa fa-car text-success"></i> Pátio em Tempo Real
                            </h2>
                            <div className="nav navbar-right panel_toolbox" style={{ minWidth: 'auto' }}>
                                <button 
                                    className="btn btn-sm btn-success" 
                                    style={{ borderRadius: '20px', padding: '5px 15px' }}
                                    onClick={() => {
                                        setInitialCheckInData(null);
                                        setIsCheckInOpen(true);
                                    }}
                                >
                                    <i className="fa fa-plus"></i> Entrada
                                </button>
                                <button 
                                    className="btn btn-sm btn-info" 
                                    style={{ borderRadius: '20px', padding: '5px 15px', marginLeft: '5px' }}
                                    onClick={() => setIsScannerOpen(true)}
                                >
                                    <i className="fa fa-qrcode"></i> Scan
                                </button>
                            </div>
                            <div className="clearfix"></div>
                        </div>
                        <div className="x_content" style={{ padding: '20px 15px' }}>
                            {/* Dashboard de Ocupação Rápida */}
                            <div className="row mb-3 text-center" style={{ backgroundColor: '#fcfcfc', borderRadius: '10px', padding: '10px 0', border: '1px dashed #e0e0e0', margin: '0 0 20px 0' }}>
                                <div className="col-12 mb-2 pb-2" style={{ borderBottom: '1px solid #eee' }}>
                                    <div className="d-flex justify-content-around">
                                        <div>
                                            <h4 className="mb-0 font-weight-bold" style={{ color: '#27ae60' }}>{vagasCarroDisponiveis}</h4>
                                            <small className="text-muted" style={{ fontSize: '10px', fontWeight: 'bold', textTransform: 'uppercase' }}>Vagas Livres (Carros)</small>
                                        </div>
                                        <div>
                                            <h4 className="mb-0 font-weight-bold" style={{ color: '#8e44ad' }}>{alugueisVagasOcupadas}</h4>
                                            <small className="text-muted" style={{ fontSize: '10px', fontWeight: 'bold', textTransform: 'uppercase' }}>Ocupadas por Aluguel</small>
                                        </div>
                                    </div>
                                </div>
                                <div className="col-3" style={{ borderRight: '1px solid #eee' }}>
                                    <h3 className="mb-0 font-weight-bold" style={{ color: '#16a085', fontSize: '24px' }}>{presence.length}</h3>
                                    <small className="text-muted" style={{ fontSize: '10px', fontWeight: 'bold', textTransform: 'uppercase', letterSpacing: '1px' }}>TOTAL</small>
                                </div>
                                <div className="col-3" style={{ borderRight: '1px solid #eee' }}>
                                    <h3 className="mb-0 font-weight-bold" style={{ color: '#2980b9', fontSize: '24px' }}>{presence.filter(p => p.veiculoTipo === 2).length}</h3>
                                    <small className="text-muted" style={{ fontSize: '10px', fontWeight: 'bold', textTransform: 'uppercase', letterSpacing: '1px' }}>
                                        <i className="fa fa-car mr-1"></i> Carros
                                    </small>
                                </div>
                                <div className="col-3" style={{ borderRight: '1px solid #eee' }}>
                                    <h3 className="mb-0 font-weight-bold" style={{ color: '#f39c12', fontSize: '24px' }}>{presence.filter(p => p.veiculoTipo === 1).length}</h3>
                                    <small className="text-muted" style={{ fontSize: '10px', fontWeight: 'bold', textTransform: 'uppercase', letterSpacing: '1px' }}>
                                        <i className="fa fa-motorcycle mr-1"></i> Motos
                                    </small>
                                </div>
                                <div className="col-3">
                                    <h3 className="mb-0 font-weight-bold" style={{ color: '#3498db', fontSize: '24px' }}>{presence.filter(p => p.veiculoTipo === 3).length}</h3>
                                    <small className="text-muted" style={{ fontSize: '10px', fontWeight: 'bold', textTransform: 'uppercase', letterSpacing: '1px' }}>
                                        <i className="fa fa-bicycle mr-1"></i> Bikes
                                    </small>
                                </div>
                            </div>
                            {presence.length > 0 ? (
                                <div className="row g-3">
                                    {presence.map((p: any) => (
                                        <div key={p.id} className="col-md-12">
                                            <div 
                                                className="patio-card" 
                                                onClick={() => {
                                                    setSelectedVehicle(p);
                                                    setIsCheckOutOpen(true);
                                                }}
                                                style={{ 
                                                    padding: '12px', 
                                                    backgroundColor: '#fff', 
                                                    borderRadius: '10px', 
                                                    border: '1px solid #e0e0e0',
                                                    borderLeft: `5px solid ${p.mensalIstaIdRef ? '#3498db' : '#1ABB9C'}`,
                                                    cursor: 'pointer',
                                                    transition: 'all 0.2s ease',
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    boxShadow: '0 2px 4px rgba(0,0,0,0.02)'
                                                }}
                                                onMouseOver={(e) => {
                                                    e.currentTarget.style.boxShadow = '0 4px 8px rgba(0,0,0,0.1)';
                                                    e.currentTarget.style.transform = 'translateY(-2px)';
                                                }}
                                                onMouseOut={(e) => {
                                                    e.currentTarget.style.boxShadow = '0 2px 4px rgba(0,0,0,0.02)';
                                                    e.currentTarget.style.transform = 'translateY(0)';
                                                }}
                                            >
                                                <div style={{ width: '50px', height: '50px', backgroundColor: '#f8f9fa', borderRadius: '8px', display: 'flex', alignItems: 'center', justifyContent: 'center', marginRight: '15px' }}>
                                                    <i className={`fa ${p.veiculoTipo === 1 ? 'fa-motorcycle' : (p.veiculoTipo === 3 ? 'fa-bicycle' : 'fa-car')}`} style={{ fontSize: '24px', color: p.mensalIstaIdRef ? '#3498db' : '#1ABB9C' }}></i>
                                                </div>
                                                <div style={{ flexGrow: 1 }}>
                                                    <h5 style={{ margin: '0', fontWeight: 'bold', letterSpacing: '1px' }}>{p.placa}</h5>
                                                    <div className="d-flex align-items-center">
                                                        <span style={{ fontSize: '13px', color: '#73879C', fontWeight: p.mensalIstaIdRef ? 'bold' : 'normal' }}>
                                                            {p.mensalIstaIdRef ? getMensalistaName(p.mensalIstaIdRef) : 'Diarista'}
                                                        </span>
                                                        <span className="mx-2" style={{ color: '#ccc' }}>•</span>
                                                        <small className="text-muted"><i className="fa fa-clock"></i> {formatTime(p.entradaTimestamp)}</small>
                                                        {(() => {
                                                            const caps = p.capacetes || (p.capacete ? [p.capacete] : []);
                                                            if (p.veiculoTipo !== 1) return null;
                                                            return (
                                                                <>
                                                                    {caps.length > 0 && <span className="mx-2" style={{ color: '#ccc' }}>•</span>}
                                                                    {caps.length > 0 && (
                                                                        <small 
                                                                            className="text-primary font-weight-bold"
                                                                            style={{ cursor: 'pointer', padding: '2px 6px', borderRadius: '4px', backgroundColor: 'rgba(52, 152, 219, 0.1)' }}
                                                                            title="Trocar gancho de capacete"
                                                                            onClick={(e) => {
                                                                                e.stopPropagation();
                                                                                setSwapTarget(p);
                                                                                setIsSwapCapaceteOpen(true);
                                                                            }}
                                                                            onMouseOver={(e) => e.currentTarget.style.backgroundColor = 'rgba(52, 152, 219, 0.2)'}
                                                                            onMouseOut={(e) => e.currentTarget.style.backgroundColor = 'rgba(52, 152, 219, 0.1)'}
                                                                        >
                                                                            <i className="fa fa-tag mr-1"></i> {caps.length > 1 ? 'Ganchos' : 'Gancho'} {caps.map((c: any) => c.toString().padStart(2, '0')).join(', ')}
                                                                        </small>
                                                                    )}
                                                                    <button 
                                                                        className="btn btn-sm btn-outline-primary ml-2 mb-0" 
                                                                        style={{ padding: '0px 6px', fontSize: '10px' }}
                                                                        title="Gerenciar capacetes"
                                                                        onClick={(e) => {
                                                                            e.stopPropagation();
                                                                            setSwapTarget(p);
                                                                            setIsSwapCapaceteOpen(true);
                                                                        }}
                                                                    >
                                                                        <i className="fa fa-exchange-alt"></i>
                                                                    </button>
                                                                </>
                                                            );
                                                        })()}
                                                    </div>
                                                </div>
                                                <div className="text-right">
                                                    {p.isPago && !p.mensalIstaIdRef && (
                                                        <span className="badge bg-success text-white mr-2" style={{ padding: '6px 10px' }}>
                                                            <i className="fa fa-check-circle mr-1"></i> PAGO
                                                        </span>
                                                    )}
                                                    <span className="badge" style={{ backgroundColor: p.mensalIstaIdRef ? '#ebf5ff' : '#e6fffa', color: p.mensalIstaIdRef ? '#007bff' : '#00bfa5', padding: '6px 10px' }}>
                                                        {getDuration(p.entradaTimestamp)}
                                                    </span>
                                                </div>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            ) : (
                                <div className="text-center py-5">
                                    <i className="fa fa-coffee text-muted" style={{ fontSize: '40px', marginBottom: '15px' }}></i>
                                    <p className="mb-0 text-muted" style={{ fontSize: '16px' }}>Pátio vazio no momento.</p>
                                    <small className="text-muted">Use os botões acima para registrar entradas.</small>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            </div>

            {/* Renovações PIX Pendentes */}
            {pendentes.length > 0 && (
                <div className="row mt-4">
                    <div className="col-md-12">
                        <div className="x_panel" style={{ border: '2px solid #2ecc71', boxShadow: '0 4px 12px rgba(46, 204, 113, 0.15)' }}>
                            <div className="x_title" style={{ padding: '10px 15px', borderBottom: '1px solid #2ecc7166' }}>
                                <h2 style={{ color: '#27ae60', fontWeight: 'bold' }}>
                                    <i className="fa fa-money-bill-wave text-success"></i> Renovações via PIX <small style={{ color: '#2ecc71' }}>Aguardando Conferência ({pendentes.length})</small>
                                </h2>
                                <div className="clearfix"></div>
                            </div>
                            <div className="x_content" style={{ padding: '15px' }}>
                                <div className="table-responsive">
                                    <table className="table table-hover mb-0">
                                        <thead>
                                            <tr>
                                                <th>Mensalista</th>
                                                <th>Veículo/Período</th>
                                                <th>Valor Informado</th>
                                                <th>Data do Aviso</th>
                                                <th className="text-right">Ação</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {pendentes.map(p => (
                                                <tr key={p.id}>
                                                    <td className="font-weight-bold">{p.mensalistaNome}</td>
                                                    <td>
                                                        <span className="badge bg-secondary mr-1">{p.tipoVeiculo === 1 ? 'Moto' : 'Carro'}</span>
                                                        <span className="badge bg-info">{p.mensalistaPeriodo === 1 ? 'Manhã' : p.mensalistaPeriodo === 2 ? 'Tarde' : 'Noite'}</span>
                                                    </td>
                                                    <td className="text-success font-weight-bold">R$ {p.valorEsperado.toFixed(2)}</td>
                                                    <td>{new Date(p.criadoEm).toLocaleString('pt-BR')}</td>
                                                    <td className="text-right">
                                                        <div className="btn-group">
                                                            <button 
                                                                className="btn btn-sm btn-success"
                                                                onClick={async () => {
                                                                    if(confirm(`Confirmar renovação de ${p.mensalistaNome} no valor de R$ ${p.valorEsperado.toFixed(2)}? Certifique-se de que o PIX caiu na conta.`)) {
                                                                        try {
                                                                            await confirmarRenovacao(p.id, p.mensalistaId, p.valorEsperado, user?.email || 'admin');
                                                                            alert('Renovação confirmada e validada!');
                                                                        } catch (e: any) {
                                                                            alert('Erro: ' + e.message);
                                                                        }
                                                                    }
                                                                }}
                                                            >
                                                                <i className="fa fa-check"></i> Confirmar
                                                            </button>
                                                            <button 
                                                                className="btn btn-sm btn-danger"
                                                                onClick={() => {
                                                                    if(confirm('Tem certeza que deseja cancelar/rejeitar esse aviso de pagamento?')) {
                                                                        cancelarRenovacao(p.id, user?.email || 'admin');
                                                                    }
                                                                }}
                                                            >
                                                                <i className="fa fa-times"></i> Rejeitar
                                                            </button>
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
            )}

            {/* Gestão de Auto Atendimento */}
            <div className="row mt-4">
                <div className="col-md-12">
                    <div className="x_panel" style={{ border: '2px solid #9b59b6', boxShadow: '0 4px 12px rgba(155, 89, 182, 0.15)' }}>
                        <div className="x_title" style={{ padding: '10px 15px', borderBottom: '1px solid #9b59b666' }}>
                            <h2 style={{ color: '#8e44ad', fontWeight: 'bold' }}>
                                <i className="fa fa-id-card text-purple"></i> Gestão de Auto Atendimento <small style={{ color: '#9b59b6' }}>Controle de pré-cadastros via POS/Web</small>
                            </h2>
                            <div className="clearfix"></div>
                        </div>
                        <div className="x_content" style={{ padding: '15px' }}>
                            {pendingTokens.length === 0 && completedUnpaid.length === 0 ? (
                                <div className="text-center py-4">
                                    <i className="fa fa-info-circle text-muted" style={{ fontSize: '30px', marginBottom: '10px', color: '#9b59b644' }}></i>
                                    <p className="mb-0 text-muted">Nenhum cliente no processo de Autoatendimento no momento.</p>
                                </div>
                            ) : (
                                <div className="row">
                                    {/* Tokens Gerados no POS mas não concluídos */}
                                    <div className={completedUnpaid.length > 0 ? "col-md-6" : "col-md-12"}>
                                        <h4 className="mb-3" style={{ fontSize: '15px', color: '#73879C', fontWeight: 'bold', textTransform: 'uppercase' }}>
                                            <i className="fa fa-clock"></i> Tokens Gerados (Pendentes)
                                        </h4>
                                        {pendingTokens.length > 0 ? (
                                            <div className="list-group">
                                                {pendingTokens.map(t => (
                                                    <div key={t.id} className="list-group-item d-flex justify-content-between align-items-center" style={{ borderLeft: '4px solid #f1c40f' }}>
                                                        <div>
                                                            <strong style={{ fontSize: '16px', letterSpacing: '1px', color: '#2c3e50' }}>{t.id}</strong>
                                                            <div className="text-muted" style={{ fontSize: '12px' }}>Placa de Acesso: <span className="font-weight-bold">{t.placa}</span></div>
                                                        </div>
                                                        <div className="btn-group">
                                                            <button 
                                                                className="btn btn-xs btn-default" 
                                                                title="Copiar Token e Placa"
                                                                onClick={() => {
                                                                    copyToClipboard(`Token: ${t.id} | Placa: ${t.placa}`);
                                                                    alert("Token e Placa copiados!");
                                                                }}
                                                            >
                                                                <i className="fa fa-copy"></i>
                                                            </button>
                                                            <button 
                                                                className="btn btn-xs btn-primary" 
                                                                title="Concluir Manualmente"
                                                                onClick={() => {
                                                                    if(confirm(`Deseja marcar o token ${t.id} como concluído? Isso impedirá o uso do Auto Atendimento para ele.`)) {
                                                                        markAsConcludedManually(t.id);
                                                                    }
                                                                }}
                                                            >
                                                                <i className="fa fa-check"></i> Manual
                                                            </button>
                                                            <button 
                                                                className="btn btn-xs btn-danger" 
                                                                title="Excluir Token"
                                                                onClick={() => {
                                                                    if(confirm(`Excluir token ${t.id}?`)) {
                                                                        cancelToken(t.id);
                                                                    }
                                                                }}
                                                            >
                                                                <i className="fa fa-trash"></i>
                                                            </button>
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        ) : (
                                            <p className="text-muted italic"><small>Nenhum token pendente.</small></p>
                                        )}
                                    </div>

                                    {/* Mensalistas que concluíram mas não pagaram */}
                                    {completedUnpaid.length > 0 && (
                                        <div className="col-md-6" style={{ borderLeft: '1px solid #eee' }}>
                                            <h4 className="mb-3" style={{ fontSize: '15px', color: '#73879C', fontWeight: 'bold', textTransform: 'uppercase' }}>
                                                <i className="fa fa-user-plus"></i> Novos Cadastros (Sem Pagamento)
                                            </h4>
                                            <div className="list-group">
                                                {completedUnpaid.map(m => (
                                                    <div key={m.id} className="list-group-item d-flex justify-content-between align-items-center" style={{ borderLeft: '4px solid #2ecc71' }}>
                                                        <div>
                                                            <strong style={{ display: 'block' }}>{m.nome}</strong>
                                                            <small className="text-muted">{m.veiculos?.[0]?.placa} — {m.cursoNome}</small>
                                                        </div>
                                                        <div className="btn-group">
                                                            <button 
                                                                className="btn btn-sm btn-info"
                                                                onClick={() => navigate(`/mensalistas/perfil/${m.id}`)}
                                                            >
                                                                <i className="fa fa-user"></i> Ver
                                                            </button>
                                                            <button 
                                                                className="btn btn-sm btn-success"
                                                                onClick={() => navigate(`/pagamentos/novo/${m.id}`)}
                                                            >
                                                                <i className="fa fa-dollar"></i> Receber
                                                            </button>
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            </div>

            {/* Modals */}
            <QRScannerModal 
                isOpen={isScannerOpen} 
                onClose={() => setIsScannerOpen(false)} 
                onScan={handleQRScan} 
            />
            
            <CheckInModal 
                isOpen={isCheckInOpen} 
                onClose={() => setIsCheckInOpen(false)} 
                initialData={initialCheckInData}
            />

            <CheckOutModal 
                isOpen={isCheckOutOpen} 
                onClose={() => setIsCheckOutOpen(false)} 
                vehicle={selectedVehicle}
            />

            {isSwapCapaceteOpen && swapTarget && (
                <SwapCapaceteModal
                    presencaDoc={swapTarget}
                    config={config}
                    allPresence={presence}
                    onClose={() => {
                        setIsSwapCapaceteOpen(false);
                        setSwapTarget(null);
                    }}
                    onSuccess={() => {
                        setIsSwapCapaceteOpen(false);
                        setSwapTarget(null);
                    }}
                />
            )}
        </>
    );
};

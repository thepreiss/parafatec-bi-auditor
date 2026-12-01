import React, { useState, useEffect } from 'react';
import { doc, updateDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useCollections } from '../hooks/useCollections';
import { useConfigs } from '../hooks/useConfigs';
import { useAudit } from '../hooks/useAudit';
import { ExitTicket } from './ThermalPrinter';
import { formatDuration } from '../lib/dateUtils';

interface CheckOutModalProps {
    isOpen: boolean;
    onClose: () => void;
    vehicle: any;
}

export const CheckOutModal: React.FC<CheckOutModalProps> = ({ isOpen, onClose, vehicle }) => {
    const { getCollection } = useCollections();
    const { globalConfig, config } = useConfigs();
    const { logAction } = useAudit();
    const [loading, setLoading] = useState(false);
    const [calculatedPrice, setCalculatedPrice] = useState(0);
    const [durationStr, setDurationStr] = useState('');
    const [formaPagamento, setFormaPagamento] = useState(1); // 1: Dinheiro
    const [successData, setSuccessData] = useState<any>(null);

    useEffect(() => {
        if (isOpen && vehicle && config) {
            calculateStay();
            setSuccessData(null);
        }
    }, [isOpen, vehicle, config]);

    const calculateStay = () => {
        const now = Date.now();
        const diffMs = now - vehicle.entradaTimestamp;
        const diffHrs = Math.ceil(diffMs / (1000 * 60 * 60));
        
        const totalMinutes = Math.floor(diffMs / (1000 * 60));
        setDurationStr(formatDuration(totalMinutes));

        if (vehicle.mensalIstaIdRef || vehicle.isPago) {
            setCalculatedPrice(0);
            return;
        }

        const hour = new Date(vehicle.entradaTimestamp).getHours();
        const startNoturno = config?.inicioNoturnoIsoFormat ? parseInt(config.inicioNoturnoIsoFormat.split(':')[0]) : 18;
        const isNoturno = hour >= startNoturno || hour < 6;

        let price = 0;
        if (vehicle.veiculoTipo === 2) {
            price = isNoturno ? (config?.carroNoturno || 0) : (config?.carroDiurno || 0);
            if (diffHrs > 1) {
                price += (diffHrs - 1) * (config?.carroAdicional || 0);
            }
        } else {
            price = isNoturno ? (config?.motoNoturno || 0) : (config?.motoDiurno || 0);
            if (diffHrs > 1) {
                price += (diffHrs - 1) * (config?.motoAdicional || 0);
            }
        }
        setCalculatedPrice(price);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        try {
            const collName = getCollection('patio_diarias');
            const now = Date.now();
            
            const updateData: any = {
                saidaTimestamp: now,
                status: 1
            };

            if (!vehicle.isPago) {
                updateData.valorCobrado = calculatedPrice;
                updateData.formaPagamento = formaPagamento;
                updateData.isPago = calculatedPrice > 0 ? true : false;
            }

            await updateDoc(doc(db, collName, vehicle.id), updateData);

            await logAction(
                'UPDATE',
                'patio',
                vehicle.id,
                `Saída: ${vehicle.placa} - ${vehicle.isPago ? 'PAGO ANTECIPADO' : `Total: R$ ${calculatedPrice.toFixed(2)}`}`
            );

            setSuccessData({
                ...vehicle,
                saidaTimestamp: now,
                valorCobrado: vehicle.isPago ? vehicle.valorCobrado : calculatedPrice,
                formaPagamento: vehicle.isPago ? vehicle.formaPagamento : formaPagamento,
                formattedSaida: new Date(now).toLocaleString('pt-BR'),
                formattedEntrada: new Date(vehicle.entradaTimestamp).toLocaleString('pt-BR'),
                duration: durationStr
            });
        } catch (err) {
            console.error("Error on check-out:", err);
            alert('Erro ao registrar saída.');
        } finally {
            setLoading(false);
        }
    };

    const handlePrintReceipt = () => {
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
    };

    const getMetodoNome = (id: number) => {
        switch(id) {
            case 1: return 'Dinheiro';
            case 2: return 'Pix';
            case 3: return 'Cartão de Crédito';
            case 4: return 'Cartão de Débito';
            default: return 'Outro';
        }
    };

    if (!isOpen || !vehicle) return null;

    return (
        <div className="modal fade show" style={{ display: 'block', backgroundColor: 'rgba(0,0,0,0.5)' }} tabIndex={-1}>
            <div className="modal-dialog modal-dialog-centered">
                <div className="modal-content shadow-lg border-0" style={{ borderRadius: '12px' }}>
                    <div className="modal-header bg-success text-white" style={{ borderTopLeftRadius: '12px', borderTopRightRadius: '12px' }}>
                        <h5 className="modal-title font-weight-bold"><i className="fa fa-sign-out"></i> {successData ? 'Saída Concluída' : 'Finalizar Estadia'}</h5>
                        {!successData && <button type="button" className="btn-close btn-close-white shadow-none" onClick={onClose}></button>}
                    </div>

                    {successData ? (
                        <div className="modal-body p-5 text-center">
                            <div className="mb-4">
                                <i className="fa fa-check-circle text-success" style={{ fontSize: '80px' }}></i>
                            </div>
                            <h4 className="font-weight-bold mb-2">{successData.placa}</h4>
                            <p className="text-muted mb-4">Pagamento registrado: R$ {successData.valorCobrado.toFixed(2)}</p>
                            
                            <div className="row g-2">
                                <div className="col-12 mb-2">
                                    <button className="btn btn-success btn-block btn-lg py-3 shadow-sm font-weight-bold" onClick={handlePrintReceipt}>
                                        <i className="fa fa-print mr-2"></i> IMPRIMIR RECIBO (TÉRMICO)
                                    </button>
                                </div>
                                <div className="col-12">
                                    <button className="btn btn-outline-secondary btn-block py-2" onClick={onClose}>
                                        FECHAR
                                    </button>
                                </div>
                            </div>

                            <div id="thermal-print-area" style={{ display: 'none' }}>
                                <ExitTicket 
                                    placa={successData.placa}
                                    tipo={successData.veiculoTipo === 1 ? 'Moto' : 'Carro'}
                                    entrada={successData.formattedEntrada}
                                    saida={successData.formattedSaida}
                                    permanencia={successData.duration}
                                    valorTotal={successData.valorCobrado}
                                    metodoPagamento={getMetodoNome(successData.formaPagamento)}
                                    parkingInfo={globalConfig}
                                />
                            </div>
                        </div>
                    ) : (
                        <form onSubmit={handleSubmit}>
                            <div className="modal-body p-4">
                                <div className="text-center mb-4">
                                    <div className="d-inline-block bg-light p-3 rounded-circle mb-3">
                                        <i className={`fa ${vehicle.veiculoTipo === 1 ? 'fa-bicycle' : 'fa-car'} fa-3x text-success`}></i>
                                    </div>
                                    <h2 className="mb-0 font-weight-bold" style={{ letterSpacing: '2px' }}>{vehicle.placa}</h2>
                                    <span className={`badge ${vehicle.mensalIstaIdRef ? 'bg-primary' : 'bg-info'} mt-2`} style={{ fontSize: '12px' }}>
                                        {vehicle.mensalIstaIdRef ? 'MENSALISTA' : 'DIARISTA'}
                                    </span>
                                </div>

                                <div className="row g-2 mb-4">
                                    <div className="col-6">
                                        <div className="bg-light p-3 rounded border text-center h-100">
                                            <span className="d-block small text-muted font-weight-bold mb-1">ENTRADA</span>
                                            <strong className="h5 mb-0 text-dark">
                                                {new Date(vehicle.entradaTimestamp).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                                            </strong>
                                        </div>
                                    </div>
                                    <div className="col-6">
                                        <div className="bg-light p-3 rounded border text-center h-100">
                                            <span className="d-block small text-muted font-weight-bold mb-1">DURAÇÃO</span>
                                            <strong className="h5 mb-0 text-dark">{durationStr}</strong>
                                        </div>
                                    </div>
                                </div>

                                <div className="bg-success text-white p-3 rounded mb-4 text-center shadow-sm">
                                    <span className="d-block small font-weight-bold opacity-75">VALOR A COBRAR</span>
                                    <h1 className="display-6 font-weight-bold mb-0 text-white">R$ {calculatedPrice.toFixed(2)}</h1>
                                </div>

                                {(() => {
                                    const caps = vehicle.capacetes || (vehicle.capacete ? [vehicle.capacete] : []);
                                    if (caps.length === 0) return null;
                                    const capsStr = caps.map((c: any) => c.toString().padStart(2, '0')).join(', ');
                                    const isPlural = caps.length > 1;
                                    return (
                                        <div className="alert alert-danger border-0 shadow-sm mb-4 animate-pulse p-3" style={{ borderRadius: '10px' }}>
                                            <div className="d-flex align-items-center">
                                                <div className="mr-3">
                                                    <i className="fa fa-exclamation-triangle fa-2x"></i>
                                                </div>
                                                <div>
                                                    <h6 className="font-weight-bold mb-1">ENTREGAR {isPlural ? 'CAPACETES' : 'CAPACETE'}!</h6>
                                                    <span>Este cliente deixou {isPlural ? 'capacetes' : 'o capacete'} {isPlural ? 'nos' : 'no'} <strong>GANCHO{isPlural ? 'S' : ''} {capsStr}</strong>.</span>
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })()}

                                {calculatedPrice > 0 && (
                                    <div className="mb-0">
                                        <label className="form-label font-weight-bold text-muted small">FORMA DE PAGAMENTO</label>
                                        <select className="form-control form-control-lg border-2" value={formaPagamento} onChange={e => setFormaPagamento(Number(e.target.value))}>
                                            <option value={1}>Dinheiro (💵)</option>
                                            <option value={2}>Pix (⚡)</option>
                                            <option value={3}>Cartão de Crédito (💳)</option>
                                            <option value={4}>Cartão de Débito (💳)</option>
                                        </select>
                                    </div>
                                )}
                            </div>
                            <div className="modal-footer bg-light p-3 border-0" style={{ borderBottomLeftRadius: '12px', borderBottomRightRadius: '12px' }}>
                                <div className="row w-100 g-2">
                                    <div className="col-4">
                                        <button type="button" className="btn btn-secondary w-100 py-2 h-100" onClick={onClose} disabled={loading}>Voltar</button>
                                    </div>
                                    <div className="col-8">
                                        <button type="submit" className="btn btn-success w-100 py-2 font-weight-bold h-100" disabled={loading}>
                                            {loading ? <span className="spinner-border spinner-border-sm mr-2"></span> : <i className="fa fa-check mr-2"></i>}
                                            CONCLUIR
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </form>
                    )}
                </div>
            </div>

            <style>{`
                @media print {
                    #thermal-print-area { display: block !important; }
                }
            `}</style>
        </div>
    );
};

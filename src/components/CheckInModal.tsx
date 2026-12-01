import React, { useState, useEffect } from 'react';
import { collection, getDocs, addDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useCollections } from '../hooks/useCollections';
import { useConfigs } from '../hooks/useConfigs';
import { useAudit } from '../hooks/useAudit';
import { EntryTicket } from './ThermalPrinter';
import type { Mensalista } from '../types';

interface CheckInModalProps {
    isOpen: boolean;
    onClose: () => void;
    initialData?: {
        placa?: string;
        mensalistaId?: string;
    };
}

export const CheckInModal: React.FC<CheckInModalProps> = ({ isOpen, onClose, initialData }) => {
    const { getCollection } = useCollections();
    const { config, globalConfig } = useConfigs();
    const { logAction } = useAudit();
    const [loading, setLoading] = useState(false);
    const [mensalistas, setMensalistas] = useState<Mensalista[]>([]);
    const [occupiedGanchos, setOccupiedGanchos] = useState<number[]>([]);
    const [successData, setSuccessData] = useState<any>(null);
    const [formData, setFormData] = useState({
        placa: '',
        veiculoTipo: 2, // 2: Carro, 1: Moto
        mensalistaId: '',
        observacoes: '',
        capaceteQty: 0,
        capacetes: [] as number[],
        isPago: false,
        valorCobrado: 0,
        formaPagamento: 1
    });
    const [selectedMensalista, setSelectedMensalista] = useState<Mensalista | null>(null);
    const [overrideAsDiarista, setOverrideAsDiarista] = useState(false);

    const isMensalista = !!formData.mensalistaId;

    const getStatusLabel = (status: number) => {
        switch(status) {
            case 0: return { label: 'Em Dia', color: 'success' };
            case 1: return { label: 'Em Atraso', color: 'warning' };
            case 2: return { label: 'Não Pago', color: 'danger' };
            default: return { label: 'Desconhecido', color: 'secondary' };
        }
    };

    useEffect(() => {
        if (isOpen) {
            fetchMensalistas();
            fetchOccupiedGanchos();
            setOverrideAsDiarista(false);
            setSelectedMensalista(null);
            if (initialData) {
                setFormData(prev => ({
                    ...prev,
                    placa: initialData.placa || prev.placa,
                    mensalistaId: initialData.mensalistaId || prev.mensalistaId
                }));
            }
        } else {
            setFormData({
                placa: '',
                veiculoTipo: 2,
                mensalistaId: '',
                observacoes: '',
                capaceteQty: 0,
                capacetes: [],
                isPago: false,
                valorCobrado: 0,
                formaPagamento: 1
            });
            setOverrideAsDiarista(false);
            setSelectedMensalista(null);
        }
    }, [isOpen, initialData]);

    // 1. Fetch initial data
    const fetchMensalistas = async () => {
        try {
            const collName = getCollection('mensalistas');
            const snap = await getDocs(collection(db, collName));
            const list = snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Mensalista));
            setMensalistas(list);
        } catch (err) {
            console.error("Error fetching mensalistas:", err);
        }
    };

    const fetchOccupiedGanchos = async () => {
        try {
            const collName = getCollection('patio_diarias');
            const snap = await getDocs(collection(db, collName));
            const active = snap.docs
                .map(doc => doc.data())
                .filter((d: any) => d.status === 0)
                .flatMap((d: any) => d.capacetes || (d.capacete ? [d.capacete] : []));
            setOccupiedGanchos(active);
            return active;
        } catch (err) {
            console.error("Error fetching ganchos:", err);
            return [];
        }
    };

    const suggestGanchos = (occupied: number[], amount: number) => {
        if (amount <= 0) return [];
        const total = config?.vagasCapacete || 0;
        const free: number[] = [];
        for (let i = 1; i <= total; i++) {
            if (!occupied.includes(i)) free.push(i);
            if (free.length === amount) break;
        }
        return free;
    };

    // 2. Sync Mensalista Data (Reactive)
    useEffect(() => {
        if (!isOpen || mensalistas.length === 0 || overrideAsDiarista) return;

        let m: Mensalista | undefined;
        let selectedVehicle: { placa: string; tipo: number } | undefined;

        // A. If we have a mensalistaId (from scanner/props), find it
        if (formData.mensalistaId) {
            m = mensalistas.find(orig => orig.id === formData.mensalistaId);
            if (m) {
                // If plate is not set yet but they only have 1 vehicle, auto-fill it
                if (!formData.placa && m.veiculos && m.veiculos.length === 1) {
                    selectedVehicle = m.veiculos[0];
                } 
                // If plate is set, try to find matching vehicle type
                else if (formData.placa) {
                    selectedVehicle = m.veiculos?.find(v => v.placa.toUpperCase() === formData.placa.toUpperCase());
                }
            }
        } 
        // B. If no mensalistaId but we have a plate, try to find who it belongs to
        else if (formData.placa && formData.placa.length >= 7) {
            m = mensalistas.find(orig => orig.veiculos?.some(v => v.placa.toUpperCase() === formData.placa.toUpperCase()));
            if (m) {
                selectedVehicle = m.veiculos?.find(v => v.placa.toUpperCase() === formData.placa.toUpperCase());
            }
        }

        if (m) {
            setSelectedMensalista(m);
            if (formData.mensalistaId !== m.id) {
                setFormData(prev => ({ ...prev, mensalistaId: m!.id }));
            }
            if (selectedVehicle) {
                const isMoto = selectedVehicle.tipo === 1;
                // Only update if different to avoid infinite loop
                if (formData.placa !== selectedVehicle.placa || formData.veiculoTipo !== selectedVehicle.tipo) {
                    setFormData(prev => ({
                        ...prev,
                        placa: selectedVehicle!.placa,
                        veiculoTipo: selectedVehicle!.tipo,
                        // Ensure helmet flow is ready if it's a moto
                        capaceteQty: isMoto ? (prev.capaceteQty || 1) : 0,
                        capacetes: isMoto ? (prev.capacetes.length > 0 ? prev.capacetes : suggestGanchos(occupiedGanchos, 1)) : []
                    }));
                }
            }
        } else {
            setSelectedMensalista(null);
            if (formData.mensalistaId) setFormData(prev => ({ ...prev, mensalistaId: '' }));
        }
    }, [formData.placa, formData.mensalistaId, mensalistas, isOpen, overrideAsDiarista]);

    const handlePlateChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        let val = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
        if (val.length > 7) val = val.substring(0, 7);
        setFormData(prev => ({ ...prev, placa: val }));
    };

    const isPlateValid = (plate: string) => {
        const regex = /^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/;
        return regex.test(plate);
    };


    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!formData.placa || !isPlateValid(formData.placa)) return;

        setLoading(true);
        try {
            const collName = getCollection('patio_diarias');
            const now = Date.now();
            
            const hour = new Date().getHours();
            let entryPeriod = 1;
            if (hour >= 12 && hour < 18) entryPeriod = 2;
            else if (hour >= 18 || hour < 6) entryPeriod = 3;

            const entryData: any = {
                placa: formData.placa,
                veiculoTipo: formData.veiculoTipo,
                entradaTimestamp: now,
                entryPeriod,
                status: 0,
                isPago: formData.isPago,
                valorCobrado: formData.isPago ? formData.valorCobrado : 0,
                formaPagamento: formData.isPago ? formData.formaPagamento : null,
                mensalIstaIdRef: formData.mensalistaId || null,
                observacoes: formData.observacoes || '',
                capacetes: formData.veiculoTipo === 1 ? formData.capacetes : []
            };
            if (entryData.capacetes.length > 0) entryData.capacete = entryData.capacetes[0];

            const docRef = await addDoc(collection(db, collName), entryData);

            const overrideMsg = overrideAsDiarista ? ' (Override Diarista - Mensalista Pendente)' : '';
            await logAction(
                'CREATE',
                'patio',
                docRef.id,
                `Entrada: ${formData.placa} (${formData.mensalistaId ? 'Mensalista' : 'Diarista'})${overrideMsg}`
            );

            setSuccessData({
                ...entryData,
                id: docRef.id,
                formattedTime: new Date(now).toLocaleString('pt-BR')
            });
        } catch (err) {
            console.error("Error on check-in:", err);
            alert('Erro ao registrar entrada.');
        } finally {
            setLoading(false);
        }
    };

    const handlePrintTicket = () => {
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

    if (!isOpen) return null;

    return (
        <div className="modal fade show" style={{ display: 'block', backgroundColor: 'rgba(0,0,0,0.5)' }} tabIndex={-1}>
            <div className="modal-dialog modal-dialog-centered">
                <div className="modal-content shadow-lg border-0" style={{ borderRadius: '12px' }}>
                    <div className="modal-header bg-primary text-white" style={{ borderTopLeftRadius: '12px', borderTopRightRadius: '12px' }}>
                        <h5 className="modal-title font-weight-bold"><i className="fa fa-sign-in"></i> {successData ? 'Entrada Registrada' : 'Check-In de Veículo'}</h5>
                        {!successData && <button type="button" className="btn-close btn-close-white shadow-none" onClick={onClose}></button>}
                    </div>

                    {successData ? (
                        <div className="modal-body p-5 text-center">
                            <div className="mb-4">
                                <i className="fa fa-check-circle text-success" style={{ fontSize: '80px' }}></i>
                            </div>
                            <h4 className="font-weight-bold mb-2">{successData.placa}</h4>
                            <p className="text-muted mb-4">Entrada registrada com sucesso às {successData.formattedTime.split(' ')[1]}</p>
                            
                            <div className="row g-2">
                                <div className="col-12 mb-2">
                                    <button className="btn btn-primary btn-block btn-lg py-3 shadow-sm" onClick={handlePrintTicket}>
                                        <i className="fa fa-print mr-2"></i> IMPRIMIR TICKET (TÉRMICO)
                                    </button>
                                </div>
                                <div className="col-12">
                                    <button className="btn btn-outline-secondary btn-block py-2" onClick={onClose}>
                                        FECHAR
                                    </button>
                                </div>
                            </div>

                            <div id="thermal-print-area" style={{ display: 'none' }}>
                                <EntryTicket 
                                    placa={successData.placa}
                                    tipo={successData.veiculoTipo === 1 ? 'Moto' : 'Carro'}
                                    dataHora={successData.formattedTime}
                                    valorDiaria={successData.veiculoTipo === 1 ? config?.motoDiurno : config?.carroDiurno}
                                    obs={successData.observacoes}
                                    parkingInfo={globalConfig}
                                />
                            </div>
                        </div>
                    ) : (
                        <form onSubmit={handleSubmit}>
                            <div className="modal-body p-4">
                                <div className="mb-4 text-center">
                                    <label className="form-label font-weight-bold text-muted small d-block mb-2">PLACA DO VEÍCULO</label>
                                    <input 
                                        type="text" 
                                        className={`form-control form-control-lg text-center font-weight-bold ${formData.placa && !isPlateValid(formData.placa) ? 'is-invalid' : (isPlateValid(formData.placa) ? 'is-valid' : '')}`}
                                        style={{ letterSpacing: '4px', fontSize: '32px', backgroundColor: '#f8f9fa' }}
                                        placeholder="AAA0000"
                                        value={formData.placa}
                                        onChange={handlePlateChange}
                                        required 
                                    />
                                    {formData.placa && !isPlateValid(formData.placa) && <div className="invalid-feedback d-block">Formato inválido (Ex: ABC1234 ou ABC1D23)</div>}

                                    {/* Multi-plate selector */}
                                    {selectedMensalista && selectedMensalista.veiculos && selectedMensalista.veiculos.length > 1 && !overrideAsDiarista && (
                                        <div className="mt-3 p-2 bg-light rounded" style={{ border: '1px solid #dee2e6' }}>
                                            <p className="small text-muted mb-2 font-weight-bold uppercase">Veículos Registrados (Selecione):</p>
                                            <div className="d-flex flex-wrap gap-2 justify-content-center">
                                                {selectedMensalista.veiculos.map(v => (
                                                    <button
                                                        key={v.placa}
                                                        type="button"
                                                        className={`btn btn-sm ${formData.placa === v.placa ? 'btn-primary' : 'btn-outline-primary'}`}
                                                        style={{ borderRadius: '20px', padding: '5px 15px' }}
                                                        onClick={() => {
                                                            const isMoto = v.tipo === 1;
                                                            setFormData(prev => ({ 
                                                                ...prev, 
                                                                placa: v.placa, 
                                                                veiculoTipo: v.tipo,
                                                                capaceteQty: isMoto ? (prev.capaceteQty || 1) : 0,
                                                                capacetes: isMoto ? (prev.capacetes.length > 0 ? prev.capacetes : suggestGanchos(occupiedGanchos, 1)) : []
                                                            }));
                                                        }}
                                                    >
                                                        <i className={`fa ${v.tipo === 1 ? 'fa-bicycle' : 'fa-car'} mr-1`}></i>
                                                        {v.placa}
                                                    </button>
                                                ))}
                                            </div>
                                        </div>
                                    )}
                                </div>

                                {selectedMensalista && !overrideAsDiarista && (
                                    <div className={`alert alert-${getStatusLabel(selectedMensalista.statusPagamento).color} border-0 shadow-sm mb-4`} style={{ borderRadius: '10px' }}>
                                        <div className="d-flex align-items-center">
                                            <div className="mr-3">
                                                <i className={`fa ${selectedMensalista.statusPagamento === 0 ? 'fa-check-circle' : 'fa-exclamation-triangle'} fa-2x`}></i>
                                            </div>
                                            <div className="flex-grow-1">
                                                <div className="d-flex justify-content-between align-items-start">
                                                    <div>
                                                        <h6 className="font-weight-bold mb-0">{selectedMensalista.nome}</h6>
                                                        <small className="text-uppercase opacity-75">MensalistaIdentificado</small>
                                                    </div>
                                                    <span className={`badge bg-${getStatusLabel(selectedMensalista.statusPagamento).color}`}>
                                                        {getStatusLabel(selectedMensalista.statusPagamento).label}
                                                    </span>
                                                </div>
                                            </div>
                                        </div>
                                        
                                        {(selectedMensalista.statusPagamento === 1 || selectedMensalista.statusPagamento === 2) && (
                                            <div className="mt-3 pt-3 border-top" style={{ borderColor: 'rgba(0,0,0,0.1)' }}>
                                                <p className="small mb-2">Este veículo está com pendências financeiras. Como deseja proceder?</p>
                                                <div className="d-grid gap-2 d-md-flex">
                                                    <button 
                                                        type="button" 
                                                        className="btn btn-sm btn-dark flex-grow-1"
                                                        onClick={() => {
                                                            setOverrideAsDiarista(true);
                                                            setFormData(p => ({ ...p, mensalistaId: '' }));
                                                        }}
                                                    >
                                                        <i className="fa fa-money mr-1"></i> Cobrar Diária (Diarista)
                                                    </button>
                                                    <button 
                                                        type="button" 
                                                        className="btn btn-sm btn-outline-dark opacity-50"
                                                        onClick={() => {
                                                            // Keep as is, just a confirmation might be nice but UI is already showing it's selected
                                                        }}
                                                    >
                                                        Ignorar e seguir Mensalista
                                                    </button>
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                )}

                                <div className="row mb-4">
                                    <div className="col-12">
                                        <label className="form-label font-weight-bold text-muted small">TIPO DE VEÍCULO</label>
                                        <div className="row g-2">
                                            <div className="col-12 col-md-6 mb-2 mb-md-0">
                                                <button 
                                                    type="button" 
                                                    className={`btn w-100 py-3 d-flex align-items-center justify-content-center ${formData.veiculoTipo === 2 ? 'btn-primary' : 'btn-outline-secondary'}`}
                                                    onClick={() => !isMensalista && setFormData({...formData, veiculoTipo: 2})}
                                                    disabled={isMensalista}
                                                    style={{ opacity: isMensalista && formData.veiculoTipo !== 2 ? 0.5 : 1, minHeight: '60px' }}
                                                >
                                                    <i className="fa fa-car mr-2"></i>
                                                    <span className="font-weight-bold">CARRO</span>
                                                </button>
                                            </div>
                                            <div className="col-12 col-md-6">
                                                <button 
                                                    type="button" 
                                                    className={`btn w-100 py-3 d-flex align-items-center justify-content-center ${formData.veiculoTipo === 1 ? 'btn-primary' : 'btn-outline-secondary'}`}
                                                    onClick={() => !isMensalista && setFormData({...formData, veiculoTipo: 1, capaceteQty: 0, capacetes: []})}
                                                    disabled={isMensalista}
                                                    style={{ opacity: isMensalista && formData.veiculoTipo !== 1 ? 0.5 : 1, minHeight: '60px' }}
                                                >
                                                    <i className="fa fa-bicycle mr-2"></i>
                                                    <span className="font-weight-bold">MOTO</span>
                                                </button>
                                            </div>
                                        </div>
                                        {isMensalista && <small className="text-info d-block mt-2"><i className="fa fa-info-circle"></i> Bloqueado: Tipo vinculado ao mensalista.</small>}
                                    </div>
                                </div>

                                {formData.veiculoTipo === 1 && (config?.vagasCapacete || 0) > 0 && (
                                    <div className="mb-4 animate-in fade-in slide-in-from-top-2 duration-300">
                                        <label className="form-label font-weight-bold text-muted small d-block">GUARDA DE CAPACETES (OPCIONAL)</label>
                                        
                                        <div className="d-flex mb-3 gap-2">
                                            {[0, 1, 2].map(qty => (
                                                <button
                                                    key={qty}
                                                    type="button"
                                                    className={`btn flex-grow-1 py-2 ${formData.capaceteQty === qty ? 'btn-warning border-dark' : 'btn-outline-secondary'}`}
                                                    onClick={() => {
                                                        const sugg = suggestGanchos(occupiedGanchos, qty);
                                                        setFormData({...formData, capaceteQty: qty, capacetes: sugg});
                                                    }}
                                                >
                                                    {qty === 0 ? "Nenhum" : `${qty} Capacete${qty > 1 ? 's' : ''}`}
                                                </button>
                                            ))}
                                        </div>

                                        {formData.capaceteQty > 0 && Array.from({ length: formData.capaceteQty }, (_, index) => (
                                            <div className="row g-2 mb-2" key={`cap-${index}`}>
                                                <div className="col-12">
                                                    <select 
                                                        className="form-select form-select-lg w-100"
                                                        value={formData.capacetes[index] || ''}
                                                        onChange={e => {
                                                            const newCaps = [...formData.capacetes];
                                                            newCaps[index] = parseInt(e.target.value);
                                                            setFormData({...formData, capacetes: newCaps});
                                                        }}
                                                        required
                                                    >
                                                        <option value="" disabled>Escolha o gancho {index+1}...</option>
                                                        {Array.from({ length: config?.vagasCapacete || 0 }, (_, i) => i + 1).map(num => {
                                                            const isOccupied = occupiedGanchos.includes(num);
                                                            const isAlreadySelectedByAnother = formData.capacetes.includes(num) && formData.capacetes[index] !== num;
                                                            return (
                                                                <option key={num} value={num} disabled={isOccupied || isAlreadySelectedByAnother}>
                                                                    Gancho {num.toString().padStart(2, '0')} {(isOccupied || isAlreadySelectedByAnother) ? '(OCUPADO)' : ''}
                                                                </option>
                                                            );
                                                        })}
                                                    </select>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}

                                <div className="row mb-4">
                                    <div className="col-12">
                                        <div className="card border-0 bg-light shadow-sm" style={{ borderRadius: '10px' }}>
                                            <div className="card-body p-3">
                                                <div className="d-flex align-items-center justify-content-between">
                                                    <div>
                                                        <h6 className="font-weight-bold mb-1">PAGO NA ENTRADA?</h6>
                                                        <p className="small text-muted mb-0">Ativar cobrança antecipada (Diarista)</p>
                                                    </div>
                                                    <div className="form-check form-switch">
                                                        <input 
                                                            className="form-check-input" 
                                                            type="checkbox" 
                                                            id="prepaidSwitch" 
                                                            checked={formData.isPago}
                                                            onChange={e => {
                                                                const checked = e.target.checked;
                                                                let price = 0;
                                                                if (checked) {
                                                                    const hour = new Date().getHours();
                                                                    const startNoturno = config?.inicioNoturnoIsoFormat ? parseInt(config.inicioNoturnoIsoFormat.split(':')[0]) : 18;
                                                                    const isNoturno = hour >= startNoturno || hour < 6;
                                                                    
                                                                    if (formData.veiculoTipo === 2) {
                                                                        price = isNoturno ? (config?.carroNoturno || 0) : (config?.carroDiurno || 0);
                                                                    } else {
                                                                        price = isNoturno ? (config?.motoNoturno || 0) : (config?.motoDiurno || 0);
                                                                    }
                                                                }
                                                                setFormData(prev => ({ 
                                                                    ...prev, 
                                                                    isPago: checked,
                                                                    valorCobrado: price
                                                                }));
                                                            }}
                                                            disabled={isMensalista}
                                                            style={{ width: '45px', height: '22px', cursor: 'pointer' }}
                                                        />
                                                    </div>
                                                </div>

                                                {formData.isPago && (
                                                    <div className="mt-3 pt-3 border-top">
                                                        <div className="row g-3">
                                                            <div className="col-6">
                                                                <label className="form-label font-weight-bold text-muted small">VALOR DIÁRIA</label>
                                                                <div className="input-group">
                                                                    <span className="input-group-text bg-white border-end-0">R$</span>
                                                                    <input 
                                                                        type="number" 
                                                                        className="form-control border-start-0 font-weight-bold" 
                                                                        value={formData.valorCobrado}
                                                                        onChange={e => setFormData({...formData, valorCobrado: Number(e.target.value)})}
                                                                    />
                                                                </div>
                                                            </div>
                                                            <div className="col-6">
                                                                <label className="form-label font-weight-bold text-muted small">PAGAMENTO</label>
                                                                <select 
                                                                    className="form-control"
                                                                    value={formData.formaPagamento}
                                                                    onChange={e => setFormData({...formData, formaPagamento: Number(e.target.value)})}
                                                                >
                                                                    <option value={1}>Dinheiro</option>
                                                                    <option value={2}>Pix</option>
                                                                    <option value={3}>Crédito</option>
                                                                    <option value={4}>Débito</option>
                                                                </select>
                                                            </div>
                                                        </div>
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                <div className="mb-0">
                                    <label className="form-label font-weight-bold text-muted small">OBSERVAÇÕES</label>
                                    <textarea className="form-control" rows={2} value={formData.observacoes} onChange={e => setFormData({...formData, observacoes: e.target.value})} placeholder="Opcional..."></textarea>
                                </div>
                            </div>
                            <div className="modal-footer bg-light p-3 border-0" style={{ borderBottomLeftRadius: '12px', borderBottomRightRadius: '12px' }}>
                                <div className="row w-100 g-2">
                                    <div className="col-4">
                                        <button type="button" className="btn btn-secondary w-100 py-2 h-100" onClick={onClose} disabled={loading}>Sair</button>
                                    </div>
                                    <div className="col-8">
                                        <button type="submit" className="btn btn-primary w-100 py-2 font-weight-bold h-100" disabled={loading || !isPlateValid(formData.placa)}>
                                            {loading ? <span className="spinner-border spinner-border-sm mr-2"></span> : <i className="fa fa-check mr-2"></i>}
                                            CONFIRMAR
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

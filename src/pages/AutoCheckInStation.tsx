import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { 
    collection, 
    addDoc, 
    updateDoc, 
    doc
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useCollections } from '../hooks/useCollections';
import { useMensalistas } from '../hooks/useMensalistas';
import { usePatio } from '../hooks/usePatio';
import { useConfigs } from '../hooks/useConfigs';
import { useAudit } from '../hooks/useAudit';

interface ActivityLog {
    id: string;
    type: 'check-in' | 'check-out' | 'attention';
    title: string;
    description: string;
    timestamp: number;
}

interface Toast {
    id: string;
    type: 'success' | 'warning' | 'info' | 'danger';
    message: string;
    duration?: number;
}

export const AutoCheckInStation: React.FC = () => {
    const { getCollection } = useCollections();
    const { mensalistas } = useMensalistas();
    const { presence } = usePatio();
    const { config } = useConfigs();
    const { logAction } = useAudit();

    const [isStationActive, setIsStationActive] = useState(true);
    const [scannerStatus, setScannerStatus] = useState<'idle' | 'scanning' | 'error'>('idle');
    const [cameras, setCameras] = useState<Array<{id: string, label: string}>>([]);
    const [selectedCameraId, setSelectedCameraId] = useState<string>(localStorage.getItem('preferred_cam') || '');
    
    const cooldownsRef = useRef<Record<string, { actionTime: number, warnTime: number }>>({});
    const [activityLogs, setActivityLogs] = useState<ActivityLog[]>([]);
    const [toasts, setToasts] = useState<Toast[]>([]);
    const [selectedMensalista, setSelectedMensalista] = useState<any>(null);
    const [helmetPrompt, setHelmetPrompt] = useState<{mensalista: any, placa: string, token: string} | null>(null);
    const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
    const helmetTimeoutRef = useRef<any>(null);

    const qrScannerRef = useRef<Html5Qrcode | null>(null);
    const isProcessing = useRef(false);

    // AUDIO HELPERS
    const playBeep = (type: 'success' | 'attention') => {
        try {
            const context = new (window.AudioContext || (window as any).webkitAudioContext)();
            const oscillator = context.createOscillator();
            const gain = context.createGain();

            oscillator.type = 'sine';
            oscillator.frequency.setValueAtTime(type === 'success' ? 880 : 440, context.currentTime);
            
            gain.gain.setValueAtTime(0.1, context.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.01, context.currentTime + 0.3);

            oscillator.connect(gain);
            gain.connect(context.destination);

            oscillator.start();
            oscillator.stop(context.currentTime + 0.3);
        } catch (e) {
            console.warn("Audio Context error:", e);
        }
    };

    const speak = (text: string) => {
        if (!window.speechSynthesis) return;
        const msg = new SpeechSynthesisUtterance(text);
        
        // Use loaded voices or fetch latest
        const currentVoices = voices.length > 0 ? voices : window.speechSynthesis.getVoices();
        
        // Priority: Natural -> Google -> First pt-BR
        const ptVoice = currentVoices.find(v => v.lang.startsWith('pt') && (v.name.includes('Natural') || v.name.includes('Premium'))) || 
                        currentVoices.find(v => v.lang.startsWith('pt') && v.name.includes('Google')) ||
                        currentVoices.find(v => v.lang.startsWith('pt'));
        
        if (ptVoice) msg.voice = ptVoice;
        msg.rate = 1.05; // Slightly faster for responsiveness
        msg.pitch = 1.0;
        window.speechSynthesis.speak(msg);
    };

    // Load voices for TTS
    useEffect(() => {
        const loadVoices = () => {
            const v = window.speechSynthesis.getVoices();
            if (v.length > 0) setVoices(v);
        };
        loadVoices();
        if (window.speechSynthesis.onvoiceschanged !== undefined) {
            window.speechSynthesis.onvoiceschanged = loadVoices;
        }
    }, []);

    const addToast = (type: Toast['type'], message: string, duration = 4000) => {
        const id = Math.random().toString(36).substring(7);
        setToasts(prev => [...prev, { id, type, message, duration }]);
        setTimeout(() => setToasts(prev => prev.filter(t => t.id !== id)), duration);
    };

    const suggestGanchos = (amount: number): number[] => {
        if (amount <= 0) return [];
        const total = config?.vagasCapacete || 0;
        const occupied = presence.filter(p => p.status === 0).flatMap(p => p.capacetes || (p.capacete ? [p.capacete] : []));
        const free: number[] = [];
        for (let i = 1; i <= total; i++) {
            if (!occupied.includes(i)) free.push(i);
            if (free.length === amount) break;
        }
        return free;
    };

    const addActivity = (type: ActivityLog['type'], title: string, description: string) => {
        const id = Math.random().toString(36).substring(7);
        setActivityLogs(prev => [{ id, type, title, description, timestamp: Date.now() }, ...prev].slice(0, 20));
    };

    // CORE LOGIC
    const handleCheckIn = async (m: any, plate: string, type: number, capacetesArr: number[] = []) => {
        try {
            const collName = getCollection('patio_diarias');
            const now = Date.now();
            
            const hour = new Date().getHours();
            let entryPeriod = 1;
            if (hour >= 12 && hour < 18) entryPeriod = 2;
            else if (hour >= 18 || hour < 6) entryPeriod = 3;

            const docData: any = {
                placa: plate,
                veiculoTipo: type,
                entradaTimestamp: now,
                entryPeriod,
                status: 0,
                isPago: false,
                mensalIstaIdRef: m.id,
                capacetes: capacetesArr
            };
            if (capacetesArr.length > 0) docData.capacete = capacetesArr[0]; // legacy fallback

            const ganchosStr = capacetesArr.length > 0 ? capacetesArr.join(', ') : '';
            docData.observacoes = 'Check-in Automático via Estação Auto' + (ganchosStr ? ` (Capacetes Ganchos: ${ganchosStr})` : (type === 1 ? ' (SEM CAPACETES)' : ''));

            await addDoc(collection(db, collName), docData);

            await logAction('CREATE', 'patio', m.id, `Auto Check-in: ${plate} (Mensalista: ${m.nome})${ganchosStr ? ` + Capacetes: ${ganchosStr}` : (type === 1 ? ' (Sem Ganchos)' : '')}`);
            
            playBeep('success');
            
            let voiceMsg = `Realizado check-in do mensalista ${m.nome}.`;
            if (capacetesArr.length > 0) {
                voiceMsg += ` Por favor, guarde sêus capacetes nos ganchos ${capacetesArr.join(' e ')}.`;
            } else if (type === 1 && (config?.vagasCapacete || 0) > 0) {
                // Not asking to store, user chose 0
            } else if (type === 1) {
                addToast('warning', "⚠️ SEM GANCHOS DISPONÍVEIS!", 8000);
            }
            speak(voiceMsg);

            addToast('success', `Check-in: ${m.nome} (${plate})${ganchosStr ? ` - GANCHOS ${ganchosStr}` : ''}`);
            addActivity('check-in', m.nome, `Entrada registrada (${plate})${ganchosStr ? ` - Capacetes nos Ganchos ${ganchosStr}` : ''}`);
        } catch (err) {
            console.error("Auto Check-in error:", err);
            addToast('warning', "Erro ao processar check-in automático.");
        }
    };

    const handleCheckOut = async (m: any, entry: any) => {
        try {
            const collName = getCollection('patio_diarias');
            const now = Date.now();
            
            await updateDoc(doc(db, collName, entry.id), {
                saidaTimestamp: now,
                valorCobrado: 0,
                formaPagamento: 5, // Isento (Mensalista)
                isPago: true,
                status: 1
            });

            await logAction('UPDATE', 'patio', entry.id, `Auto Check-out: ${entry.placa} (Mensalista: ${m.nome})`);
            
            playBeep('success');
            
            let voiceMsg = `Realizado check-out do mensalista ${m.nome}.`;
            const caps = entry.capacetes || (entry.capacete ? [entry.capacete] : []);
            const capsStr = caps.join(', ');
            if (caps.length > 0) {
                voiceMsg += ` Atenção: Lembre de retirar seus capacetes nos ganchos ${capsStr}.`;
                addToast('danger', `⚠️ ENTREGAR CAPACETES: GANCHOS ${capsStr}`, 15000);
            }
            speak(voiceMsg);

            addToast('info', `Check-out: ${m.nome} (${entry.placa})`);
            addActivity('check-out', m.nome, `Saída registrada (${entry.placa})${caps.length > 0 ? ` - ${caps.length > 1 ? 'Capacetes retirados dos Ganchos' : 'Capacete retirado do Gancho'} ${capsStr}` : ''}`);
        } catch (err) {
            console.error("Auto Check-out error:", err);
            addToast('warning', "Erro ao processar check-out automático.");
        }
    };

    const onScanSuccess = useCallback(async (decodedText: string) => {
        if (isProcessing.current) return;
        
        // Cooldown check (30 seconds)
        const now = Date.now();
        const record = cooldownsRef.current[decodedText] || { actionTime: 0, warnTime: 0 };
        
        if (now - record.actionTime < 30000) {
            // Warn only once every 8 seconds if they hold the code in front of the camera
            if (now - record.warnTime > 8000) {
                playBeep('attention');
                speak("Aguarde um momento antes de registrar este código novamente.");
                addToast('warning', "Aguarde 30s antes de usar o mesmo QR Code.", 4000);
                cooldownsRef.current[decodedText] = { ...record, warnTime: now };
            }
            return;
        }

        isProcessing.current = true;

        try {
            const plateMatch = decodedText.trim().toUpperCase();

            // 1. Check if it's a Mensalista by Token
            const mensalista = mensalistas.find(m => m.qrToken === decodedText);

            if (mensalista) {
                // Check if already in patio
                const activeStay = presence.find(p => p.mensalIstaIdRef === mensalista.id && p.status === 0);

                if (activeStay) {
                    await handleCheckOut(mensalista, activeStay);
                    cooldownsRef.current[decodedText] = { actionTime: now, warnTime: now };
                } else {
                    if (mensalista.veiculos.length === 1) {
                        const v = mensalista.veiculos[0];
                        if (v.tipo === 1) {
                            // É moto -> perguntar quantidade de capacetes
                            playBeep('success');
                            speak(`Mensalista ${mensalista.nome}, quantos capacetes deseja guardar?`);
                            setHelmetPrompt({ mensalista, placa: v.placa, token: decodedText });
                            
                            // 10s Timeout auto-assume 0
                            helmetTimeoutRef.current = setTimeout(() => {
                                handleCheckIn(mensalista, v.placa, 1, []);
                                setHelmetPrompt(null);
                            }, 10000);
                            cooldownsRef.current[decodedText] = { actionTime: now, warnTime: now };
                            return; // Wait for user interaction
                        } else {
                            await handleCheckIn(mensalista, v.placa, v.tipo, []);
                            cooldownsRef.current[decodedText] = { actionTime: now, warnTime: now };
                        }
                    } else {
                        playBeep('attention');
                        speak(`Mensalista ${mensalista.nome}, por favor escolha o veículo.`);
                        setSelectedMensalista(mensalista);
                        cooldownsRef.current[decodedText] = { actionTime: now, warnTime: now };
                    }
                }
            } else {
                // 2. Check if it's a known plate in the lot (Diarista Check-out)
                const activeDiarista = presence.find(p => p.placa.toUpperCase() === plateMatch && p.status === 0);
                
                if (activeDiarista) {
                    if (activeDiarista.isPago) {
                        // Diarista Prepaid -> Auto Checkout
                        const collName = getCollection('patio_diarias');
                        await updateDoc(doc(db, collName, activeDiarista.id), {
                            saidaTimestamp: now,
                            status: 1
                        });

                        await logAction('UPDATE', 'patio', activeDiarista.id, `Auto Saída: ${activeDiarista.placa} (Diarista - PAGO ANTECIPADO)`);
                        
                        playBeep('success');
                        speak(`Saída liberada para o veículo ${activeDiarista.placa}. Obrigado e volte sempre!`);
                        addToast('success', `Check-out: ${activeDiarista.placa} (Pago Antecipado)`);
                        addActivity('check-out', `Diarista: ${activeDiarista.placa}`, "Saída registrada automaticamente (Pago Antecipado).");
                        
                        cooldownsRef.current[decodedText] = { actionTime: now, warnTime: now };
                    } else {
                        // Diarista but NOT prepaid
                        playBeep('attention');
                        speak(`Veículo ${activeDiarista.placa} identificado. Dirija-se ao caixa para efetuar o pagamento.`);
                        addToast('warning', `Diarista ${activeDiarista.placa} pendente de pagamento.`, 6000);
                        addActivity('attention', activeDiarista.placa, "Saída não autorizada: Pagamento pendente.");
                        cooldownsRef.current[decodedText] = { actionTime: now, warnTime: now };
                    }
                } else {
                    // 3. Unknown
                    playBeep('attention');
                    speak("Código detectado. Prossiga com o atendimento manual.");
                    addToast('info', "Diarista ou código desconhecido detectado.");
                    addActivity('attention', "Atenção", "Código detectado requer processamento manual.");
                    cooldownsRef.current[decodedText] = { actionTime: now, warnTime: now };
                }
            }
        } catch (err) {
            console.error("Scan processing error:", err);
        } finally {
            isProcessing.current = false;
        }
    }, [mensalistas, presence, getCollection, logAction]);

    // Ensure scanner always uses the freshest callbacks without restarting hardware
    const latestOnScanSuccess = useRef(onScanSuccess);
    useEffect(() => {
        latestOnScanSuccess.current = onScanSuccess;
    }, [onScanSuccess]);

    // SCANNER LIFECYCLE
    useEffect(() => {
        const fetchCameras = async () => {
            try {
                const devices = await Html5Qrcode.getCameras();
                if (devices && devices.length > 0) {
                    setCameras(devices.map(d => ({ id: d.id, label: d.label || `Câmera ${d.id.substring(0, 5)}` })));
                    if (!selectedCameraId) {
                        setSelectedCameraId(devices[0].id);
                    }
                }
            } catch (err) {
                console.warn("Erro ao listar câmeras:", err);
            }
        };
        fetchCameras();
    }, []);

    useEffect(() => {
        let isMounted = true;
        const startScanner = async () => {
            if (!isStationActive) return;
            try {
                // Wait a bit for cameras to be fetched if they haven't been yet
                if (cameras.length === 0) {
                    const devices = await Html5Qrcode.getCameras();
                    if (devices && devices.length > 0) {
                        setCameras(devices.map(d => ({ id: d.id, label: d.label || `Câmera ${d.id.substring(0, 5)}` })));
                    }
                }

                // Hard reset just in case
                if (qrScannerRef.current) {
                    try { await qrScannerRef.current.stop(); } catch (e) { /* ignore */ }
                    try { qrScannerRef.current.clear(); } catch (e) { /* ignore */ }
                }

                const scanner = new Html5Qrcode("station-reader", { 
                    useBarCodeDetectorIfSupported: true,
                    verbose: false
                });
                qrScannerRef.current = scanner;
                
                const configStart = {
                    fps: 15, // Faster frame capture for night-time 'snapping'
                    qrbox: (width: number, height: number) => {
                      const size = Math.min(width, height) * 0.75; // Slightly smaller to force focus on center
                      return { width: size, height: size };
                    },
                    aspectRatio: 1.0,
                    supportedScanTypes: [0], // QR codes only for performance
                    videoConstraints: {
                        focusMode: 'continuous',
                        exposureMode: 'continuous'
                    }
                } as any;

                // Priority: Selected ID -> First fallback -> Facing mode
                if (selectedCameraId) {
                    await scanner.start(selectedCameraId, configStart, (txt) => latestOnScanSuccess.current(txt), undefined);
                } else {
                    await scanner.start({ facingMode: "environment" }, configStart, (txt) => latestOnScanSuccess.current(txt), undefined);
                }
                
                if (isMounted) {
                    setScannerStatus('scanning');
                } else {
                    try { await scanner.stop(); } catch (e) {}
                    try { scanner.clear(); } catch (e) {}
                }
            } catch (err) {
                if (isMounted) {
                    setScannerStatus('error');
                    console.error("Scanner start error:", err);
                }
            }
        };

        if (isStationActive) {
            startScanner();
        }

        return () => {
            isMounted = false;
            const scanner = qrScannerRef.current;
            
            // Critical: Force stop all camera tracks immediately to turn off LED
            const stopCameraTracks = () => {
                if (navigator.mediaDevices && (navigator.mediaDevices as any).getUserMedia) {
                    navigator.mediaDevices.enumerateDevices().then(() => {
                        // This is a broad approach, but ensures we kill any remaining tracks
                        // html5-qrcode usually handles this, but Chrome sometimes hangs
                    });
                }
            };

            if (scanner) {
                const cleanup = async () => {
                    if (scanner.isScanning) {
                        try { 
                            await scanner.stop(); 
                            console.log("Scanner stopped successfully.");
                        } catch (e) { 
                            console.warn("Erro no stop do scanner:", e); 
                        }
                    }
                    try { 
                        scanner.clear(); 
                        stopCameraTracks(); // Use the declared function
                        const videoEl = document.querySelector('#station-reader video') as HTMLVideoElement;
                        if (videoEl && videoEl.srcObject) {
                            const stream = videoEl.srcObject as MediaStream;
                            stream.getTracks().forEach(track => track.stop());
                        }
                    } catch (e) { /* ignore */ }
                };
                cleanup();
            }
        };
    }, [isStationActive, selectedCameraId]);

    return (
        <div className="station-container">
            <div className="page-title mb-4">
                <div className="title_left">
                    <h3>Estação de Autoatendimento <small>Check-In/Out Inteligente</small></h3>
                </div>
            </div>

            <div className="clearfix"></div>

            {!isStationActive ? (
                <div className="row">
                    <div className="col-md-12 text-center py-5">
                        <div className="x_panel py-5 shadow-sm border-0" style={{ borderRadius: '15px' }}>
                            <i className="fa fa-camera-retro text-primary mb-4" style={{ fontSize: '80px', opacity: 0.2 }}></i>
                            <h2 className="font-weight-bold">Pronto para iniciar?</h2>
                            <p className="text-muted mb-5 px-md-5">
                                A estação usará sua webcam para monitorar QR Codes continuamente.<br/> 
                                Certifique-se de que a câmera externa esteja conectada e bem posicionada.
                            </p>
                            <button 
                                className="btn btn-primary btn-lg px-5 py-3 shadow" 
                                style={{ borderRadius: '50px', fontWeight: 'bold' }}
                                onClick={() => setIsStationActive(true)}
                            >
                                <i className="fa fa-play-circle mr-2"></i> ATIVAR ESTAÇÃO AGORA
                            </button>
                        </div>
                    </div>
                </div>
            ) : (
                <div className="row animate-fade-in">
                    {/* LEFT COL: SCANNER */}
                    <div className="col-md-5 col-lg-4">
                        <div className="x_panel p-0 overflow-hidden shadow-sm border-0" style={{ borderRadius: '15px', backgroundColor: '#000' }}>
                            <div className="position-relative" style={{ height: '350px' }}>
                                <div id="station-reader" style={{ width: '100%', height: '100%', objectFit: 'cover' }}></div>
                                
                                <div className="position-absolute top-0 start-0 p-3">
                                    <div className={`badge bg-${scannerStatus === 'scanning' ? 'success' : 'danger'} shadow-sm px-3 py-2`}>
                                        <i className={`fa ${scannerStatus === 'scanning' ? 'fa-circle text-white animate-pulse' : 'fa-warning'} mr-2`}></i> 
                                        {scannerStatus === 'scanning' ? 'AO VIVO' : 'CÂMERA DESATIVADA'}
                                    </div>
                                </div>

                                <div className="position-absolute top-50 start-50 translate-middle pointer-events-none" style={{ width: '60%', height: '60%', border: '2px dashed rgba(255,255,255,0.2)', borderRadius: '20px' }}>
                                    <div className="scanner-line"></div>
                                </div>
                            </div>
                        </div>
                        
                        <div className="mt-3">
                            <label className="text-muted small font-weight-bold mb-1 ml-1 d-block"><i className="fa fa-video-camera"></i> ORIGEM DA CÂMERA</label>
                            <select 
                                className="form-select mb-2 shadow-sm border-0" 
                                style={{ borderRadius: '8px', cursor: 'pointer' }}
                                value={selectedCameraId}
                                onChange={(e) => {
                                    setSelectedCameraId(e.target.value);
                                    localStorage.setItem('preferred_cam', e.target.value);
                                    setIsStationActive(true);
                                }}
                            >
                                {cameras.length === 0 && <option value="">Detectando câmeras...</option>}
                                {cameras.map(cam => (
                                    <option key={cam.id} value={cam.id}>{cam.label}</option>
                                ))}
                            </select>
                            <div className="d-flex justify-content-between align-items-center">
                                <span className="text-muted small">
                                    <i className="fa fa-info-circle"></i> Aponte o QR Code para o centro.
                                </span>
                                <button className={`btn btn-sm ${isStationActive ? 'btn-link text-danger' : 'btn-success text-white px-3'}`} onClick={() => setIsStationActive(!isStationActive)}>
                                    {isStationActive ? 'Desativar Câmera' : 'Ativar Câmera'}
                                </button>
                            </div>
                        </div>
                    </div>

                    {/* RIGHT COL: FEED */}
                    <div className="col-md-7 col-lg-8">
                        <div className="x_panel shadow-sm border-0 h-100" style={{ borderRadius: '15px', minHeight: '350px' }}>
                            <div className="x_title border-0 mb-3">
                                <h2 className="font-weight-bold">Atividade Recente</h2>
                                <div className="clearfix"></div>
                            </div>
                            <div className="x_content p-0" style={{ maxHeight: '450px', overflowY: 'auto' }}>
                                {activityLogs.length === 0 ? (
                                    <div className="text-center py-5 opacity-50">
                                        <i className="fa fa-history fa-3x mb-3"></i>
                                        <p>Nenhuma atividade registrada nesta sessão.</p>
                                    </div>
                                ) : (
                                    <ul className="list-unstyled timeline widget">
                                        {activityLogs.map((log) => (
                                            <li key={log.id} className="mb-4">
                                                <div className="block" style={{ marginLeft: '45px' }}>
                                                    <div className="tags" style={{ left: '-10px' }}>
                                                            <span className={`tag bg-${log.type === 'check-in' ? 'success' : (log.type === 'check-out' ? 'info' : 'warning')}`}>
                                                                <span>{log.type.toUpperCase()}</span>
                                                            </span>
                                                        </div>
                                                        <div className="block_content">
                                                            <div className="d-flex justify-content-between align-items-start">
                                                                <h2 className="title font-weight-bold mb-0">
                                                                    <a>{log.title}</a>
                                                                </h2>
                                                                <span className="text-muted small" style={{ whiteSpace: 'nowrap', marginLeft: '10px' }}>
                                                                    <i className="fa fa-clock"></i> {new Date(log.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                                                                </span>
                                                            </div>
                                                        <p className="excerpt">{log.description}</p>
                                                    </div>
                                                </div>
                                            </li>
                                        ))}
                                    </ul>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* TOASTS CONTAINER */}
            <div className="position-fixed top-0 end-0 p-3" style={{ zIndex: 1060 }}>
                {toasts.map(toast => (
                    <div key={toast.id} className={`toast show align-items-center text-white bg-${toast.type} border-0 mb-2 shadow-lg animate-slide-in`} role="alert">
                        <div className="d-flex">
                            <div className="toast-body p-3 font-weight-bold">
                                {toast.message}
                            </div>
                        </div>
                    </div>
                ))}
            </div>

            {/* SELECTION MODAL */}
            {selectedMensalista && (
                <div className="modal fade show" style={{ display: 'block', backgroundColor: 'rgba(0,0,0,0.6)' }}>
                    <div className="modal-dialog modal-dialog-centered">
                        <div className="modal-content border-0 shadow-lg" style={{ borderRadius: '15px' }}>
                            <div className="modal-header bg-primary text-white border-0">
                                <h5 className="modal-title font-weight-bold">Escolher Veículo</h5>
                            </div>
                            <div className="modal-body p-4">
                                <p className="mb-4">O mensalista <strong>{selectedMensalista.nome}</strong> possui mais de um veículo. Qual está entrando agora?</p>
                                <div className="row g-3">
                                    {selectedMensalista.veiculos.map((v: any) => (
                                        <div className="col-6" key={v.placa}>
                                            <button 
                                                className="btn btn-outline-primary btn-block py-3 h-100 d-flex flex-column align-items-center"
                                                onClick={() => {
                                                    if (v.tipo === 1) {
                                                        playBeep('success');
                                                        speak(`Mensalista ${selectedMensalista.nome}, quantos capacetes deseja guardar?`);
                                                        setHelmetPrompt({ mensalista: selectedMensalista, placa: v.placa, token: '' });
                                                        setSelectedMensalista(null);
                                                        
                                                        // 10s Timeout auto-assume 0
                                                        if (helmetTimeoutRef.current) clearTimeout(helmetTimeoutRef.current);
                                                        helmetTimeoutRef.current = setTimeout(() => {
                                                            handleCheckIn(selectedMensalista, v.placa, 1, []);
                                                            setHelmetPrompt(null);
                                                        }, 10000);
                                                    } else {
                                                        handleCheckIn(selectedMensalista, v.placa, v.tipo, []);
                                                        setSelectedMensalista(null);
                                                    }
                                                }}
                                            >
                                                <i className={`fa ${v.tipo === 1 ? 'fa-motorcycle' : (v.tipo === 3 ? 'fa-bicycle' : 'fa-car')} fa-2x mb-2`}></i>
                                                <span className="font-weight-bold h5 mb-0">{v.placa || 'Sem Identificador'}</span>
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            </div>
                            <div className="modal-footer border-0">
                                <button className="btn btn-light" onClick={() => setSelectedMensalista(null)}>Cancelar</button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* HELMET SELECTION MODAL */}
            {helmetPrompt && (
                <div className="modal fade show" style={{ display: 'block', backgroundColor: 'rgba(0,0,0,0.6)' }}>
                    <div className="modal-dialog modal-dialog-centered">
                        <div className="modal-content border-0 shadow-lg" style={{ borderRadius: '15px' }}>
                            <div className="modal-header bg-warning text-dark border-0">
                                <h5 className="modal-title font-weight-bold">Estacionamento de Moto</h5>
                            </div>
                            <div className="modal-body p-4 text-center">
                                <i className="fa fa-motorcycle fa-4x mb-3 text-warning"></i>
                                <h4 className="mb-4">Quantos capacetes deseja guardar?</h4>
                                <div className="d-flex justify-content-center mb-4">
                                    {[0, 1, 2].map(qty => (
                                        <button 
                                            key={qty}
                                            className="btn btn-warning mx-2 py-3 shadow-sm border-dark"
                                            style={{ borderRadius: '10px', minWidth: '80px', fontSize: '1.4rem', fontWeight: 'bold' }}
                                            onClick={() => {
                                                if (helmetTimeoutRef.current) clearTimeout(helmetTimeoutRef.current);
                                                const sugg = suggestGanchos(qty);
                                                handleCheckIn(helmetPrompt.mensalista, helmetPrompt.placa, 1, sugg);
                                                setHelmetPrompt(null);
                                            }}
                                        >
                                            {qty === 0 ? "Nenhum" : qty}
                                        </button>
                                    ))}
                                </div>
                                <p className="text-muted small">
                                    Se continuar sem escolher, assumiremos que não guardará nenhum capacete.
                                </p>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            <style>{`
                .station-container { min-height: 80vh; }
                .animate-fade-in { animation: fadeIn 0.5s ease; }
                .animate-slide-in { animation: slideIn 0.3s ease; }
                .animate-pulse { animation: pulse 2s infinite; }
                
                @keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }
                @keyframes slideIn { from { transform: translateX(100%); } to { transform: translateX(0); } }
                @keyframes pulse { 0% { opacity: 1; } 50% { opacity: 0.5; } 100% { opacity: 1; } }

                #station-reader video {
                    filter: contrast(110%) brightness(105%); 
                    object-fit: cover !important;
                }

                .scanner-line {
                    position: absolute;
                    top: 0;
                    left: 0;
                    right: 0;
                    height: 2px;
                    background: rgba(0, 123, 255, 0.7);
                    box-shadow: 0 0 15px #007bff;
                    animation: scan-vertical 3s infinite linear;
                }

                @keyframes scan-vertical {
                    0% { top: 0%; }
                    50% { top: 100%; }
                    100% { top: 0%; }
                }

                .widget .block { 
                    border-left: 2px solid #e8e8e8; 
                    padding: 0 0 10px 15px; 
                    margin-left: 60px !important; /* Extra space for tags */
                }
                .list-unstyled.timeline .tags {
                    width: 70px !important;
                    left: -75px !important;
                }
                .list-unstyled.timeline .tag {
                    width: 100% !important;
                    text-align: center;
                    padding: 3px 0 !important;
                    font-size: 9px !important;
                    font-weight: bold;
                }
                .block_content .title {
                    font-size: 15px !important;
                }
            `}</style>
        </div>
    );
};

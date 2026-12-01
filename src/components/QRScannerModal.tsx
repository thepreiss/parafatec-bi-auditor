import { useEffect, useState, useRef } from 'react';
import { Html5Qrcode } from 'html5-qrcode';

interface QRScannerModalProps {
    isOpen: boolean;
    onClose: () => void;
    onScan: (decodedText: string) => void;
}

export const QRScannerModal: React.FC<QRScannerModalProps> = ({ isOpen, onClose, onScan }) => {
    const [status, setStatus] = useState<'idle' | 'scanning' | 'success' | 'error'>('idle');
    const [message, setMessage] = useState('Aguardando câmera...');
    const qrScannerRef = useRef<Html5Qrcode | null>(null);

    useEffect(() => {
        if (!isOpen) return;

        const startScanner = async () => {
            try {
                const scanner = new Html5Qrcode("reader");
                qrScannerRef.current = scanner;
                
                setStatus('scanning');
                setMessage('Posicione o QR Code em frente à câmera');

                await scanner.start(
                    { facingMode: "environment" },
                    {
                        fps: 25, 
                        // No qrbox = scan full frame (better for close-up QR codes)
                        aspectRatio: 1.0,
                        videoConstraints: {
                            width: { min: 640, ideal: 1280 },
                            height: { min: 480, ideal: 720 },
                            facingMode: "environment"
                        }
                    },
                    (decodedText) => {
                        console.log("QR Code detectado:", decodedText);
                        setStatus('success');
                        setMessage('Código detectado com sucesso!');
                        
                        // Small delay to show success state before closing
                        setTimeout(() => {
                            scanner.stop().then(() => {
                                onScan(decodedText);
                            }).catch(err => console.error(err));
                        }, 500);
                    },
                    () => {
                        // ignore errors during scanning
                    }
                );
            } catch (err: any) {
                console.error("Erro ao iniciar scanner:", err);
                setStatus('error');
                setMessage(`Erro: ${err.message || 'Não foi possível acessar a câmera'}`);
            }
        };

        startScanner();

        return () => {
            if (qrScannerRef.current && qrScannerRef.current.isScanning) {
                qrScannerRef.current.stop().catch(err => console.error("Erro ao parar scanner:", err));
            }
        };
    }, [isOpen]);

    const handleClose = async () => {
        if (qrScannerRef.current && qrScannerRef.current.isScanning) {
            await qrScannerRef.current.stop().catch(err => console.error(err));
        }
        onClose();
    };

    if (!isOpen) return null;

    return (
        <div className="modal fade show" style={{ display: 'block', backgroundColor: 'rgba(0,0,0,0.8)' }} tabIndex={-1}>
            <div className="modal-dialog modal-dialog-centered">
                <div className="modal-content border-0 shadow-lg" style={{ borderRadius: '15px', overflow: 'hidden' }}>
                    <div className="modal-header bg-dark text-white border-0">
                        <h5 className="modal-title font-weight-bold">
                            <i className="fa fa-qrcode mr-2"></i> Leitor de QR Code
                        </h5>
                        <button type="button" className="btn-close btn-close-white shadow-none" onClick={handleClose}></button>
                    </div>
                    
                    <div className="modal-body p-0 position-relative" style={{ backgroundColor: '#000', minHeight: '350px' }}>
                        <div id="reader" style={{ width: '100%', minHeight: '350px' }}></div>
                        
                        {/* Shaded overlay equivalent to qrbox for user guidance */}
                        {status === 'scanning' && (
                            <div className="position-absolute top-0 start-0 end-0 bottom-0 d-flex align-items-center justify-content-center" style={{ pointerEvents: 'none' }}>
                                <div style={{ 
                                    width: '70%', 
                                    paddingBottom: '70%', 
                                    border: '2px solid rgba(255,255,255,0.3)', 
                                    borderRadius: '20px',
                                    boxShadow: '0 0 0 2000px rgba(0,0,0,0.4)',
                                    position: 'relative'
                                }}>
                                    {/* Animated scan line */}
                                    <div style={{
                                        position: 'absolute',
                                        top: '0',
                                        left: '0',
                                        right: '0',
                                        height: '2px',
                                        backgroundColor: '#007bff',
                                        boxShadow: '0 0 8px #007bff',
                                        animation: 'scan-anim 2s linear infinite'
                                    }}></div>
                                </div>
                            </div>
                        )}
                        
                        {/* Overlay feedback */}
                        <div className="position-absolute bottom-0 start-0 end-0 p-3 text-center" style={{ background: 'rgba(0,0,0,0.6)', color: '#fff' }}>
                            <div className={`badge ${status === 'success' ? 'bg-success' : (status === 'error' ? 'bg-danger' : 'bg-primary')} mb-1`} style={{ fontSize: '14px', padding: '8px 15px' }}>
                                {status === 'scanning' && <span className="spinner-grow spinner-grow-sm mr-2"></span>}
                                {status === 'success' ? 'SUCESSO' : (status === 'error' ? 'ERRO' : 'ESCANEANDO')}
                            </div>
                            <p className="mb-0 small">{message}</p>
                        </div>
                    </div>

                    <div className="modal-footer bg-dark border-0">
                        <button type="button" className="btn btn-outline-light w-100 py-2" onClick={handleClose}>
                            Cancelar Leitura
                        </button>
                    </div>
                </div>
            </div>
            <style>{`
                @keyframes scan-anim {
                    0% { top: 0%; }
                    50% { top: 100%; }
                    100% { top: 0%; }
                }
            `}</style>
        </div>
    );
};

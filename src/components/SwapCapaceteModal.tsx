import { useState, useEffect, useMemo } from 'react';
import { useSwapCapacetes } from '../hooks/useSwapCapacetes';

interface SwapCapaceteModalProps {
    presencaDoc: any; // O documento atual do patio (moto)
    config: any; // A configuração global (para vagasCapacete)
    allPresence: any[]; // Todos os documentos ativos do pátio
    onClose: () => void;
    onSuccess: () => void;
}

export const SwapCapaceteModal = ({ presencaDoc, config, allPresence, onClose, onSuccess }: SwapCapaceteModalProps) => {
    const { swapCapacetes, loading, error } = useSwapCapacetes();

    const currentCapacetes = useMemo(() => {
        return presencaDoc?.capacetes || (presencaDoc?.capacete ? [presencaDoc.capacete] : []);
    }, [presencaDoc]);

    const [targetQty, setTargetQty] = useState<number>(currentCapacetes.length);
    const [selectedGanchos, setSelectedGanchos] = useState<number[]>(currentCapacetes);
    
    // Ganchos ocupados por outras motos
    const ocupadosPorOutros = useMemo(() => {
        const others = allPresence.filter(p => p.id !== presencaDoc.id && p.status === 0);
        return others.flatMap(d => d.capacetes || (d.capacete ? [d.capacete] : []));
    }, [allPresence, presencaDoc.id]);

    useEffect(() => {
        // Se a quantidade desejada diminuir, ajustamos os selecionados cortando os últimos
        if (selectedGanchos.length > targetQty) {
            setSelectedGanchos(selectedGanchos.slice(0, targetQty));
        }
    }, [targetQty, selectedGanchos]);

    const handleSelectGancho = (num: number) => {
        if (ocupadosPorOutros.includes(num)) return; // não pode selecionar ocupados
        
        if (selectedGanchos.includes(num)) {
            // deseleciona
            setSelectedGanchos(selectedGanchos.filter(g => g !== num));
        } else {
            // seleciona se tiver espaço
            if (selectedGanchos.length < targetQty) {
                setSelectedGanchos([...selectedGanchos, num]);
            } else if (targetQty === 1) {
                // se a meta for 1, apenas substitui o atual
                setSelectedGanchos([num]);
            } else {
                // se a meta for 2 e já tem 2, substitui o primeiro para facilitar a troca
                setSelectedGanchos([selectedGanchos[1], num]);
            }
        }
    };

    const handleConfirm = async () => {
        if (selectedGanchos.length !== targetQty) return;
        
        try {
            await swapCapacetes(presencaDoc.id, selectedGanchos, currentCapacetes, allPresence, presencaDoc.placa);
            onSuccess();
        } catch (err: any) {
            // O erro já é guardado no hook, mas podemos tratar a Promise rejection
            console.error(err);
        }
    };

    const isChanged = JSON.stringify(selectedGanchos.slice().sort()) !== JSON.stringify(currentCapacetes.slice().sort());
    const isValid = selectedGanchos.length === targetQty;
    const canConfirm = isChanged && isValid;

    const totalGanchos = config?.vagasCapacete || 0;

    return (
        <div className="modal fade show" style={{ display: 'block', backgroundColor: 'rgba(0,0,0,0.5)', zIndex: 1050 }}>
            <div className="modal-dialog modal-dialog-centered">
                <div className="modal-content">
                    <div className="modal-header d-flex justify-content-between align-items-center">
                        <h5 className="modal-title font-weight-bold mb-0">
                            <i className="fa fa-exchange-alt mr-2 text-primary"></i>
                            Gerenciar Capacetes: {presencaDoc?.placa}
                        </h5>
                        <button type="button" className="close border-0 bg-transparent shadow-none" style={{ fontSize: '1.5rem', padding: '0.5rem', margin: '-0.5rem -0.5rem -0.5rem auto' }} onClick={onClose} disabled={loading}>
                            <span aria-hidden="true">&times;</span>
                        </button>
                    </div>
                    <div className="modal-body">
                        {error && (
                            <div className="alert alert-danger p-2 mb-3">
                                <i className="fa fa-exclamation-triangle mr-2"></i>
                                {error}
                            </div>
                        )}
                        
                        {totalGanchos === 0 ? (
                            <div className="text-center py-4 text-muted">
                                <i className="fa fa-ban mb-2" style={{ fontSize: '24px' }}></i>
                                <p>Capacetes não configurados no sistema.</p>
                            </div>
                        ) : (
                            <>
                                <div className="mb-3">
                                    <label className="font-weight-bold d-block text-center">Quantidade de Capacetes (Max 2)</label>
                                    <div className="d-flex justify-content-center btn-group">
                                        {[0, 1, 2].map(qty => (
                                            <button 
                                                key={qty}
                                                className={`btn ${targetQty === qty ? 'btn-primary' : 'btn-outline-secondary'}`}
                                                onClick={() => setTargetQty(qty)}
                                                disabled={loading}
                                                style={{ minWidth: '60px' }}
                                            >
                                                {qty}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                {targetQty > 0 && (
                                    <>
                                        <hr />
                                        <div className="d-flex justify-content-between mb-2 px-2" style={{ fontSize: '12px' }}>
                                            <span><i className="fa fa-square text-success"></i> Selecionado</span>
                                            <span><i className="fa fa-square text-danger"></i> Em Uso</span>
                                            <span><i className="fa fa-square text-secondary"></i> Livre</span>
                                        </div>
                                        <div className="d-flex flex-wrap justify-content-center" style={{ gap: '8px' }}>
                                            {Array.from({ length: totalGanchos }, (_, i) => i + 1).map(num => {
                                                const isSelected = selectedGanchos.includes(num);
                                                const isOccupiedByOthers = ocupadosPorOutros.includes(num);
                                                
                                                let btnClass = 'btn-outline-secondary';
                                                let style: any = { width: '45px', height: '45px', padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 'bold' };

                                                if (isSelected) {
                                                    btnClass = 'btn-success text-white';
                                                    style.boxShadow = '0 0 0 2px rgba(40, 167, 69, 0.5)';
                                                } else if (isOccupiedByOthers) {
                                                    btnClass = 'btn-danger text-white';
                                                    style.opacity = 0.6;
                                                    style.cursor = 'not-allowed';
                                                }

                                                return (
                                                    <button
                                                        key={num}
                                                        className={`btn ${btnClass}`}
                                                        style={style}
                                                        onClick={() => handleSelectGancho(num)}
                                                        disabled={isOccupiedByOthers || loading}
                                                        title={isOccupiedByOthers ? 'Ocupado por outra moto' : isSelected ? 'Remover seleção' : 'Selecionar gancho'}
                                                    >
                                                        {num}
                                                    </button>
                                                );
                                            })}
                                        </div>
                                        
                                        {!isValid && targetQty > 0 && (
                                            <p className="text-danger text-center mt-3 mb-0" style={{ fontSize: '13px' }}>
                                                <i className="fa fa-info-circle"></i> Selecione {targetQty} gancho{targetQty > 1 ? 's' : ''} na grade.
                                            </p>
                                        )}
                                    </>
                                )}
                            </>
                        )}
                    </div>
                    <div className="modal-footer" style={{ backgroundColor: '#f8f9fa' }}>
                        <button type="button" className="btn btn-secondary" onClick={onClose} disabled={loading}>
                            Cancelar
                        </button>
                        <button 
                            type="button" 
                            className="btn btn-primary d-flex align-items-center justify-content-center" 
                            onClick={handleConfirm}
                            disabled={!canConfirm || loading}
                            style={{ minWidth: '160px', whiteSpace: 'nowrap' }}
                        >
                            {loading ? (
                                <>
                                    <i className="fa fa-spinner fa-spin mr-2"></i> Salvando...
                                </>
                            ) : (
                                <>
                                    <i className="fa fa-check mr-2"></i> Confirmar
                                </>
                            )}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};

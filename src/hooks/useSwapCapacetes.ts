import { useState, useCallback } from 'react';
import { doc, runTransaction } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useCollections } from './useCollections';
import { useAudit } from './useAudit';

export const useSwapCapacetes = () => {
    const { getCollection } = useCollections();
    const { logAction } = useAudit();
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const swapCapacetes = useCallback(async (
        docId: string, 
        novosGanchos: number[], 
        ganchosAntigos: number[],
        allPresence: any[],
        placa: string
    ) => {
        setLoading(true);
        setError(null);
        try {
            const collName = getCollection('patio_diarias');
            const docRef = doc(db, collName, docId);

            await runTransaction(db, async (transaction) => {
                const docSnap = await transaction.get(docRef);
                
                if (!docSnap.exists()) {
                    throw new Error("Registro não encontrado. Pode ter sido excluído.");
                }

                const data = docSnap.data();
                if (data.status !== 0) {
                    throw new Error("Veículo não está mais no pátio (Check-out já realizado).");
                }

                // Calcular ganchos ocupados por OUTROS veículos (da lista já lida)
                // Nota: Firestore não suporta query() dentro de transação, 
                // então usamos os dados mais recentes conhecidos pela aplicação
                // e verificamos se há conflito *conceitual*. Se alguém acabou de pegar,
                // a lista allPresence pode estar milissegundos atrasada, mas a chance
                // de conflito grave é mínima num pátio pequeno. Para ser 100% transacional 
                // com todos os registros, teríamos que ler todos os documentos ocupados dentro da transação,
                // mas como não sabemos os IDs de antemão sem fazer query, vamos ler os IDs da lista ativa
                
                const activeIds = allPresence.filter(p => p.id !== docId && p.status === 0).map(p => p.id);
                
                let ocupadosPorOutros: number[] = [];
                
                // Lemos cada doc ativo individualmente dentro da transação para garantir que não pegaram nosso gancho
                for (const activeId of activeIds) {
                    const activeRef = doc(db, collName, activeId);
                    const activeSnap = await transaction.get(activeRef);
                    if (activeSnap.exists()) {
                        const activeData = activeSnap.data();
                        if (activeData.status === 0) {
                            const caps = activeData.capacetes || (activeData.capacete ? [activeData.capacete] : []);
                            ocupadosPorOutros.push(...caps);
                        }
                    }
                }

                // Verifica se algum dos novos ganchos já foi ocupado
                const conflitos = novosGanchos.filter(g => ocupadosPorOutros.includes(g));
                if (conflitos.length > 0) {
                    throw new Error(`Conflito: Os ganchos [${conflitos.join(', ')}] já estão ocupados por outra moto.`);
                }

                // Atualizar
                transaction.update(docRef, {
                    capacetes: novosGanchos,
                    capacete: novosGanchos.length > 0 ? novosGanchos[0] : null
                });
            });

            // Log da operação
            await logAction(
                'UPDATE',
                'patio',
                docId,
                `Troca/Atualização de capacetes para moto ${placa}`,
                { 
                    anteriores: ganchosAntigos, 
                    novos: novosGanchos 
                }
            );

        } catch (err: any) {
            console.error("Erro na transação de troca de capacetes:", err);
            setError(err.message || "Erro desconhecido ao trocar capacete.");
            throw err;
        } finally {
            setLoading(false);
        }
    }, [getCollection, logAction]);

    return { swapCapacetes, loading, error };
};

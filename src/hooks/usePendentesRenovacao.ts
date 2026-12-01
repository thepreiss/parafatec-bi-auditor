import { useState, useEffect } from 'react';
import { collection, query, where, onSnapshot, doc, updateDoc, runTransaction } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useCollections } from './useCollections';
import type { PendenteRenovacao, Payment } from '../types';

export const usePendentesRenovacao = () => {
    const [pendentes, setPendentes] = useState<PendenteRenovacao[]>([]);
    const [loading, setLoading] = useState(true);
    const { getCollection } = useCollections();

    useEffect(() => {
        const collName = getCollection('pendentes_renovacao');
        const q = query(collection(db, collName), where('status', '==', 'pendente'));
        
        const unsubscribe = onSnapshot(q, (snapshot) => {
            const data = snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            })) as PendenteRenovacao[];
            
            // Ordenar por mais antigo primeiro (FIFO)
            data.sort((a, b) => a.criadoEm - b.criadoEm);
            
            setPendentes(data);
            setLoading(false);
        }, (error) => {
            console.error("Erro ao escutar pendentes:", error);
            setLoading(false);
        });

        return () => unsubscribe();
    }, [getCollection]);

    const confirmarRenovacao = async (
        pendenteId: string, 
        mensalistaId: string, 
        valor: number, 
        userEmail: string
    ) => {
        const pendentesColl = getCollection('pendentes_renovacao');
        const mensalistasColl = getCollection('mensalistas');
        
        const pendenteRef = doc(db, pendentesColl, pendenteId);
        const mensalistaRef = doc(db, mensalistasColl, mensalistaId);
        const pagamentosRef = collection(db, `${mensalistasColl}/${mensalistaId}/pagamentos`);

        try {
            await runTransaction(db, async (transaction) => {
                const mensalistaDoc = await transaction.get(mensalistaRef);
                if (!mensalistaDoc.exists()) throw new Error("Mensalista não encontrado");
                
                const mData = mensalistaDoc.data();
                
                // Lógica de Vencimento
                const dataPagamentoObj = new Date();
                let nextVencObj = new Date();
                
                if (mData.proximoVencimento) {
                    const [d, m, a] = mData.proximoVencimento.split('/');
                    const currentVenc = new Date(parseInt(a), parseInt(m) - 1, parseInt(d));
                    
                    if (currentVenc >= dataPagamentoObj) {
                        nextVencObj = currentVenc;
                    }
                }
                
                // Adiciona 1 mês mantendo o dia
                nextVencObj.setMonth(nextVencObj.getMonth() + 1);
                
                const formatDDMMYYYY = (date: Date) => {
                    return `${date.getDate().toString().padStart(2, '0')}/${(date.getMonth() + 1).toString().padStart(2, '0')}/${date.getFullYear()}`;
                };

                const dataPagamentoStr = formatDDMMYYYY(dataPagamentoObj);
                const nextVencStr = formatDDMMYYYY(nextVencObj);

                // 1. Atualizar o documento pendente
                transaction.update(pendenteRef, {
                    status: 'confirmado',
                    dataConfirmacao: Date.now(),
                    confirmadoPor: userEmail
                });

                // 2. Atualizar o Mensalista
                transaction.update(mensalistaRef, {
                    statusPagamento: 0,
                    ultimaDataPagamento: dataPagamentoStr,
                    ultimoValorPago: valor,
                    proximoVencimento: nextVencStr
                });

                // 3. Criar registro de pagamento (PIX = 2)
                const newPaymentRef = doc(pagamentosRef);
                const paymentData: Omit<Payment, 'id'> = {
                    mensalistaId,
                    valorPago: valor,
                    dataPagamento: dataPagamentoStr,
                    dataVencimento: mData.proximoVencimento || dataPagamentoStr,
                    mesReferencia: dataPagamentoObj.getMonth() + 1,
                    anoReferencia: dataPagamentoObj.getFullYear(),
                    formaPagamento: 2, // PIX
                    observacoes: 'Renovação via PIX (App do Cliente)',
                    registradoPor: userEmail,
                    timestamp: Date.now()
                };
                transaction.set(newPaymentRef, paymentData);
            });
            
            return { success: true };
        } catch (error) {
            console.error("Erro na transação de confirmação:", error);
            throw error;
        }
    };

    const cancelarRenovacao = async (pendenteId: string, userEmail: string) => {
        const collName = getCollection('pendentes_renovacao');
        const ref = doc(db, collName, pendenteId);
        await updateDoc(ref, {
            status: 'cancelado',
            dataConfirmacao: Date.now(),
            confirmadoPor: userEmail
        });
    };

    return { pendentes, loading, confirmarRenovacao, cancelarRenovacao };
};

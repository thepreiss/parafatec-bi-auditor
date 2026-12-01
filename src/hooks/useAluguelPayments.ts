import { useState, useEffect } from 'react';
import { collection, onSnapshot, getDocs } from 'firebase/firestore';
import { db } from '../lib/firebase';
import type { AluguelPayment } from '../types';
import { useCollections } from './useCollections';
import { useAuth } from './useAuth';

export const useAluguelPayments = () => {
    const [payments, setPayments] = useState<AluguelPayment[]>([]);
    const [loading, setLoading] = useState(true);
    const { getCollection } = useCollections();
    const { user } = useAuth();

    useEffect(() => {
        if (!user) {
            setLoading(false);
            return;
        }
        
        let isMounted = true;
        const collName = getCollection('alugueis');
        
        const unsubscribe = onSnapshot(collection(db, collName), async (alugueisSnapshot) => {
            try {
                const allPayments: AluguelPayment[] = [];
                const mDocs = alugueisSnapshot.docs;
                
                const paymentPromises = mDocs.map(async (mDoc) => {
                    const paymentsColl = collection(db, collName, mDoc.id, 'pagamentos');
                    const paySnapshot = await getDocs(paymentsColl);
                    
                    return paySnapshot.docs.map(doc => {
                        const dataObj = doc.data() as any;
                        return {
                            id: `${mDoc.id}_${doc.id}`,
                            docId: doc.id,
                            ...dataObj,
                            aluguelId: mDoc.id,
                            aluguelContratante: (mDoc.data() as any).contratante || 'Aluguel',
                            valorPago: dataObj.valorPago ?? dataObj.valor ?? 0,
                            mesReferencia: Number(dataObj.mesReferencia || 0),
                            anoReferencia: Number(dataObj.anoReferencia || 0),
                            formaPagamento: Number(dataObj.formaPagamento || 1),
                            dataPagamento: dataObj.dataPagamento || '',
                            dataVencimento: dataObj.dataVencimento || '',
                            observacoes: dataObj.observacoes || ''
                        } as AluguelPayment;
                    });
                });

                const results = await Promise.all(paymentPromises);
                results.forEach(list => allPayments.push(...list));

                allPayments.sort((a, b) => {
                    return (b.timestamp || 0) - (a.timestamp || 0);
                });

                if (isMounted) {
                    setPayments(allPayments);
                    setLoading(false);
                }
            } catch (err) {
                console.error("Alugueis Payments Error:", err);
                if (isMounted) setLoading(false);
            }
        });

        return () => {
            isMounted = false;
            unsubscribe();
        };
    }, [getCollection, user]);

    return { payments, loading };
};

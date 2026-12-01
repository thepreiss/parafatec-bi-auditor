import { useState, useEffect } from 'react';
import { collection, onSnapshot, getDocs } from 'firebase/firestore';
import { db } from '../lib/firebase';
import type { Payment } from '../types';
import { useCollections } from './useCollections';
import { useAuth } from './useAuth';

export const usePayments = () => {
    const [payments, setPayments] = useState<Payment[]>([]);
    const [loading, setLoading] = useState(true);
    const { getCollection } = useCollections();
    const { user } = useAuth();

    useEffect(() => {
        if (!user) {
            setLoading(false);
            return;
        }
        
        let isMounted = true;
        const collName = getCollection('mensalistas');
        
        // Strategy: Efficient aggregation with cache support.
        // Even without Collection Group Index, we fetch all at once and rely on Firestore's internal cache (Persistence).
        const unsubscribe = onSnapshot(collection(db, collName), async (mensalistasSnapshot) => {
            try {
                // If snap is from cache, it's instant. If from server, it waits.
                const allPayments: Payment[] = [];
                const mDocs = mensalistasSnapshot.docs;
                
                // Use a controlled concurrency or simple Promise.all for all docs
                // To avoid "missing data" feel, we fetch everything every time the mensalista list changes.
                const paymentPromises = mDocs.map(async (mDoc) => {
                    const paymentsColl = collection(db, collName, mDoc.id, 'pagamentos');
                    // Fetch all payments for this mensalista. (Removing server-side orderBy to show records without timestamp)
                    const paySnapshot = await getDocs(paymentsColl);
                    
                    return paySnapshot.docs.map(doc => {
                        const dataObj = doc.data() as any;
                        return {
                            // Ensure global uniqueness by combining parent ID with document ID
                            id: `${mDoc.id}_${doc.id}`,
                            docId: doc.id,
                            ...dataObj,
                            mensalistaId: mDoc.id,
                            mensalistaNome: (mDoc.data() as any).nome || 'Mensalista',
                            mensalistaStatus: (mDoc.data() as any).status || '',
                            valorPago: dataObj.valorPago ?? dataObj.valor ?? 0,
                            mesReferencia: Number(dataObj.mesReferencia || 0),
                            anoReferencia: Number(dataObj.anoReferencia || 0),
                            formaPagamento: Number(dataObj.formaPagamento || 1),
                            dataPagamento: dataObj.dataPagamento || '',
                            dataVencimento: dataObj.dataVencimento || '',
                            observacoes: dataObj.observacoes || ''
                        } as Payment;
                    });
                });

                const results = await Promise.all(paymentPromises);
                results.forEach(list => allPayments.push(...list));

                // Sort and Update
                allPayments.sort((a, b) => {
                    const nameA = (a.mensalistaNome || '').toLowerCase();
                    const nameB = (b.mensalistaNome || '').toLowerCase();
                    if (nameA < nameB) return -1;
                    if (nameA > nameB) return 1;
                    return (b.timestamp || 0) - (a.timestamp || 0);
                });

                if (isMounted) {
                    setPayments(allPayments);
                    setLoading(false);
                }
            } catch (err) {
                console.error("Aggregation Error:", err);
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

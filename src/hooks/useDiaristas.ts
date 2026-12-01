import { useState, useEffect } from 'react';
import { collection, query, where, onSnapshot } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useCollections } from './useCollections';
import { useAuth } from './useAuth';

export const useDiaristas = () => {
    const [diaristas, setDiaristas] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const { getCollection } = useCollections();
    const { user } = useAuth();

    useEffect(() => {
        if (!user) {
            setLoading(false);
            return;
        }

        const collName = getCollection('patio_diarias');
        // Fetch all completed stayouts (status=1) and filter paid client-side
        // to support both `isPago` (current) and legacy `pago` field
        const q = query(
            collection(db, collName),
            where('status', '==', 1)
        );

        const unsubscribe = onSnapshot(q, (snapshot) => {
            const docs = snapshot.docs
                .filter(doc => {
                    const d = doc.data() as any;
                    // Accept both current (isPago) and legacy (pago) paid fields
                    // Exclude mensalista entries
                    return (d.isPago === true || d.pago === true) && !d.isMensalista;
                })
                .map(doc => ({
                    id: doc.id,
                    ...doc.data(),
                    valorPago: (doc.data() as any).valorCobrado || 0,
                    // Diarista dates are in timestamps, but let's derive a display date if needed
                    dataPagamento: (doc.data() as any).saidaTimestamp 
                        ? new Date((doc.data() as any).saidaTimestamp).toLocaleDateString('pt-BR') 
                        : ''
                }));
            setDiaristas(docs);
            setLoading(false);
        }, (err) => {
            console.error("useDiaristas Hook Error:", err);
            setLoading(false);
        });

        return unsubscribe;
    }, [getCollection, user]);

    return { diaristas, loading };
};

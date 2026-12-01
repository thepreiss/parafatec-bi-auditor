import { useState, useEffect, useMemo } from 'react';
import { collection, query, orderBy, onSnapshot } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useCollections } from './useCollections';
import { useAuth } from './useAuth';
import { calculateStatus } from '../lib/dateUtils';
import type { Aluguel } from '../types';

export const useAlugueis = () => {
    const { getCollection } = useCollections();
    const { user } = useAuth();
    const [rawAlugueis, setRawAlugueis] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (!user) {
            setLoading(false);
            return;
        }

        const collName = getCollection('alugueis');
        const q = query(collection(db, collName), orderBy('contratante', 'asc'));
        
        const unsubscribe = onSnapshot(q, (snapshot) => {
            const docs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
            setRawAlugueis(docs);
            setLoading(false);
        }, (err) => {
            console.error("Alugueis Hook Error:", err);
            setLoading(false);
        });

        return unsubscribe;
    }, [getCollection, user]);

    const alugueis = useMemo(() => {
        return rawAlugueis.map(d => {
            const statusPagamento = calculateStatus(d.proximoVencimento, d.ultimaDataPagamento || '');
            
            return {
                ...d,
                contratante: d.contratante || 'Sem Nome',
                statusPagamento
            } as Aluguel;
        });
    }, [rawAlugueis]);

    const activeAlugueis = useMemo(() => alugueis.filter(a => a.status === 1), [alugueis]);

    return { alugueis, activeAlugueis, loading };
};

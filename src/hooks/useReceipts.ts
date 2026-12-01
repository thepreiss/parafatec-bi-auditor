import { useState, useEffect, useCallback } from 'react';
import { collection, query, orderBy, onSnapshot, addDoc, updateDoc, doc, getDocs, where, limit } from 'firebase/firestore';
import { db } from '../lib/firebase';
import type { Recibo } from '../types';
import { useCollections } from './useCollections';
import { useAuth } from './useAuth';

export const useReceipts = () => {
    const [recibos, setRecibos] = useState<Recibo[]>([]);
    const [loading, setLoading] = useState(true);
    const { getCollection } = useCollections();
    const { user } = useAuth();

    useEffect(() => {
        if (!user) { setLoading(false); return; }

        const collName = getCollection('recibos');
        const q = query(collection(db, collName), orderBy('emitidoEm', 'desc'));

        const unsub = onSnapshot(q, (snap) => {
            setRecibos(snap.docs.map(d => ({ id: d.id, ...d.data() } as Recibo)));
            setLoading(false);
        }, (err) => {
            console.error('useReceipts error:', err);
            setLoading(false);
        });

        return () => unsub();
    }, [getCollection, user]);

    /**
     * Returns next receipt number for the given year in format YYYY-NNNN
     */
    const getNextNumber = useCallback(async (year: number): Promise<string> => {
        const collName = getCollection('recibos');
        const prefix = `${year}-`;
        const snap = await getDocs(
            query(
                collection(db, collName),
                where('numero', '>=', prefix),
                where('numero', '<', `${year + 1}-`),
                orderBy('numero', 'desc'),
                limit(1)
            )
        );
        if (snap.empty) return `${year}-0001`;
        const lastNum = snap.docs[0].data().numero as string;
        const seq = parseInt(lastNum.split('-')[1] || '0') + 1;
        return `${year}-${String(seq).padStart(4, '0')}`;
    }, [getCollection]);

    const createRecibo = useCallback(async (data: Omit<Recibo, 'id'>): Promise<string> => {
        const collName = getCollection('recibos');
        const docRef = await addDoc(collection(db, collName), data);
        return docRef.id;
    }, [getCollection]);

    const cancelRecibo = useCallback(async (id: string): Promise<void> => {
        const collName = getCollection('recibos');
        await updateDoc(doc(db, collName, id), { cancelado: true });
    }, [getCollection]);

    return { recibos, loading, getNextNumber, createRecibo, cancelRecibo };
};

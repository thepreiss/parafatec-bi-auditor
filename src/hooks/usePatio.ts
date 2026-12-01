import { useState, useEffect } from 'react';
import { collection, query, where, onSnapshot } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useCollections } from './useCollections';
import { useAuth } from './useAuth';

export const usePatio = () => {
    const [presence, setPresence] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const { getCollection } = useCollections();
    const { user } = useAuth();

    useEffect(() => {
        if (!user) {
            setLoading(false);
            return;
        }

        const collName = getCollection('patio_diarias');
        // Status 0 means currently in the courtyard
        const q = query(
            collection(db, collName),
            where('status', '==', 0)
        );

        const unsubscribe = onSnapshot(q, (snapshot) => {
            const docs = snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            } as any));
            // Sort by entry time (most recent first)
            const sorted = [...docs].sort((a, b) => (b.entradaTimestamp as number || 0) - (a.entradaTimestamp as number || 0));
            setPresence(sorted);
            setLoading(false);
        }, (err) => {
            console.error("usePatio Hook Error:", err);
            setLoading(false);
        });

        return unsubscribe;
    }, [getCollection, user]);

    return { presence, loading };
};

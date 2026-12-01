import { useState, useEffect } from 'react';
import { collection, query, orderBy, onSnapshot } from 'firebase/firestore';
import { db } from '../lib/firebase';
import type { Recurrence } from '../types';
import { useCollections } from './useCollections';
import { useAuth } from './useAuth';

export const useRecurrences = () => {
    const [recurrences, setRecurrences] = useState<Recurrence[]>([]);
    const [loading, setLoading] = useState(true);
    const { getCollection } = useCollections();
    const { user } = useAuth();

    useEffect(() => {
        if (!user) {
            setLoading(false);
            return;
        }
        
        let isMounted = true;
        const collName = getCollection('recorrencias');
        const q = query(collection(db, collName), orderBy('createdAt', 'desc'));

        const unsubscribe = onSnapshot(q, (snapshot) => {
            const list = snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            } as Recurrence));
            
            if (isMounted) {
                setRecurrences(list);
                setLoading(false);
            }
        }, (err) => {
            console.error("Recurrences query error:", err);
            if (isMounted) setLoading(false);
        });

        return () => {
            isMounted = false;
            unsubscribe();
        };
    }, [getCollection, user]);

    return { recurrences, loading };
};

import { useState, useEffect } from 'react';
import { collection, query, onSnapshot, orderBy } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useCollections } from './useCollections';
import type { Notice } from '../types';

export const useNotices = () => {
    const { getCollection } = useCollections();
    const [notices, setNotices] = useState<Notice[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const collName = getCollection('patio_avisos');
        const q = query(collection(db, collName), orderBy('timestamp', 'desc'));

        const unsubscribe = onSnapshot(q, (snap) => {
            const list = snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Notice));
            setNotices(list);
            setLoading(false);
        }, (err) => {
            console.error("Notices listener error:", err);
            setLoading(false);
        });

        return () => unsubscribe();
    }, [getCollection]);

    return { notices, loading };
};

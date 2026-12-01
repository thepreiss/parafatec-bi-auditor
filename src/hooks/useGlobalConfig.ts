import { useState, useEffect } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useCollections } from './useCollections';
import type { GlobalConfig } from '../types';

export const useGlobalConfig = () => {
    const { getCollection } = useCollections();
    const [config, setConfig] = useState<GlobalConfig | null>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const collName = getCollection('configuracoes');
        // We Use 'global' as the document ID for general parking info
        const docRef = doc(db, collName, 'global');

        const unsubscribe = onSnapshot(docRef, (snap) => {
            if (snap.exists()) {
                setConfig({ id: snap.id, ...snap.data() } as GlobalConfig);
            } else {
                setConfig(null);
            }
            setLoading(false);
        }, (err) => {
            console.error("Global config listener error:", err);
            setLoading(false);
        });

        return () => unsubscribe();
    }, [getCollection]);

    return { config, loading };
};

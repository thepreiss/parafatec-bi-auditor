import { useState, useEffect } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useCollections } from './useCollections';
import { useAuth } from './useAuth';
import type { PrecoConfig } from '../types';

export const useConfigs = () => {
    const { getCollection } = useCollections();
    const { user } = useAuth();
    const [config, setConfig] = useState<PrecoConfig | null>(null);
    const [globalConfig, setGlobalConfig] = useState<any>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (!user) {
            setLoading(false);
            return;
        }

        const collName = getCollection('configuracoes');
        const docRef = doc(db, collName, 'tabela_atual');
        const globalRef = doc(db, collName, 'global');
        
        const unsubConfig = onSnapshot(docRef, (snap) => {
            if (snap.exists()) {
                setConfig({ id: snap.id, ...snap.data() } as PrecoConfig);
            }
        });

        const unsubGlobal = onSnapshot(globalRef, (snap) => {
            if (snap.exists()) {
                setGlobalConfig(snap.data());
            }
            setLoading(false);
        });

        return () => {
            unsubConfig();
            unsubGlobal();
        };
    }, [getCollection, user]);

    // periodo: 1=Manhã, 2=Tarde, 3=Noite
    const getPrice = (tipo: number, periodo: number): number => {
        if (!config) return 0;

        const isNoturno = periodo === 3;
        
        if (tipo === 2) { // Carro
            return (isNoturno ? config.carroNoturno : config.carroDiurno) || 0;
        } else if (tipo === 1) { // Moto
            return (isNoturno ? config.motoNoturno : config.motoDiurno) || 0;
        }
        
        return 0;
    };

    return { config, globalConfig, loading, getPrice };
};

import { useState, useEffect, useMemo } from 'react';
import { 
    collection, 
    query, 
    where, 
    onSnapshot, 
    doc, 
    deleteDoc, 
    updateDoc,
    serverTimestamp 
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useCollections } from './useCollections';
import { useMensalistas } from './useMensalistas';
import { useAudit } from './useAudit';
import type { PendingRegistration } from '../types';

export const useAutoRegistration = () => {
    const { getCollection } = useCollections();
    const { mensalistas, loading: loadingMensalistas } = useMensalistas();
    const { logAction } = useAudit();
    const [pendingTokens, setPendingTokens] = useState<PendingRegistration[]>([]);
    const [loadingTokens, setLoadingTokens] = useState(true);

    // 1. Listen to Pending Tokens (concluido == false)
    useEffect(() => {
        const collName = getCollection('pendentes_registro');
        const q = query(collection(db, collName), where('concluido', '==', false));

        const unsubscribe = onSnapshot(q, (snapshot) => {
            const docs = snapshot.docs.map(doc => ({ 
                id: doc.id, 
                ...doc.data() 
            } as PendingRegistration));
            setPendingTokens(docs);
            setLoadingTokens(false);
        }, (err) => {
            console.error("AutoReg Hook Error:", err);
            setLoadingTokens(false);
        });

        return unsubscribe;
    }, [getCollection]);

    // 2. Derive Completed Unpaid Mensalistas (statusPagamento == 2)
    // Filter mensalistas that have been created via auto-registration but not yet paid
    const completedUnpaid = useMemo(() => {
        return mensalistas.filter(m => m.statusPagamento === 2 && m.autoCadastro === true);
    }, [mensalistas]);

    // 3. Actions
    const cancelToken = async (tokenId: string) => {
        const collName = getCollection('pendentes_registro');
        await deleteDoc(doc(db, collName, tokenId));
        
        await logAction(
            'DELETE',
            'configuracao', // Using configuracao as category for tokens or similar
            tokenId,
            `Token de auto-atendimento cancelado via dashboard: ${tokenId}`
        );
    };

    const markAsConcludedManually = async (tokenId: string) => {
        const collName = getCollection('pendentes_registro');
        await updateDoc(doc(db, collName, tokenId), {
            concluido: true,
            concluidoEm: serverTimestamp(),
            manual: true
        });

        await logAction(
            'UPDATE',
            'configuracao',
            tokenId,
            `Token de auto-atendimento marcado como concluído manualmente: ${tokenId}`
        );
    };

    return {
        pendingTokens,
        completedUnpaid,
        loading: loadingTokens || loadingMensalistas,
        cancelToken,
        markAsConcludedManually
    };
};

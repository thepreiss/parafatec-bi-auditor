import { useCallback, useState, useEffect } from 'react';
import { collection, addDoc, query, orderBy, limit, onSnapshot } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useCollections } from './useCollections';
import { useAuth } from './useAuth';

export interface AuditLog {
    id?: string;
    timestamp: number;
    app: 'admin' | 'mobile' | 'pos';
    usuarioEmail: string;
    acao: 'CREATE' | 'UPDATE' | 'DELETE' | 'LOGIN' | 'LOGIN_FAIL';
    entidade: 'pagamento' | 'mensalista' | 'despesa' | 'configuracao' | 'auth' | 'aviso' | 'patio' | 'relatorio' | 'aluguel' | 'pagamento_aluguel';
    entidadeId: string;
    resumo: string;
    detalhes?: string;
    userAgent?: string;
    timezone?: string;
}

export const useAudit = () => {
    const { getCollection } = useCollections();
    const { user } = useAuth();
    const [logs, setLogs] = useState<AuditLog[]>([]);
    const [loading, setLoading] = useState(true);

    const logAction = useCallback(async (
        acao: AuditLog['acao'],
        entidade: AuditLog['entidade'],
        entidadeId: string,
        resumo: string,
        detalhes?: any,
        overrideEmail?: string // For login fails where user is null
    ) => {
        const email = overrideEmail || user?.email;
        if (!email) return;

        try {
            const auditColl = getCollection('auditoria');
            
            const newLog: any = {
                timestamp: Date.now(),
                app: 'admin',
                usuarioEmail: email,
                acao,
                entidade,
                entidadeId,
                resumo,
                userAgent: navigator.userAgent,
                timezone: Intl.DateTimeFormat().resolvedOptions().timeZone
            };

            if (detalhes) {
                newLog.detalhes = typeof detalhes === 'string' ? detalhes : JSON.stringify(detalhes);
            }

            await addDoc(collection(db, auditColl), newLog);
        } catch (err) {
            console.error("Audit Logging Error:", err);
        }
    }, [user, getCollection]);

    // Hook version to fetch logs (used in the Audit Report page)
    useEffect(() => {
        if (!user) {
            setLoading(false);
            return;
        }

        const auditColl = getCollection('auditoria');
        const q = query(collection(db, auditColl), orderBy('timestamp', 'desc'), limit(100));

        const unsubscribe = onSnapshot(q, (snapshot) => {
            const data = snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            } as AuditLog));
            setLogs(data);
            setLoading(false);
        }, (err) => {
            console.error("Fetch Audit Logs Error:", err);
            setLoading(false);
        });

        return () => unsubscribe();
    }, [getCollection, user]);

    return { logAction, logs, loading };
};

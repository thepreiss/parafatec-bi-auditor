import { useCallback, useMemo } from 'react';
import { useAuth } from './useAuth';

export const useCollections = () => {
    const { user } = useAuth();
    
    // Dev/Test accounts that should use demo data
    const demoEmails = useMemo(() => ['a@a.com', 'demo-google@example.com', 'demo@example.com'], []);
    
    const isDemo = useMemo(() => {
        const email = user?.email?.toLowerCase();
        const demoList = demoEmails.map(e => e.toLowerCase());
        const result = !!(email && demoList.includes(email));
        return result;
    }, [user?.email, demoEmails]);
    
    const getCollection = useCallback((baseName: string) => {
        const resolved = isDemo ? `${baseName}_demo` : baseName;
        // console.log(`[Collections] Resolve ${baseName} -> ${resolved}`);
        return resolved;
    }, [isDemo]);

    return { getCollection, isDemo };
};

import { useState, useEffect } from 'react';
import { collection, query, orderBy, onSnapshot, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import type { Expense } from '../types';
import { useCollections } from './useCollections';
import { useAuth } from './useAuth';

export const useExpenses = (month?: number, year?: number) => {
    const [expenses, setExpenses] = useState<Expense[]>([]);
    const [loading, setLoading] = useState(true);
    const { getCollection } = useCollections();
    const { user } = useAuth();

    useEffect(() => {
        if (!user) {
            setLoading(false);
            return;
        }
        
        let isMounted = true;
        const collName = getCollection('despesas');
        
        const constraints: any[] = [orderBy('dueDate', 'desc')];
        if (month) constraints.push(where('referenceMonth', '==', month));
        if (year) constraints.push(where('referenceYear', '==', year));

        const q = query(collection(db, collName), ...constraints);

        const unsubscribe = onSnapshot(q, (snapshot) => {
            const list = snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            } as Expense));
            
            if (isMounted) {
                setExpenses(list);
                setLoading(false);
            }
        }, (err) => {
            console.error("Expenses query error:", err);
            if (isMounted) setLoading(false);
        });

        return () => {
            isMounted = false;
            unsubscribe();
        };
    }, [getCollection, user, month, year]);

    return { expenses, loading };
};

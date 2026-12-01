import { db, auth } from '../lib/firebase';
import { 
    collection, 
    addDoc, 
    query, 
    where, 
    getDocs 
} from 'firebase/firestore';

export type FeedbackType = 'problema' | 'melhoria' | 'novo_recurso';
export type FeedbackStatus = 0 | 1 | 2; // 0: Aberto, 1: Sendo verificado, 2: Resolvido

export interface Feedback {
    id?: string;
    app: 'migration' | 'client';
    userId: string;
    userName: string;
    tipo: FeedbackType;
    titulo: string;
    descricao: string;
    status: FeedbackStatus;
    adminFeedback?: string;
    timestamp: number;
}

// Logic to determine collection name based on current user
const getCollectionName = () => {
    const user = auth.currentUser;
    if (!user) return 'feedbacks';
    const email = user.email?.toLowerCase();
    const isDemo = email === 'demo@example.com' || email === 'a@a.com' || email === 'demo-google@example.com';
    return isDemo ? 'feedbacks_demo' : 'feedbacks';
};

export const FeedbackService = {
    /**
     * Envia um novo feedback ou reporte de problema.
     */
    async sendFeedback(feedback: Omit<Feedback, 'id' | 'status' | 'timestamp'>): Promise<string> {
        const docRef = await addDoc(collection(db, getCollectionName()), {
            ...feedback,
            status: 0,
            timestamp: Date.now()
        });
        return docRef.id;
    },

    /**
     * Recupera todos os feedbacks de um usuário específico.
     */
    async getUserFeedbacks(userId: string): Promise<Feedback[]> {
        const q = query(
            collection(db, getCollectionName()),
            where('userId', '==', userId)
        );
        const querySnapshot = await getDocs(q);
        const results = querySnapshot.docs.map(doc => ({
            id: doc.id,
            ...doc.data()
        } as Feedback));
        
        return results.sort((a, b) => b.timestamp - a.timestamp);
    },

    /**
     * Recupera todos os feedbacks enviados pelo App do Cliente (visão do gestor).
     */
    async getAllClientFeedbacks(): Promise<Feedback[]> {
        const q = query(
            collection(db, getCollectionName()),
            where('app', '==', 'client')
        );
        const querySnapshot = await getDocs(q);
        const results = querySnapshot.docs.map(doc => ({
            id: doc.id,
            ...doc.data()
        } as Feedback));
        
        return results.sort((a, b) => b.timestamp - a.timestamp);
    }
};

import { 
    collection, 
    getDocs, 
    addDoc, 
    updateDoc, 
    doc, 
    query, 
    orderBy, 
    where,
    getDoc
} from 'firebase/firestore';
import { db } from '../lib/firebase';

export interface Contrato {
    id: string;
    titulo: string;
    conteudo: string;
    versao: number;
    ativo: boolean;
    createdAt: number;
}

export interface AceiteContrato {
    id?: string;
    contratoId: string;
    versaoContrato: number;
    aceitoEm: string;
    assinaturaBase64: string;
    ipAddress?: string;
    userAgent?: string;
}

export class ContractService {
    
    private static getCollectionName(isDemo?: boolean) {
        if (isDemo !== undefined) return isDemo ? 'contratos_demo' : 'contratos';
        return import.meta.env.DEV ? 'contratos_demo' : 'contratos';
    }

    private static getMensalistasCollection(isDemo?: boolean) {
        if (isDemo !== undefined) return isDemo ? 'mensalistas_demo' : 'mensalistas';
        return import.meta.env.DEV ? 'mensalistas_demo' : 'mensalistas';
    }

    /**
     * Retorna todos os contratos, ordenados pela versão (decrescente).
     */
    static async getAllContracts(isDemo?: boolean): Promise<Contrato[]> {
        const q = query(collection(db, this.getCollectionName(isDemo)), orderBy('versao', 'desc'));
        const querySnapshot = await getDocs(q);
        
        const contratos: Contrato[] = [];
        querySnapshot.forEach((doc) => {
            contratos.push({
                id: doc.id,
                ...doc.data()
            } as Contrato);
        });
        
        return contratos;
    }

    /**
     * Retorna o contrato ativo atual.
     */
    static async getActiveContract(isDemo?: boolean): Promise<Contrato | null> {
        const q = query(
            collection(db, this.getCollectionName(isDemo)), 
            where('ativo', '==', true)
        );
        const querySnapshot = await getDocs(q);
        
        if (!querySnapshot.empty) {
            const doc = querySnapshot.docs[0];
            return {
                id: doc.id,
                ...doc.data()
            } as Contrato;
        }
        
        return null;
    }

    /**
     * Cria uma nova versão de contrato e inativa a anterior.
     */
    static async createNewContract(titulo: string, conteudo: string, isDemo?: boolean): Promise<Contrato> {
        // 1. Busca todos para descobrir a última versão e inativá-los
        const contratos = await this.getAllContracts(isDemo);
        
        let proximaVersao = 1;
        if (contratos.length > 0) {
            proximaVersao = contratos[0].versao + 1;
            
            // Inativa todos os contratos ativos atuais
            const ativos = contratos.filter(c => c.ativo);
            for (const c of ativos) {
                await updateDoc(doc(db, this.getCollectionName(isDemo), c.id), { ativo: false });
            }
        }

        // 2. Cria o novo contrato
        const novoContrato = {
            titulo,
            conteudo,
            versao: proximaVersao,
            ativo: true,
            createdAt: Date.now()
        };

        const docRef = await addDoc(collection(db, this.getCollectionName(isDemo)), novoContrato);

        return {
            id: docRef.id,
            ...novoContrato
        };
    }

    /**
     * Retorna um contrato específico pelo ID.
     */
    static async getContractById(id: string, isDemo?: boolean): Promise<Contrato | null> {
        const docRef = doc(db, this.getCollectionName(isDemo), id);
        const snap = await getDoc(docRef);
        if (snap.exists()) {
            return {
                id: snap.id,
                ...snap.data()
            } as Contrato;
        }
        return null;
    }

    /**
     * Retorna todos os contratos que o usuário já assinou.
     */
    static async getUserAcceptedContracts(mensalistaId: string, isDemo?: boolean): Promise<AceiteContrato[]> {
        const aceitesRef = collection(db, `${this.getMensalistasCollection(isDemo)}/${mensalistaId}/aceites_contrato`);
        const querySnapshot = await getDocs(aceitesRef);
        
        const aceites: AceiteContrato[] = [];
        querySnapshot.forEach((doc) => {
            aceites.push({
                id: doc.id,
                ...doc.data()
            } as AceiteContrato);
        });
        
        return aceites;
    }
}

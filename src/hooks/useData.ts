import { usePayments } from './usePayments';
import { useDiaristas } from './useDiaristas';
import { useMensalistas } from './useMensalistas';
import { useAluguelPayments } from './useAluguelPayments';
import { getDueDate, getDaysFromNow } from '../lib/dateUtils';

export const useData = () => {
    const { mensalistas, loading: loadingM } = useMensalistas();
    const { payments, loading: loadingP } = usePayments();
    const { diaristas, loading: loadingD } = useDiaristas();
    const { payments: aluguelPayments, loading: loadingA } = useAluguelPayments();

    const vencidos: any[] = [];
    const vencendoHoje: any[] = [];
    const vencendo3Dias: any[] = [];
    const vencendo7Dias: any[] = [];

    mensalistas.forEach((m: any) => {
        if (m.status === 'inativo' || m.status === 'isento' || m.status === 'removido') return;
        
        const dueDate = m.proximoVencimento || getDueDate(m.ultimaDataPagamento || '');
        m.dueDate = dueDate;
        
        const daysTo = getDaysFromNow(dueDate);

        if (daysTo !== null) {
            if (daysTo < 0) vencidos.push(m);
            else if (daysTo === 0) vencendoHoje.push(m);
            else if (daysTo >= 1 && daysTo <= 3) vencendo3Dias.push(m);
            else if (daysTo >= 4 && daysTo <= 7) vencendo7Dias.push(m);
        }
    });

    const mensalistasCount = mensalistas.length;

    const recentMensalistaPayments = payments.map(p => ({
        id: p.id,
        mensalistaId: p.mensalistaId,
        nome: p.mensalistaNome || 'N/A',
        valor: p.valorPago || 0,
        data: p.dataPagamento,
        timestamp: p.timestamp || 0,
        metodo: p.formaPagamento,
        tipo: 'mensalista',
        referencia: `${String(p.mesReferencia).padStart(2, '0')}/${p.anoReferencia}`
    }));

    const recentDiaristaPayments = diaristas.filter(d => d.saidaTimestamp).map(d => {
        const date = new Date(d.saidaTimestamp);
        return {
            id: d.id,
            nome: d.nome || d.placa || 'Diarista',
            valor: d.valorCobrado || 0,
            data: date.toLocaleDateString('pt-BR'),
            timestamp: d.saidaTimestamp,
            metodo: d.formaPagamento || 1, // Default cash
            tipo: 'diarista',
            referencia: 'Avulso',
            mensalistaId: undefined
        };
    });

    const recentAluguelPayments = aluguelPayments.map(p => ({
        id: p.id,
        mensalistaId: p.aluguelId, // reusando campo de ID
        nome: p.aluguelContratante || 'Aluguel',
        valor: p.valorPago || 0,
        data: p.dataPagamento,
        timestamp: p.timestamp || 0,
        metodo: p.formaPagamento,
        tipo: 'aluguel',
        referencia: `Aluguel ${String(p.mesReferencia).padStart(2, '0')}/${p.anoReferencia}`
    }));

    const compositeRecentPayments = [...recentMensalistaPayments, ...recentDiaristaPayments, ...recentAluguelPayments]
        .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0))
        .slice(0, 10);

    const loading = loadingM || loadingP || loadingD || loadingA;

    return { 
        mensalistasCount, 
        vencidos,
        vencendoHoje,
        vencendo3Dias,
        vencendo7Dias,
        compositeRecentPayments,
        allPayments: payments, 
        aluguelPayments,
        diaristas,
        loading 
    };
};

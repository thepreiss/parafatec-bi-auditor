import { useMemo } from 'react';
import { usePayments } from './usePayments';
import { useMensalistas } from './useMensalistas';
import type { Payment } from '../types';

export interface Inconsistency {
    id: string; // paymentId or mensalistaId
    type: 'non_exempt_zero' | 'exempt_with_value' | 'missing_payment';
    severity: 'warning' | 'error';
    message: string;
    mensalistaId: string;
    mensalistaNome: string;
    paymentData?: Payment;
}

export const useInconsistencies = () => {
    const { payments, loading: pLoading } = usePayments();
    const { mensalistas, loading: mLoading } = useMensalistas();

    const inconsistencies = useMemo(() => {
        if (pLoading || mLoading) return [];

        const list: Inconsistency[] = [];

        // 1. Check all payments for value/method mismatch and duplicates
        const paymentMap = new Map<string, Payment[]>();

        payments.forEach(p => {
            const isExempt = p.formaPagamento === 5;
            const hasValue = p.valorPago > 0;
            const now = new Date();
            
            // Check for future payments
            if (p.dataPagamento) {
                const [d, m, y] = p.dataPagamento.split('/').map(Number);
                const payDate = new Date(y, m - 1, d);
                if (payDate > now && (payDate.getTime() - now.getTime() > 24 * 60 * 60 * 1000)) {
                    list.push({
                        id: p.id + '_future',
                        type: 'non_exempt_zero', // Reusing severity
                        severity: 'warning',
                        message: `Pagamento (${p.mesReferencia}/${p.anoReferencia}) com data futura (${p.dataPagamento}). Possível erro de digitação.`,
                        mensalistaId: p.mensalistaId,
                        mensalistaNome: p.mensalistaNome || 'Desconhecido',
                        paymentData: p
                    });
                }
            }

            if (!isExempt && !hasValue) {
                list.push({
                    id: p.id,
                    type: 'non_exempt_zero',
                    severity: 'error',
                    message: `Pagamento (${p.mesReferencia}/${p.anoReferencia}) em ${getPaymentMethodName(p.formaPagamento)} com valor R$ 0,00.`,
                    mensalistaId: p.mensalistaId,
                    mensalistaNome: p.mensalistaNome || 'Desconhecido',
                    paymentData: p
                });
            }

            if (isExempt && hasValue) {
                list.push({
                    id: p.id,
                    type: 'exempt_with_value',
                    severity: 'warning',
                    message: `Pagamento (${p.mesReferencia}/${p.anoReferencia}) marcado como ISENTO mas possui valor R$ ${p.valorPago.toFixed(2)}.`,
                    mensalistaId: p.mensalistaId,
                    mensalistaNome: p.mensalistaNome || 'Desconhecido',
                    paymentData: p
                });
            }

            // Track for duplicates
            const key = `${p.mensalistaId}_${p.mesReferencia}_${p.anoReferencia}`;
            if (!paymentMap.has(key)) paymentMap.set(key, []);
            paymentMap.get(key)?.push(p);
        });

        // 2. Check for duplicates
        paymentMap.forEach((pList, key) => {
            if (pList.length > 1) {
                const [mId] = key.split('_');
                list.push({
                    id: key + '_dup',
                    type: 'non_exempt_zero', // Using same type for simplicity in UI if needed, or specific
                    severity: 'warning',
                    message: `Detectados ${pList.length} pagamentos registrados para o mesmo mês/ano (${pList[0].mesReferencia}/${pList[0].anoReferencia}).`,
                    mensalistaId: mId,
                    mensalistaNome: pList[0].mensalistaNome || 'Desconhecido'
                });
            }
        });

        // 3. Check for mensalistas in "Em Dia" or "Inativo" but without any payment record
        mensalistas.forEach(m => {
            const mPayments = payments.filter(p => p.mensalistaId === m.id);
            if (m.statusPagamento === 0 && mPayments.length === 0) {
                 list.push({
                    id: m.id || '',
                    type: 'missing_payment',
                    severity: 'warning',
                    message: 'Mensalista marcado como "Em Dia" mas não possui nenhum histórico de pagamento cadastrado.',
                    mensalistaId: m.id || '',
                    mensalistaNome: m.nome
                });
            }
            
            // User requested: "Inativo" instead of "Não Pago" logic fix
            if (m.status === 'inativo' && mPayments.length === 0) {
                list.push({
                    id: m.id + '_status_err',
                    type: 'non_exempt_zero',
                    severity: 'warning',
                    message: 'Exibido como "Inativo" mas deve ser "Não Pago" (sem histórico de pagamentos).',
                    mensalistaId: m.id || '',
                    mensalistaNome: m.nome
                });
            }
        });

        return list;
    }, [payments, mensalistas, pLoading, mLoading]);

    return { inconsistencies, loading: pLoading || mLoading };
};

const getPaymentMethodName = (id: number) => {
    switch (id) {
        case 1: return 'Dinheiro';
        case 2: return 'Pix';
        case 3: return 'Cartão de Crédito';
        case 4: return 'Cartão de Débito';
        case 5: return 'Isento';
        default: return 'Desconhecido';
    }
};

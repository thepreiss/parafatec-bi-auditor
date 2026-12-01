import { useState, useRef, useCallback } from 'react';
import { collection, query, where, getDocs } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useCollections } from './useCollections';
import { useAuth } from './useAuth';
import { parseDate } from '../lib/dateUtils';

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

// Only two physical periods exist in the parking lot: Diurno and Noturno.
// Any entryPeriod value other than 2 (noturno) is treated as Diurno.
export type TransactionSubtype = 'diurno' | 'noturno' | 'mensalidade' | 'aluguel';
export type PaymentMethod = 'Dinheiro' | 'Cartão' | 'PIX' | 'Outros' | 'N/A';

export interface TransactionEntry {
    id: string;
    timestamp: number;
    date: string;           // YYYY-MM-DD
    hora: string;           // HH:MM
    tipo: 'diarista' | 'mensalista' | 'aluguel';
    subtipo: TransactionSubtype;
    identificador: string;  // placa ou nome
    metodo: PaymentMethod;
    valor: number;          // exact value as stored in DB (valorCobrado / valorPago)
    placa?: string;         // Always present for diaristas, if available for mensalistas
    veiculoTipo?: number;   // 1: Moto, 2: Carro
    formaPagamento?: number;
    observacoes?: string;
    horaEntrada?: string;
    horaSaida?: string;
    duracaoMinutos?: number;
    // Mensalista specific profile fields
    celular?: string;
    telefone?: string;
    endereco?: string;
    numero?: string;
    bairro?: string;
    cidadeIbge?: number;
    curso?: number;
    semestre?: number;
    mesReferencia?: number;
    anoReferencia?: number;
}

export interface DayCategoryTotals {
    qtd: number;
    total: number;
    entries: TransactionEntry[]; // individual entries for math transparency
}

export interface DayBreakdown {
    date: string;
    entries: TransactionEntry[];
    subtotais: {
        diurno: DayCategoryTotals;
        noturno: DayCategoryTotals;
        mensalidades: DayCategoryTotals;
        alugueis: DayCategoryTotals;
    };
    totalDiaristas: number;
    totalMensalistas: number;
    totalAlugueis: number;
    totalDia: number;
}

export interface PaymentMethodBreakdown {
    metodo: PaymentMethod;
    qtd: number;
    total: number;
}

export interface PeriodSummary {
    totalGeral: number;
    totalDiaristas: number;
    totalMensalistas: number;
    totalAlugueis: number;
    qtdTransacoes: number;
    qtdDiaristas: number;
    qtdMensalistas: number;
    qtdAlugueis: number;
    qtdDiurno: number;
    qtdNoturno: number;
    totalDiurno: number;
    totalNoturno: number;
    diasComMovimento: number;
    mediaDiaria: number;
    pagamentoBreakdown: PaymentMethodBreakdown[];
    // All entries by category for math transparency
    allDiurnoEntries: TransactionEntry[];
    allNoturnoEntries: TransactionEntry[];
    allMensalidadeEntries: TransactionEntry[];
    allAluguelEntries: TransactionEntry[];
}

export interface PeriodReport {
    startDate: string;
    endDate: string;
    generatedAt: number;
    days: DayBreakdown[];
    allEntries: TransactionEntry[];
    summary: PeriodSummary;
}

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

const roundCents = (v: number) => Math.round(v * 100) / 100;

// Diaristas (patio_diarias.formaPagamento):
// 1=Dinheiro, 2=Cartão, 3=PIX, other=Outros
// Note: always read formaPagamento (number), NOT metodoPagamento (legacy string field)
function toPaymentMethodDiarista(fp: number | undefined | null): PaymentMethod {
    if (fp === 1) return 'Dinheiro';
    if (fp === 2) return 'Cartão';
    if (fp === 3) return 'PIX';
    if (fp === undefined || fp === null) return 'N/A';
    return 'Outros';
}

// Mensalistas (pagamentos subcollection.formaPagamento):
// 1=Dinheiro, 2=PIX, 3=CartãoCC, 4=CartãoCD, 5=Isento (filtered before calling)
function toPaymentMethodMensalista(fp: number | undefined): PaymentMethod {
    if (fp === 1) return 'Dinheiro';
    if (fp === 2) return 'PIX';
    if (fp === 3 || fp === 4) return 'Cartão';
    return 'Outros';
}

function calcDuration(entradaTs: number | undefined, saidaTs: number): number | undefined {
    if (!entradaTs) return undefined;
    return Math.round((saidaTs - entradaTs) / 60000);
}

function formatHora(ts: number): string {
    return new Date(ts).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

function tsToDate(ts: number): string {
    const d = new Date(ts);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
}

function buildDayBreakdown(date: string, entries: TransactionEntry[]): DayBreakdown {
    const sub: DayBreakdown['subtotais'] = {
        diurno:       { qtd: 0, total: 0, entries: [] },
        noturno:      { qtd: 0, total: 0, entries: [] },
        mensalidades: { qtd: 0, total: 0, entries: [] },
        alugueis:     { qtd: 0, total: 0, entries: [] },
    };

    for (const e of entries) {
        const key = e.subtipo === 'mensalidade' ? 'mensalidades'
                  : e.subtipo === 'noturno'     ? 'noturno'
                  : e.subtipo === 'aluguel'     ? 'alugueis'
                  : 'diurno';
        sub[key].qtd++;
        sub[key].total = roundCents(sub[key].total + e.valor);
        sub[key].entries.push(e);
    }

    const totalD = roundCents(sub.diurno.total + sub.noturno.total);
    const totalM = sub.mensalidades.total;
    const totalA = sub.alugueis.total;

    return {
        date,
        entries: entries.sort((a, b) => a.timestamp - b.timestamp),
        subtotais: sub,
        totalDiaristas: totalD,
        totalMensalistas: totalM,
        totalAlugueis: totalA,
        totalDia: roundCents(totalD + totalM + totalA),
    };
}

function buildSummary(days: DayBreakdown[], allEntries: TransactionEntry[]): PeriodSummary {
    const diasComMovimento = days.filter(d => d.entries.length > 0).length;

    let totalDiaristas = 0, totalMensalistas = 0, totalAlugueis = 0;
    let qtdDiurno = 0, qtdNoturno = 0, qtdMensalistas = 0, qtdAlugueis = 0;
    let totalDiurno = 0, totalNoturno = 0;
    const methodMap: Record<string, { qtd: number; total: number }> = {};

    const allDiurnoEntries: TransactionEntry[] = [];
    const allNoturnoEntries: TransactionEntry[] = [];
    const allMensalidadeEntries: TransactionEntry[] = [];
    const allAluguelEntries: TransactionEntry[] = [];

    for (const e of allEntries) {
        if (e.tipo === 'diarista') {
            totalDiaristas = roundCents(totalDiaristas + e.valor);
            if (e.subtipo === 'diurno')  { qtdDiurno++;  totalDiurno  = roundCents(totalDiurno  + e.valor); allDiurnoEntries.push(e); }
            if (e.subtipo === 'noturno') { qtdNoturno++; totalNoturno = roundCents(totalNoturno + e.valor); allNoturnoEntries.push(e); }
        } else if (e.tipo === 'aluguel') {
            totalAlugueis = roundCents(totalAlugueis + e.valor);
            qtdAlugueis++;
            allAluguelEntries.push(e);
        } else {
            totalMensalistas = roundCents(totalMensalistas + e.valor);
            qtdMensalistas++;
            allMensalidadeEntries.push(e);
        }

        if (!methodMap[e.metodo]) methodMap[e.metodo] = { qtd: 0, total: 0 };
        methodMap[e.metodo].qtd++;
        methodMap[e.metodo].total = roundCents(methodMap[e.metodo].total + e.valor);
    }

    const totalGeral = roundCents(totalDiaristas + totalMensalistas + totalAlugueis);
    const pagamentoBreakdown: PaymentMethodBreakdown[] = Object.entries(methodMap)
        .map(([metodo, v]) => ({ metodo: metodo as PaymentMethod, ...v }))
        .sort((a, b) => b.total - a.total);

    return {
        totalGeral,
        totalDiaristas,
        totalMensalistas,
        totalAlugueis,
        qtdTransacoes: allEntries.length,
        qtdDiaristas: qtdDiurno + qtdNoturno,
        qtdMensalistas,
        qtdAlugueis,
        qtdDiurno,
        qtdNoturno,
        totalDiurno,
        totalNoturno,
        diasComMovimento,
        mediaDiaria: diasComMovimento > 0 ? roundCents(totalGeral / diasComMovimento) : 0,
        pagamentoBreakdown,
        allDiurnoEntries,
        allNoturnoEntries,
        allMensalidadeEntries,
        allAluguelEntries,
    };
}

// ─────────────────────────────────────────────────────────────────────────────
// Hook
// ─────────────────────────────────────────────────────────────────────────────

export const usePeriodReport = () => {
    const [loading, setLoading] = useState(false);
    const [report, setReport] = useState<PeriodReport | null>(null);
    const [error, setError] = useState<string | null>(null);
    const { getCollection } = useCollections();
    const { user } = useAuth();

    const cache = useRef<Record<string, PeriodReport>>({});

    const fetchPeriod = useCallback(async (startDate: string, endDate: string) => {
        if (!user) { setError('Usuário não autenticado'); return; }

        const cacheKey = `${startDate}|${endDate}`;
        if (cache.current[cacheKey]) {
            setReport(cache.current[cacheKey]);
            return;
        }

        setLoading(true);
        setError(null);

        try {
            const [sy, sm, sd] = startDate.split('-').map(Number);
            const [ey, em, ed] = endDate.split('-').map(Number);

            const startTs = new Date(sy, sm - 1, sd,  0,  0,  0,   0).getTime();
            const endTs   = new Date(ey, em - 1, ed, 23, 59, 59, 999).getTime();

            const allEntries: TransactionEntry[] = [];

            // ── 1. Diaristas ──────────────────────────────────────────────
            const patioColl = getCollection('patio_diarias');
            const qPatio = query(
                collection(db, patioColl),
                where('saidaTimestamp', '>=', startTs),
                where('saidaTimestamp', '<=', endTs)
            );
            const patioSnap = await getDocs(qPatio);

            patioSnap.forEach(doc => {
                const d = doc.data();
                const isPaid = d.isPago === true || d.pago === true;
                const isMensalista = d.mensalistaIdRef || d.mensalistaidRef || d.mensalistaId;
                if (!isPaid || isMensalista) return;

                const saidaTs: number = d.saidaTimestamp;
                const entradaTs: number | undefined = d.entradaTimestamp;

                // Use the exact value stored in the DB — never derive from price table
                const valor = roundCents(Number(d.valorCobrado) || 0);

                // Only Diurno (entryPeriod 1 or anything other than 2) and Noturno (entryPeriod 2)
                const subtipo: TransactionSubtype = d.entryPeriod === 2 ? 'noturno' : 'diurno';

                allEntries.push({
                    id: doc.id,
                    timestamp: saidaTs,
                    date: tsToDate(saidaTs),
                    hora: formatHora(saidaTs),
                    tipo: 'diarista',
                    subtipo,
                    identificador: d.placa || '???',
                    placa: d.placa || '',
                    veiculoTipo: d.veiculoTipo,
                    formaPagamento: d.formaPagamento,
                    observacoes: d.observacoes || '',
                    // FIX: read formaPagamento (numeric), not metodoPagamento (legacy string)
                    metodo: toPaymentMethodDiarista(d.formaPagamento),
                    valor,
                    horaEntrada: entradaTs ? formatHora(entradaTs) : undefined,
                    horaSaida: formatHora(saidaTs),
                    duracaoMinutos: calcDuration(entradaTs, saidaTs),
                });
            });

            // ── 2. Mensalistas ────────────────────────────────────────────
            const mensalistaColl = getCollection('mensalistas');
            const mensalistasSnap = await getDocs(collection(db, mensalistaColl));

            const payPromises = mensalistasSnap.docs.map(async mDoc => {
                const mData = mDoc.data();
                const paysColl = collection(db, mensalistaColl, mDoc.id, 'pagamentos');
                const paysSnap = await getDocs(paysColl);

                paysSnap.docs.forEach(pDoc => {
                    const pData = pDoc.data();
                    if (pData.formaPagamento === 5) return; // Isento

                    let ts: number | undefined = pData.timestamp;
                    if (!ts && pData.dataPagamento) {
                        const parsed = parseDate(pData.dataPagamento);
                        if (parsed) ts = parsed.getTime();
                    }
                    if (!ts || ts < startTs || ts > endTs) return;

                    const valor = roundCents(Number(pData.valorPago) || 0);

                    allEntries.push({
                        id: `${mDoc.id}_${pDoc.id}`,
                        timestamp: ts,
                        date: tsToDate(ts),
                        hora: formatHora(ts),
                        tipo: 'mensalista',
                        subtipo: 'mensalidade',
                        identificador: mData.nome || 'Desconhecido',
                        metodo: toPaymentMethodMensalista(pData.formaPagamento),
                        valor,
                        horaSaida: formatHora(ts),
                        // Profile details
                        celular: mData.celular,
                        telefone: mData.telefone,
                        endereco: mData.endereco,
                        numero: mData.numero,
                        bairro: mData.bairro,
                        cidadeIbge: mData.cidadeIbge,
                        curso: mData.curso,
                        semestre: mData.semestre,
                        mesReferencia: pData.mesReferencia,
                        anoReferencia: pData.anoReferencia,
                        observacoes: pData.observacoes,
                        formaPagamento: pData.formaPagamento
                    });
                });
            });

            await Promise.all(payPromises);

            // ── 2.5. Alugueis ─────────────────────────────────────────────
            const alugueisColl = getCollection('alugueis');
            const alugueisSnap = await getDocs(collection(db, alugueisColl));

            const alugueisPromises = alugueisSnap.docs.map(async aDoc => {
                const aData = aDoc.data();
                const paysColl = collection(db, alugueisColl, aDoc.id, 'pagamentos');
                const paysSnap = await getDocs(paysColl);

                paysSnap.docs.forEach(pDoc => {
                    const pData = pDoc.data();
                    if (pData.formaPagamento === 5) return; // Isento

                    let ts: number | undefined = pData.timestamp;
                    if (!ts && pData.dataPagamento) {
                        const parsed = parseDate(pData.dataPagamento);
                        if (parsed) ts = parsed.getTime();
                    }
                    if (!ts || ts < startTs || ts > endTs) return;

                    const valor = roundCents(Number(pData.valorPago) || 0);

                    allEntries.push({
                        id: `aluguel_${aDoc.id}_${pDoc.id}`,
                        timestamp: ts,
                        date: tsToDate(ts),
                        hora: formatHora(ts),
                        tipo: 'aluguel',
                        subtipo: 'aluguel',
                        identificador: aData.contratante || 'Aluguel',
                        metodo: toPaymentMethodMensalista(pData.formaPagamento),
                        valor,
                        horaSaida: formatHora(ts),
                        mesReferencia: pData.mesReferencia,
                        anoReferencia: pData.anoReferencia,
                        observacoes: pData.observacoes,
                        formaPagamento: pData.formaPagamento
                    });
                });
            });

            await Promise.all(alugueisPromises);

            // ── 3. Group by day ───────────────────────────────────────────
            const byDay: Record<string, TransactionEntry[]> = {};
            for (const e of allEntries) {
                if (!byDay[e.date]) byDay[e.date] = [];
                byDay[e.date].push(e);
            }

            const days: DayBreakdown[] = [];
            const cursor = new Date(sy, sm - 1, sd);
            const endDay = new Date(ey, em - 1, ed);
            while (cursor <= endDay) {
                const dateStr = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}-${String(cursor.getDate()).padStart(2, '0')}`;
                days.push(buildDayBreakdown(dateStr, byDay[dateStr] || []));
                cursor.setDate(cursor.getDate() + 1);
            }

            const summary = buildSummary(days, allEntries);

            const newReport: PeriodReport = {
                startDate,
                endDate,
                generatedAt: Date.now(),
                days,
                allEntries: allEntries.sort((a, b) => a.timestamp - b.timestamp),
                summary,
            };

            cache.current[cacheKey] = newReport;
            setReport(newReport);

        } catch (err) {
            console.error('usePeriodReport error:', err);
            setError('Não foi possível carregar o relatório. Verifique sua conexão.');
        } finally {
            setLoading(false);
        }
    }, [user, getCollection]);

    const clearCache = useCallback(() => { cache.current = {}; }, []);

    return { loading, report, error, fetchPeriod, clearCache };
};

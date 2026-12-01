import { useState, useEffect } from 'react';
import { collection, getDocs } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useCollections } from './useCollections';
import { useAuth } from './useAuth';

// Smart Session Cache to avoid redundant calculations
const financialCache = new Map<string, { data: any, timestamp: number }>();
const CACHE_TTL = 30 * 60 * 1000; // 30 minutes

// Call this whenever data-modifying operations run (repair, recover) to force fresh fetch
export const clearFinancialCache = () => financialCache.clear();

// Parse ISO date string safely in LOCAL timezone to avoid UTC offset bugs (Brazil GMT-3)
const parseDateLocal = (dateStr: string | null | undefined): Date | null => {
    if (!dateStr) return null;
    // Handles "YYYY-MM-DD" format (ISO) — avoid `new Date("YYYY-MM-DD")` which uses UTC
    const parts = dateStr.split('-').map(Number);
    if (parts.length === 3 && !parts.some(isNaN)) {
        return new Date(parts[0], parts[1] - 1, parts[2]);
    }
    // Handles "DD/MM/YYYY" format
    const slashParts = dateStr.split('/').map(Number);
    if (slashParts.length === 3 && !slashParts.some(isNaN)) {
        return new Date(slashParts[2], slashParts[1] - 1, slashParts[0]);
    }
    return null;
};

export const useFinancialData = (month: number, year: number) => {
    const [data, setData] = useState({
        revenueMensalistas: 0,
        revenueDiaristas: 0,
        revenueAlugueis: 0,
        expensesFixas: 0,
        expensesFixasProjected: 0,
        expensesOcasionais: 0,
        diariaCount: 0,
        diariaCarroCount: 0,
        diariaMotoCount: 0,
        avgFreqManha: 5,
        avgFreqTarde: 5,
        avgFreqNoite: 5,
        loading: true
    });
    const { getCollection } = useCollections();
    const { user } = useAuth();

    useEffect(() => {
        if (!user || !month || !year) return;
        
        const cacheKey = `${month}_${year}`;
        const cached = financialCache.get(cacheKey);
        if (cached && (Date.now() - cached.timestamp < CACHE_TTL)) {
            setData(cached.data);
            return;
        }
        
        // Mark loading while fetching
        setData(prev => ({ ...prev, loading: true }));
        let isMounted = true;
        
        const fetchData = async () => {
            try {
                const now = new Date();
                const currentDay = now.getDate();
                const currentMonth = now.getMonth() + 1;
                const currentYear = now.getFullYear();

                const isPast = (year < currentYear) || (year === currentYear && month < currentMonth);
                const isFuture = (year > currentYear) || (year === currentYear && month > currentMonth);
                const isCurrent = (year === currentYear && month === currentMonth);

                // 1. Fetch Mensalista Payments
                const mensalistaColl = getCollection('mensalistas');
                const mensalistasSnap = await getDocs(collection(db, mensalistaColl));
                
                // 2. Fetch Diarista Revenue (Patio Diárias)
                const patioColl = getCollection('patio_diarias');
                const startOfMonth = new Date(year, month - 1, 1).getTime();
                const endOfMonth = new Date(year, month, 0, 23, 59, 59, 999).getTime();

                let totalMensalistas = 0;
                const paymentPromises = mensalistasSnap.docs.map(async (mensalistaDoc) => {
                    const paymentsColl = collection(db, mensalistaColl, mensalistaDoc.id, 'pagamentos');
                    const paySnap = await getDocs(paymentsColl);
                    
                    const sum = paySnap.docs
                        .filter(doc => doc.data().formaPagamento !== 5) // Ignore Isento
                        .filter(doc => {
                            const pData = doc.data();
                            let pTs = pData.timestamp;
                            if (!pTs && pData.dataPagamento) {
                                const parsed = parseDateLocal(pData.dataPagamento);
                                if (parsed) pTs = parsed.getTime();
                            }
                            return pTs && pTs >= startOfMonth && pTs <= endOfMonth;
                        })
                        .reduce((acc, doc) => acc + (Number(doc.data().valorPago) || 0), 0);
                    return sum;
                });
                
                const mensalistaResults = await Promise.all(paymentPromises);
                totalMensalistas = mensalistaResults.reduce((acc, val) => acc + val, 0);

                // 1.5 Fetch Alugueis Payments
                const alugueisColl = getCollection('alugueis');
                const alugueisSnap = await getDocs(collection(db, alugueisColl));

                let totalAlugueis = 0;
                const alugueisPromises = alugueisSnap.docs.map(async (aluguelDoc) => {
                    const paymentsColl = collection(db, alugueisColl, aluguelDoc.id, 'pagamentos');
                    const paySnap = await getDocs(paymentsColl);
                    
                    const sum = paySnap.docs
                        .filter(doc => doc.data().formaPagamento !== 5) // Ignore Isento
                        .filter(doc => {
                            const pData = doc.data();
                            let pTs = pData.timestamp;
                            if (!pTs && pData.dataPagamento) {
                                const parsed = parseDateLocal(pData.dataPagamento);
                                if (parsed) pTs = parsed.getTime();
                            }
                            return pTs && pTs >= startOfMonth && pTs <= endOfMonth;
                        })
                        .reduce((acc, doc) => acc + (Number(doc.data().valorPago) || 0), 0);
                    return sum;
                });
                
                const alugueisResults = await Promise.all(alugueisPromises);
                totalAlugueis = alugueisResults.reduce((acc, val) => acc + val, 0);

                // FIX #3: Fetch all patio_diarias (no server-side filter to avoid index requirements)
                // then filter client-side for correctness
                const allPatioSnap = await getDocs(collection(db, patioColl));
                const allLogs = allPatioSnap.docs.map(d => ({ id: d.id, ...d.data() })) as any[];
                
                // Only include entries with saidaTimestamp within the month
                const monthLogs = allLogs.filter(d =>
                    d.saidaTimestamp >= startOfMonth && d.saidaTimestamp <= endOfMonth
                );

                const filteredDiarias = monthLogs
                    .filter(d => (d.isPago === true || d.pago === true))
                    .filter(d => !d.mensalIstaIdRef && !d.mensalistaIdRef && !d.mensalistaId);

                // Frequency Analysis for Mensalistas (uses all month logs for better accuracy)
                const mensalistaLogs = monthLogs.filter(d => d.mensalIstaIdRef || d.mensalistaIdRef);
                const calculateFreq = (period: number) => {
                    const idsInPeriod = mensalistasSnap.docs
                        .filter(doc => (doc.data() as any).periodo === period)
                        .map(doc => doc.id);
                    
                    if (idsInPeriod.length === 0) return 5;

                    const periodLogs = mensalistaLogs.filter(
                        log => idsInPeriod.includes(log.mensalIstaIdRef || log.mensalistaIdRef)
                    );
                    if (periodLogs.length === 0) return 5;

                    const userDays = new Map<string, Set<string>>();
                    periodLogs.forEach(log => {
                        const id = log.mensalIstaIdRef || log.mensalistaIdRef;
                        const dateKey = new Date(log.saidaTimestamp).toLocaleDateString();
                        if (!userDays.has(id)) userDays.set(id, new Set());
                        userDays.get(id)!.add(dateKey);
                    });

                    const totalDays = Array.from(userDays.values()).reduce((acc, set) => acc + set.size, 0);
                    const avgDaysPerMonth = totalDays / userDays.size;
                    return Math.min(7, Math.max(1, Math.round(avgDaysPerMonth / 4)));
                };

                const totalDiaristas = filteredDiarias.reduce((acc, d) => acc + (Number(d.valorCobrado) || 0), 0);
                const totalDiaristasCount = filteredDiarias.length;

                // FIX #3: Explicit type check, no fallback that masks missing data
                const diariaCarroCount = filteredDiarias.filter(d => d.veiculoTipo === 2).length;
                const diariaMotoCount = filteredDiarias.filter(d => d.veiculoTipo === 1).length;

                // 3. Fetch Expenses — client-side filter to avoid composite index requirement
                const expenseColl = getCollection('despesas');
                // FIX #2: Get all expenses and filter client-side
                const allExpensesSnap = await getDocs(collection(db, expenseColl));
                const monthExpenses = allExpensesSnap.docs
                    .map(d => ({ id: d.id, ...d.data() }) as any)
                    .filter(d => d.referenceMonth === month && d.referenceYear === year);
                
                let fixas = 0;
                let ocasionais = 0;
                monthExpenses.forEach(d => {
                    if (d.type === 1) {
                        fixas += (Number(d.value) || 0);
                    } else {
                        ocasionais += (Number(d.value) || 0);
                    }
                });

                // 4. Fetch and Project Recurrences
                const recurrenceColl = getCollection('recorrencias');
                const recurrenceSnap = await getDocs(collection(db, recurrenceColl));
                
                let realizedFixas = 0;
                let projectedFixas = 0;
                const daysInMonth = new Date(year, month, 0).getDate();

                recurrenceSnap.docs.forEach(doc => {
                    const r = doc.data() as any;
                    if (!r.startDate) return;
                    
                    // FIX #1: Use local timezone parsing to avoid UTC offset causing wrong date
                    const start = parseDateLocal(r.startDate);
                    if (!start || isNaN(start.getTime())) return;

                    const end = r.endDate ? parseDateLocal(r.endDate) : null;
                    const val = r.value || 0;
                    
                    const startMonth = start.getMonth() + 1;
                    const startYear = start.getFullYear();
                    const isWithinStart = (year > startYear) || (year === startYear && month >= startMonth);
                    
                    const isWithinEnd = !end || (year < end.getFullYear()) || 
                        (year === end.getFullYear() && month <= (end.getMonth() + 1));

                    if (isWithinStart && isWithinEnd) {
                        let monthlyTotal = 0;
                        let realizedSoFar = 0;

                        if (r.frequency === 1) { // Diário
                            monthlyTotal = val * daysInMonth; 
                            if (isPast) realizedSoFar = monthlyTotal;
                            else if (isFuture) realizedSoFar = 0;
                            else if (isCurrent) realizedSoFar = val * currentDay;
                        } else if (r.frequency === 2) { // Semanal
                            let countTotal = 0;
                            let countRealized = 0;
                            for (let d = 1; d <= daysInMonth; d++) {
                                if (new Date(year, month - 1, d).getDay() === r.targetDay) {
                                    countTotal++;
                                    if (isPast) countRealized++;
                                    else if (isCurrent && d <= currentDay) countRealized++;
                                }
                            }
                            monthlyTotal = val * countTotal;
                            realizedSoFar = val * countRealized;
                        } else if (r.frequency === 3) { // Mensal
                            monthlyTotal = val;
                            if (isPast) realizedSoFar = val;
                            else if (isFuture) realizedSoFar = 0;
                            else if (isCurrent) {
                                const targetDay = r.targetDay || 1;
                                // FIX #1: >= means "today is the due day or past it = it's realized"
                                if (currentDay >= targetDay) realizedSoFar = val;
                            }
                        } else if (r.frequency === 4) { // Anual
                            if (r.targetMonth === month) {
                                monthlyTotal = val;
                                if (isPast) realizedSoFar = val;
                                else if (isFuture) realizedSoFar = 0;
                                else if (isCurrent) {
                                    const targetDay = r.targetDay || 1;
                                    if (currentDay >= targetDay) realizedSoFar = val;
                                }
                            }
                        }
                        
                        projectedFixas += monthlyTotal;
                        realizedFixas += realizedSoFar;
                    }
                });

                if (isMounted) {
                    const finalData = {
                        revenueMensalistas: totalMensalistas,
                        revenueDiaristas: totalDiaristas,
                        revenueAlugueis: totalAlugueis,
                        expensesFixas: fixas + realizedFixas,
                        expensesFixasProjected: fixas + projectedFixas,
                        expensesOcasionais: ocasionais,
                        diariaCount: totalDiaristasCount,
                        diariaCarroCount,
                        diariaMotoCount,
                        avgFreqManha: calculateFreq(1),
                        avgFreqTarde: calculateFreq(2),
                        avgFreqNoite: calculateFreq(3),
                        loading: false
                    };

                    financialCache.set(cacheKey, { data: finalData, timestamp: Date.now() });
                    setData(finalData);
                }
            } catch (err) {
                console.error("Financial data fetch error:", err);
                if (isMounted) setData(prev => ({ ...prev, loading: false }));
            }
        };

        fetchData();
        return () => { isMounted = false; };
    }, [getCollection, user, month, year]);

    return data;
};

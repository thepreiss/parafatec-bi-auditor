import { useState, useRef, useCallback } from 'react';
import { collection, query, where, getDocs } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useCollections } from './useCollections';
import { useAuth } from './useAuth';
import { parseDate } from '../lib/dateUtils';

export interface ReportItem {
    id: string;
    nome?: string;
    placa?: string;
    valor: number;
    metodo?: string;
    horaEntrada?: string;
    horaSaida?: string;
}

export interface DayReport {
    date: string;
    revenueMensalistas: number;
    revenueDiaristas: number;
    totalRevenue: number;
    mensalistasList: ReportItem[];
    diurnoList: ReportItem[];
    noturnoList: ReportItem[];
    integralList: ReportItem[];
}

export const useDailyReport = () => {
    const [loading, setLoading] = useState(false);
    const [primaryReport, setPrimaryReport] = useState<DayReport | null>(null);
    const [compareReport, setCompareReport] = useState<DayReport | null>(null);
    const { getCollection } = useCollections();
    const { user } = useAuth();
    
    // In-memory cache to prevent redundant database reads during the session
    const reportCache = useRef<Record<string, DayReport>>({});

    const fetchDayData = async (dateStr: string): Promise<DayReport> => {
        if (!user) throw new Error("Usuário não autenticado");

        // Use cache if available
        if (reportCache.current[dateStr]) {
            return reportCache.current[dateStr];
        }

        const [year, month, day] = dateStr.split('-').map(Number);
        const startOfDay = new Date(year, month - 1, day, 0, 0, 0, 0).getTime();
        const endOfDay = new Date(year, month - 1, day, 23, 59, 59, 999).getTime();

        const diurnoList: ReportItem[] = [];
        const noturnoList: ReportItem[] = [];
        const integralList: ReportItem[] = [];
        const mensalistasList: ReportItem[] = [];

        let revenueMensalistas = 0;
        let revenueDiaristas = 0;

        try {
            // 1. Fetch Diaristas (Patio Diárias) that received checkout on this day
            const patioColl = getCollection('patio_diarias');
            
            // Note: If you need to include entries that haven't left yet, you'd need a separate query for entradaTimestamp.
            // For a daily financial report, saidaTimestamp (checkout) is the standard anchor.
            const qPatio = query(
                collection(db, patioColl),
                where('saidaTimestamp', '>=', startOfDay),
                where('saidaTimestamp', '<=', endOfDay)
            );
            const diariaSnap = await getDocs(qPatio);

            diariaSnap.forEach(doc => {
                const d = doc.data();
                if ((d.isPago === true || d.pago === true) && !d.mensalIstaIdRef && !d.mensalistaIdRef && !d.mensalistaId) {
                    const item: ReportItem = {
                        id: doc.id,
                        placa: d.placa,
                        valor: d.valorCobrado || 0,
                        metodo: d.metodoPagamento || 'N/A',
                        horaEntrada: d.entradaTimestamp ? new Date(d.entradaTimestamp).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'}) : '--:--',
                        horaSaida: new Date(d.saidaTimestamp).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})
                    };

                    revenueDiaristas += item.valor;

                    if (d.entryPeriod === 1) diurnoList.push(item);
                    else if (d.entryPeriod === 2) noturnoList.push(item);
                    else if (d.entryPeriod === 3) integralList.push(item);
                    else diurnoList.push(item); // fallback
                }
            });

            // 2. Fetch Mensalistas Payments
            const mensalistaColl = getCollection('mensalistas');
            const mensalistasSnap = await getDocs(collection(db, mensalistaColl));

            const paymentPromises = mensalistasSnap.docs.map(async (mensalistaDoc) => {
                const mData = mensalistaDoc.data();
                const paymentsColl = collection(db, mensalistaColl, mensalistaDoc.id, 'pagamentos');
                const paySnap = await getDocs(query(paymentsColl));
                
                paySnap.docs.forEach(pDoc => {
                    const pData = pDoc.data();
                    if (pData.formaPagamento === 5) return; // Ignore Isento

                    let pTs = pData.timestamp;
                    if (!pTs && pData.dataPagamento) {
                        const parsed = parseDate(pData.dataPagamento);
                        if (parsed) pTs = parsed.getTime();
                    }

                    if (pTs && pTs >= startOfDay && pTs <= endOfDay) {
                        const val = pData.valorPago || 0;
                        revenueMensalistas += val;
                        
                        mensalistasList.push({
                            id: pDoc.id,
                            nome: mData.nome || 'Desconhecido',
                            valor: val,
                            // Mensalista schema: 1=Dinheiro, 2=PIX, 3=CartãoCC, 4=CartãoCD
                            metodo: pData.formaPagamento === 1 ? 'Dinheiro' : pData.formaPagamento === 2 ? 'PIX' : (pData.formaPagamento === 3 || pData.formaPagamento === 4) ? 'Cartão' : 'Outro',
                            horaSaida: pTs ? new Date(pTs).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'}) : '--:--'
                        });
                    }
                });
            });

            await Promise.all(paymentPromises);

            const report: DayReport = {
                date: dateStr,
                revenueDiaristas,
                revenueMensalistas,
                totalRevenue: revenueDiaristas + revenueMensalistas,
                diurnoList,
                noturnoList,
                integralList,
                mensalistasList
            };

            // Save to cache
            reportCache.current[dateStr] = report;
            return report;

        } catch (error) {
            console.error("Erro ao carregar relatório:", error);
            throw error;
        }
    };

    const generateReport = useCallback(async (primaryDateStr: string, compareDateStr?: string) => {
        setLoading(true);
        try {
            const pReport = await fetchDayData(primaryDateStr);
            setPrimaryReport(pReport);

            if (compareDateStr) {
                const cReport = await fetchDayData(compareDateStr);
                setCompareReport(cReport);
            } else {
                setCompareReport(null);
            }
        } catch (err) {
            console.error("Failed to generate report", err);
            alert("Não foi possível carregar os dados do relatório.");
        } finally {
            setLoading(false);
        }
    }, [user, getCollection]);

    // Expose method to manually clear cache if needed
    const clearCache = useCallback(() => {
        reportCache.current = {};
    }, []);

    return {
        loading,
        primaryReport,
        compareReport,
        generateReport,
        clearCache
    };
};

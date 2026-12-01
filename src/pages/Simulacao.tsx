import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useData } from '../hooks/useData';
import { useFinancialData } from '../hooks/useFinancialData';
import { useGlobalConfig } from '../hooks/useGlobalConfig';
import { gerarInsightsComIA, type GeminiInsight, type FinancialSnapshot, gerarRelatorioPerformanceIA, type PerformanceReportIA, gerarEstrategiaPrecosIA, type GeminiPricingStrategy } from '../services/GeminiInsightService';
import { HelpInfo } from '../components/HelpInfo';
import { Chart, registerables } from 'chart.js';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useCollections } from '../hooks/useCollections';

Chart.register(...registerables);

// ── Helpers ────────────────────────────────────────────────────────────────────

const formatCurrency = (v: number) =>
    `R$ ${(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const INSIGHT_CONFIG: Record<GeminiInsight['tipo'], { bg: string; icon: string; label: string }> = {
    destaque: { bg: '#d4edda', icon: 'fa-star', label: 'Destaque' },
    atencao:  { bg: '#fff3cd', icon: 'fa-exclamation-triangle', label: 'Atenção' },
    sugestao: { bg: '#d1ecf1', icon: 'fa-lightbulb-o', label: 'Sugestão' },
    oportunidade: { bg: '#e8f4fd', icon: 'fa-arrow-up', label: 'Oportunidade' },
    risco:    { bg: '#f8d7da', icon: 'fa-shield', label: 'Risco' },
};

// ── Main Component ─────────────────────────────────────────────────────────────

export const Simulacao: React.FC = () => {
    const now = new Date();
    const navigate = useNavigate();
    const [activeTab, setActiveTab] = useState<'simulador' | 'ia'>('simulador');
    const { getCollection } = useCollections();

    // Data for last 3 months
    const m0 = useFinancialData(now.getMonth() + 1, now.getFullYear());
    const m1 = useFinancialData(now.getMonth() === 0 ? 12 : now.getMonth(), now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear());
    const m2 = useFinancialData(now.getMonth() <= 1 ? 12 + now.getMonth() - 1 : now.getMonth() - 1, now.getMonth() <= 1 ? now.getFullYear() - 1 : now.getFullYear());

    const { mensalistas, diaristas } = useData() as any;
    useGlobalConfig(); // Fetch just to trigger cache/load

    // LIVE price config from global config (via Settings tabela_atual)
    const [prices, setPrices] = useState({
        mensalidadeCarroDiurno: 150,
        mensalidadeCarroNoturno: 130,
        mensalidadeMotoDiurno: 75,
        mensalidadeMotoNoturno: 65,
        mensalidadeBicicletaDiurno: 50,
        mensalidadeBicicletaNoturno: 40,
        carroDiurno: 10,
        motoDiurno: 5,
        bicicletaDiurno: 3,
    });

    // Simulated slider values
    const [sim, setSim] = useState({ ...prices });
    const [simCounts, setSimCounts] = useState({
        manhaCarro: 0,
        manhaMoto: 0,
        tardeCarro: 0,
        tardeMoto: 0,
        noiteCarro: 0,
        noiteMoto: 0,
        manhaBicicleta: 0,
        tardeBicicleta: 0,
        noiteBicicleta: 0,
    });
    const [simVolumeDiaristas, setSimVolumeDiaristas] = useState(0);
    const [simWeeklyFreq, setSimWeeklyFreq] = useState({
        manhaCarro: 5,
        manhaMoto: 5,
        tardeCarro: 5,
        tardeMoto: 5,
        noiteCarro: 5,
        noiteMoto: 5,
        manhaBicicleta: 5,
        tardeBicicleta: 5,
        noiteBicicleta: 5,
    });
    const [capacities, setCapacities] = useState({
        carroDiurno: 0,
        carroNoturno: 0,
        motoDiurno: 0,
        motoNoturno: 0,
        vagasBicicletaDiurno: 0,
        vagasBicicletaNoturno: 0,
    });
    const [simCapacities, setSimCapacities] = useState({
        carroDiurno: 0,
        carroNoturno: 0,
        motoDiurno: 0,
        motoNoturno: 0,
        vagasBicicletaDiurno: 0,
        vagasBicicletaNoturno: 0,
    });

    // Load current prices and counts from Firestore and Local
    useEffect(() => {
        const fetchPrices = async () => {
            try {
                const snap = await getDoc(doc(db, getCollection('configuracoes'), 'tabela_atual'));
                if (snap.exists()) {
                    const d = snap.data() as any;
                    const loaded = {
                        mensalidadeCarroDiurno: d.mensalidadeCarroDiurno || 150,
                        mensalidadeCarroNoturno: d.mensalidadeCarroNoturno || 130,
                        mensalidadeMotoDiurno: d.mensalidadeMotoDiurno || 75,
                        mensalidadeMotoNoturno: d.mensalidadeMotoNoturno || 65,
                        mensalidadeBicicletaDiurno: d.mensalidadeBicicletaDiurno || 50,
                        mensalidadeBicicletaNoturno: d.mensalidadeBicicletaNoturno || 40,
                        carroDiurno: d.carroDiurno || 10,
                        motoDiurno: d.motoDiurno || 5,
                        bicicletaDiurno: d.bicicletaDiurno || 3,
                    };
                    const caps = {
                        carroDiurno: d.vagasCarroDiurno || 0,
                        carroNoturno: d.vagasCarroNoturno || 0,
                        motoDiurno: d.vagasMotoDiurno || 0,
                        motoNoturno: d.vagasMotoNoturno || 0,
                        vagasBicicletaDiurno: d.vagasBicicletaDiurno || 0,
                        vagasBicicletaNoturno: d.vagasBicicletaNoturno || 0,
                    };
                    setPrices(loaded);
                    // Sync simulation with real values only on first load
                    setSim(prev => (Object.values(prev).every(v => v === 0 || v === 150 || v === 75 || v === 10) ? loaded : prev));
                    setCapacities(caps);
                    setSimCapacities(caps);
                }
            } catch (err) { 
                console.error("Erro ao carregar preços:", err);
            }
        };
        fetchPrices();
    }, [getCollection]);

    // ── Derived metrics ──────────────────────────────────────────────────────
    const mensalistasAtivos = Array.isArray(mensalistas) ? mensalistas.filter((m: any) => m.status !== 'inativo' && m.status !== 'isento') : [];
    const mensalistasCarro = mensalistasAtivos.filter((m: any) => (m.veiculos?.[0]?.tipo === 2));
    const mensalistasMoto = mensalistasAtivos.filter((m: any) => (m.veiculos?.[0]?.tipo === 1));
    const mensalistasBicicleta = mensalistasAtivos.filter((m: any) => (m.veiculos?.[0]?.tipo === 3));
    const mensalistasManha = mensalistasAtivos.filter((m: any) => m.periodo === 1);
    const mensalistasTarde = mensalistasAtivos.filter((m: any) => m.periodo === 2);
    const mensalistasNoite = mensalistasAtivos.filter((m: any) => m.periodo === 3);

    const receitasM = [
        (m2.revenueMensalistas || 0) + (m2.revenueDiaristas || 0),
        (m1.revenueMensalistas || 0) + (m1.revenueDiaristas || 0),
        (m0.revenueMensalistas || 0) + (m0.revenueDiaristas || 0),
    ];
    
    const despesasMedia = 
        ((m0.expensesFixasProjected || 0) + (m1.expensesFixasProjected || 0) + (m2.expensesFixasProjected || 0)) / 3
        + ((m0.expensesOcasionais || 0) + (m1.expensesOcasionais || 0) + (m2.expensesOcasionais || 0)) / 3;

    const isFinancialLoading = m0.loading || m1.loading || m2.loading;
    const receitaMediaAtual = (receitasM.reduce((a, b) => a + b, 0) / 3) || 0;

    // Simulation initialization (One-time only to avoid overwriting user changes)
    const simInitialized = React.useRef(false);
    useEffect(() => {
        // We only need the list of mensalistas to fill the volume sliders
        // and the current month info (m0) for the heatmap/averages
        const dataReady = Array.isArray(mensalistas) && !m0.loading;
        
        if (dataReady && !simInitialized.current) {
            setSimCounts({
                manhaCarro: mensalistasAtivos.filter(m => m.periodo === 1 && m.veiculos?.[0]?.tipo === 2).length,
                manhaMoto:  mensalistasAtivos.filter(m => m.periodo === 1 && m.veiculos?.[0]?.tipo === 1).length,
                tardeCarro: mensalistasAtivos.filter(m => m.periodo === 2 && m.veiculos?.[0]?.tipo === 2).length,
                tardeMoto:  mensalistasAtivos.filter(m => m.periodo === 2 && m.veiculos?.[0]?.tipo === 1).length,
                noiteCarro: mensalistasAtivos.filter(m => m.periodo === 3 && m.veiculos?.[0]?.tipo === 2).length,
                noiteMoto:  mensalistasAtivos.filter(m => m.periodo === 3 && m.veiculos?.[0]?.tipo === 1).length,
                manhaBicicleta: mensalistasAtivos.filter(m => m.periodo === 1 && m.veiculos?.[0]?.tipo === 3).length,
                tardeBicicleta: mensalistasAtivos.filter(m => m.periodo === 2 && m.veiculos?.[0]?.tipo === 3).length,
                noiteBicicleta: mensalistasAtivos.filter(m => m.periodo === 3 && m.veiculos?.[0]?.tipo === 3).length,
            });

            setSimWeeklyFreq({
                manhaCarro: m0.avgFreqManha || 5,
                manhaMoto: m0.avgFreqManha || 5,
                tardeCarro: m0.avgFreqTarde || 5,
                tardeMoto: m0.avgFreqTarde || 5,
                noiteCarro: m0.avgFreqNoite || 5,
                noiteMoto: m0.avgFreqNoite || 5,
                manhaBicicleta: m0.avgFreqManha || 5,
                tardeBicicleta: m0.avgFreqTarde || 5,
                noiteBicicleta: m0.avgFreqNoite || 5,
            });

            // If we have history, use the average. If not, use the current month so far.
            const totalHists = (m0.diariaCount || 0) + (m1.diariaCount || 0) + (m2.diariaCount || 0);
            const activeHists = (!m0.loading ? 1 : 0) + (!m1.loading ? 1 : 0) + (!m2.loading ? 1 : 0);
            const volAvg = activeHists > 0 ? totalHists / activeHists : 0;
            
            setSimVolumeDiaristas(Math.round(volAvg));
            
            simInitialized.current = true;
        }
    }, [mensalistas, m0.loading, m1.loading, m2.loading, mensalistasAtivos.length]);

    const lucroMedioAtual = (receitaMediaAtual || 0) - despesasMedia;
    const margemAtual = receitaMediaAtual > 0 ? (lucroMedioAtual / receitaMediaAtual) * 100 : 0;
    
    // MRR: Real contract sum
    const mrrAtual = mensalistasAtivos.reduce((acc, m) => acc + (m.valorMensal || 0), 0);

    // Simulated revenue (Dynamic logic based on simCounts)
    const receitaSimuladaMensalistas =
        (simCounts.manhaCarro + simCounts.tardeCarro) * sim.mensalidadeCarroDiurno +
        simCounts.noiteCarro * sim.mensalidadeCarroNoturno +
        (simCounts.manhaMoto + simCounts.tardeMoto) * sim.mensalidadeMotoDiurno +
        simCounts.noiteMoto * sim.mensalidadeMotoNoturno +
        (simCounts.manhaBicicleta + simCounts.tardeBicicleta) * sim.mensalidadeBicicletaDiurno +
        simCounts.noiteBicicleta * sim.mensalidadeBicicletaNoturno;

    const diariaCount = Array.isArray(diaristas) ? diaristas.filter((d: any) => !d.mensalIstaIdRef && d.saidaTimestamp).length : 0;
    // Diarista Ratios
    const histTotalDiarias = (m0.diariaCount || 0) + (m1.diariaCount || 0) + (m2.diariaCount || 0);
    const histCarrosDiarias = (m0.diariaCarroCount || 0) + (m1.diariaCarroCount || 0) + (m2.diariaCarroCount || 0);
    const carRatio = histTotalDiarias > 0 ? histCarrosDiarias / histTotalDiarias : 0.7; // Fallback to 70%
    
    const diariasCarroCount = Math.round(simVolumeDiaristas * carRatio);
    const diarisMotoCount = Math.round((simVolumeDiaristas - diariasCarroCount) * 0.8); // Assumes 80% of remainder is Moto
    const diarisBicicletaCount = simVolumeDiaristas - diariasCarroCount - diarisMotoCount;
    const receitaSimuladaDiaristas = diariasCarroCount * sim.carroDiurno + diarisMotoCount * sim.motoDiurno + diarisBicicletaCount * sim.bicicletaDiurno;
    const receitaSimuladaTotal = receitaSimuladaMensalistas + receitaSimuladaDiaristas;
    const lucroSimulado = receitaSimuladaTotal - despesasMedia;
    const margemSimulada = receitaSimuladaTotal > 0 ? (lucroSimulado / receitaSimuladaTotal) * 100 : 0;

    // Breakeven using projected fixed expenses average (full month expected cost)
    const despesasFixasMedia = ((m0.expensesFixasProjected || 0) + (m1.expensesFixasProjected || 0) + (m2.expensesFixasProjected || 0)) / 3;
    const avgMensalidadeSimulada = mensalistasAtivos.length > 0 ? receitaSimuladaMensalistas / Math.max(mensalistasAtivos.length, 1) : sim.mensalidadeCarroDiurno;
    const breakevenSimulado = avgMensalidadeSimulada > 0 ? Math.ceil(despesasFixasMedia / avgMensalidadeSimulada) : 0;

    // Scenarios
    const scenarioPessimista = receitaSimuladaTotal * 0.85 - despesasMedia;
    const scenarioOtimista = receitaSimuladaTotal * 1.15 - despesasMedia;

    // ── AI Insights ──────────────────────────────────────────────────────────

    const [insights, setInsights] = useState<GeminiInsight[]>([]);
    const [performanceReport, setPerformanceReport] = useState<PerformanceReportIA | null>(null);
    const [pricingStrategy, setPricingStrategy] = useState<GeminiPricingStrategy | null>(null);
    const [aiGenerated, setAiGenerated] = useState(false);
    const [loadingAI, setLoadingAI] = useState(false);
    const [aiError, setAiError] = useState<string | null>(null);
    const [isCached, setIsCached] = useState(false);
    const [inflacaoIPCA, setInflacaoIPCA] = useState(4.5); // Default Brazil IPCA target/avg

    // AI Caching Logic
    const generateSnapshotFingerprint = (snap: any) => {
        // Create a unique string based on critical business metrics
        const parts = [
            snap.totalMensalistasAtivos,
            Math.round(snap.receitaTotalMedia),
            Math.round(snap.lucroMedioMensal),
            Math.round(snap.despesasFixasMensais),
            snap.mensalidadeCarroDiurno,
            snap.diariaCarro,
            snap.capacidade.carroDiurno,
            snap.capacidade.motoDiurno,
            snap.inflacaoIPCA
        ];
        return parts.join('|');
    };

    const translateAIError = (err: any) => {
        const msg = err?.message || '';
        if (msg.includes('429')) return 'Limite diário de uso da IA atingido (Quota). O simulador manual continua funcionando normalmente. Tente novamente amanhã para novos insights.';
        if (msg.includes('API key not found')) return 'Chave da IA não configurada. Verifique as configurações do servidor.';
        if (msg.includes('Safety')) return 'A IA bloqueou a resposta por segurança. Tente mudar os valores simulados.';
        if (msg.includes('fetch')) return 'Falha na conexão com os servidores do Google. Verifique sua internet.';
        return 'Ocorreu um erro ao processar os dados com a IA. Você pode continuar usando o simulador manual.';
    };

    const applyAISuggestion = () => {
        if (!pricingStrategy) return;
        setSim(pricingStrategy.sugestaoSimulacao.precos);
        setSimCounts(pricingStrategy.sugestaoSimulacao.quantidades);
        if (pricingStrategy.sugestaoSimulacao.diaristas) {
            setSimVolumeDiaristas(pricingStrategy.sugestaoSimulacao.diaristas.volumeMensal);
        }
    };

    // Helper for Heatmap calculation
    const getOccupancyForDay = (dayIndex: number, turnIndex: number) => {
        // days 0 (Sun) to 6 (Sat). We'll assume freq 5 means Mon-Fri (1-5).
        // For simplicity in simulation, if freq is 3, we fill first 3 days.
        const periods = ['manha', 'tarde', 'noite'] as const;
        const p = periods[turnIndex];
        
        const countCarro = simCounts[`${p}Carro` as keyof typeof simCounts];
        const freqCarro = simWeeklyFreq[`${p}Carro` as keyof typeof simWeeklyFreq];
        const countMoto = simCounts[`${p}Moto` as keyof typeof simCounts];
        const freqMoto = simWeeklyFreq[`${p}Moto` as keyof typeof simWeeklyFreq];

        // Is this day active for cars? (Circular fill starting Monday)
        const dayNormalized = dayIndex === 0 ? 7 : dayIndex; // 1=Mon, 7=Sun
        const carActive = dayNormalized <= freqCarro;
        const motoActive = dayNormalized <= freqMoto;

        return {
            cars: carActive ? countCarro : 0,
            motos: motoActive ? countMoto : 0,
            bikes: (dayNormalized <= simWeeklyFreq[`${p}Bicicleta` as keyof typeof simWeeklyFreq]) ? simCounts[`${p}Bicicleta` as keyof typeof simCounts] : 0,
            total: (carActive ? countCarro : 0) + (motoActive ? countMoto : 0) + ((dayNormalized <= simWeeklyFreq[`${p}Bicicleta` as keyof typeof simWeeklyFreq]) ? simCounts[`${p}Bicicleta` as keyof typeof simCounts] : 0)
        };
    };

    // Construct the snapshot for AI (and fingerprinting)
    const getFinancialSnapshot = () => {
        return {
            period: `últimos 3 meses`,
            totalMensalistasAtivos: mensalistasAtivos.length,
            mensalistasPorTurno: { manha: mensalistasManha.length, tarde: mensalistasTarde.length, noite: mensalistasNoite.length },
            mensalistasPorTipo: { carro: mensalistasCarro.length, moto: mensalistasMoto.length, bicicleta: mensalistasBicicleta.length },
            saudeMensalistas: {
                emDia: mensalistasAtivos.filter(m => m.statusPagamento === 0).length,
                atrasados: mensalistasAtivos.filter(m => m.statusPagamento === 1).length,
                inadimplentes: mensalistasAtivos.filter(m => m.statusPagamento === 2).length,
            },
            receitaMensalistasPorMes: [m2.revenueMensalistas || 0, m1.revenueMensalistas || 0, m0.revenueMensalistas || 0],
            receitaDiaristasPorMes: [m2.revenueDiaristas || 0, m1.revenueDiaristas || 0, m0.revenueDiaristas || 0],
            qtdDiariasPorMes: [m2.diariaCount || 0, m1.diariaCount || 0, m0.diariaCount || 0],
            ticketMedioDiarista: (m0.diariaCount || 0) > 0 ? (m0.revenueDiaristas || 0) / (m0.diariaCount || 1) : 0,
            diariasPorTurno: { manha: 0.5, tarde: 0.35, noite: 0.15 },
            frequenciaSemanalPorTurno: {
                manha: (simWeeklyFreq.manhaCarro + simWeeklyFreq.manhaMoto) / 2,
                tarde: (simWeeklyFreq.tardeCarro + simWeeklyFreq.tardeMoto) / 2,
                noite: (simWeeklyFreq.noiteCarro + simWeeklyFreq.noiteMoto) / 2,
            },
            capacidade: {
                carroDiurno: simCapacities.carroDiurno,
                carroNoturno: simCapacities.carroNoturno,
                motoDiurno: simCapacities.motoDiurno,
                motoNoturno: simCapacities.motoNoturno,
                bicicletaDiurno: simCapacities.vagasBicicletaDiurno,
                bicicletaNoturno: simCapacities.vagasBicicletaNoturno,
            },
            despesasFixasMensais: despesasFixasMedia,
            despesasOcasionaisMedia: ((m0.expensesOcasionais || 0) + (m1.expensesOcasionais || 0) + (m2.expensesOcasionais || 0)) / 3,
            mensalidadeCarroDiurno: prices.mensalidadeCarroDiurno,
            mensalidadeCarroNoturno: prices.mensalidadeCarroNoturno,
            mensalidadeMotoDiurno: prices.mensalidadeMotoDiurno,
            mensalidadeMotoNoturno: prices.mensalidadeMotoNoturno,
            mensalidadeBicicletaDiurno: prices.mensalidadeBicicletaDiurno,
            mensalidadeBicicletaNoturno: prices.mensalidadeBicicletaNoturno,
            diariaCarro: prices.carroDiurno,
            diariaMoto: prices.motoDiurno,
            diariaBicicleta: prices.bicicletaDiurno,
            receitaTotalMedia: receitaMediaAtual,
            lucroMedioMensal: lucroMedioAtual,
            margemMedia: margemAtual,
            crescimentoMensalistas: 0,
            pontoEquilibrio: breakevenSimulado,
            inflacaoIPCA: inflacaoIPCA
        } as FinancialSnapshot;
    };

    // Load AI Cache on Tab change or mount
    useEffect(() => {
        if (activeTab === 'ia' && !aiGenerated && !isFinancialLoading) {
            const currentSnap = getFinancialSnapshot();
            const currentFingerprint = generateSnapshotFingerprint(currentSnap);
            
            try {
                const cached = sessionStorage.getItem('simulacao_ai_cache');
                if (cached) {
                    const parsed = JSON.parse(cached);
                    if (parsed.fingerprint === currentFingerprint) {
                        setInsights(parsed.insights);
                        setPerformanceReport(parsed.performanceReport);
                        setPricingStrategy(parsed.pricingStrategy);
                        setAiGenerated(true);
                        setIsCached(true);
                    }
                }
            } catch (e) { console.warn("Erro ao ler cache da IA", e); }
        }
    }, [activeTab, isFinancialLoading]);

    const handleGenerateInsights = useCallback(async () => {
        setLoadingAI(true);
        setAiError(null);
        setIsCached(false);
        try {
            const snapshot = getFinancialSnapshot();
            const fingerprint = generateSnapshotFingerprint(snapshot);

            const [genInsights, perfReport, pStrategy] = await Promise.all([
                gerarInsightsComIA(snapshot),
                gerarRelatorioPerformanceIA(snapshot),
                gerarEstrategiaPrecosIA(snapshot)
            ]);

            setInsights(genInsights);
            setPerformanceReport(perfReport);
            setPricingStrategy(pStrategy);
            setAiGenerated(true);
            
            // Persist to session cache
            sessionStorage.setItem('simulacao_ai_cache', JSON.stringify({
                fingerprint,
                insights: genInsights,
                performanceReport: perfReport,
                pricingStrategy: pStrategy
            }));

        } catch (err: any) {
            setAiError(translateAIError(err));
        } finally {
            setLoadingAI(false);
        }
    }, [mensalistasAtivos, m0, m1, m2, prices, simCounts, simWeeklyFreq, simCapacities]);

    // ── Render ───────────────────────────────────────────────────────────────

    return (
        <div>
            <div className="page-title">
                <div className="title_left">
                    <h3>Simulação Financeira <small>Projeções e Insights Inteligentes</small></h3>
                </div>
            </div>
            <div className="clearfix"></div>

            {/* KPI Cards */}
            <div className="row">
                {[
                    { label: 'Receita Média/Mês', value: isFinancialLoading ? '...' : formatCurrency(receitaMediaAtual), icon: 'fa-money', color: '#1ABB9C', help: 'Faturamento bruto médio mensal (Mensalistas + Diárias) apurado nos últimos 3 meses.' },
                    { label: 'Lucro Médio/Mês', value: isFinancialLoading ? '...' : formatCurrency(lucroMedioAtual), icon: 'fa-line-chart', color: (lucroMedioAtual >= 0 || isFinancialLoading) ? '#1ABB9C' : '#e74c3c', help: 'Resultado final após descontar todas as despesas da receita. (Verde = Lucro, Vermelho = Prejuízo).' },
                    { label: 'Margem Média', value: isFinancialLoading ? '...' : `${margemAtual.toFixed(1)}%`, icon: 'fa-pie-chart', color: (margemAtual >= 20 || isFinancialLoading) ? '#1ABB9C' : '#f39c12', help: 'Rentabilidade percentual do negócio. Quanto maior (acima de 20%), mais eficiente é a operação.' },
                    { label: 'Ponto de Equilíbrio', value: isFinancialLoading ? '...' : `${breakevenSimulado} mensalistas`, icon: 'fa-balance-scale', color: '#3498db', help: 'Quantidade mínima de mensalistas ativos necessários para que o negócio não tenha prejuízo, considerando apenas despesas fixas.' },
                ].map((kpi, i) => (
                    <div key={i} className="col-md-3 col-sm-6">
                        <div className="x_panel" style={{ borderTop: `4px solid ${kpi.color}` }}>
                            <div className="x_content text-center py-3">
                                <i className={`fa ${kpi.icon}`} style={{ fontSize: '28px', color: kpi.color }}></i>
                                <h3 style={{ margin: '8px 0 4px', fontSize: '22px', fontWeight: 'bold', color: kpi.color }}>{kpi.value}</h3>
                                <p style={{ margin: 0, color: '#73879C', fontSize: '13px' }}>
                                    {kpi.label}
                                    <HelpInfo title={kpi.label} description={kpi.help} />
                                </p>
                                <small className="text-muted">Média últimos 3 meses</small>
                            </div>
                        </div>
                    </div>
                ))}
            </div>

            {/* Zero Capacity Alert */}
            {Object.values(simCapacities).some(v => v === 0) && (
                <div className="alert alert-warning mb-4 shadow-sm" style={{ borderLeft: '5px solid #f39c12' }}>
                    <h4 className="alert-heading"><i className="fa fa-warning"></i> Capacidade Não Definida!</h4>
                    <p className="mb-0">Alguns limites de vagas estão zerados. Projeções físicas e do Mapa de Calor usarão valores padrão (50/20) até que você cadastre as vagas reais abaixo.</p>
                </div>
            )}

            {/* Overcapacity Alert */}
            {(() => {
                const turns = ['manha', 'tarde', 'noite'];
                const over = turns.some(p => {
                    const capK = p === 'noite' ? 'carroNoturno' : 'carroDiurno';
                    const mCapK = p === 'noite' ? 'motoNoturno' : 'motoDiurno';
                    const cap = (simCapacities[capK as keyof typeof simCapacities] || 50) + (simCapacities[mCapK as keyof typeof simCapacities] || 20);
                    const total = simCounts[`${p}Carro` as keyof typeof simCounts] + simCounts[`${p}Moto` as keyof typeof simCounts];
                    return total > cap;
                });
                return over ? (
                    <div className="alert alert-danger mb-4 shadow-sm" style={{ borderLeft: '5px solid #e74c3c' }}>
                        <h4 className="alert-heading"><i className="fa fa-times-circle"></i> Alerta de Superlotação!</h4>
                        <p className="mb-0">A simulação atual excede a capacidade física em um ou mais turnos. Ajuste o volume de mensalistas ou a capacidade de vagas para cálculos realistas.</p>
                    </div>
                ) : null;
            })()}

            {/* Tabs */}
            <div className="row">
                <div className="col-md-12">
                    <ul className="nav nav-tabs" style={{ marginBottom: '0', borderBottom: 'none' }}>
                        <li className={`nav-item ${activeTab === 'simulador' ? 'active' : ''}`}>
                            <a className="nav-link" href="#" style={{ fontWeight: activeTab === 'simulador' ? 'bold' : 'normal' }}
                                onClick={e => { e.preventDefault(); setActiveTab('simulador'); }}>
                                <i className="fa fa-sliders"></i> Simulador e Projeções
                            </a>
                        </li>
                        <li className={`nav-item ${activeTab === 'ia' ? 'active' : ''}`}>
                            <a className="nav-link" href="#" style={{ fontWeight: activeTab === 'ia' ? 'bold' : 'normal' }}
                                onClick={e => { e.preventDefault(); setActiveTab('ia'); }}>
                                <i className="fa fa-magic"></i> Insights por IA (Gemini)
                                <span className="label label-success ml-2">Novo</span>
                            </a>
                        </li>
                    </ul>
                </div>
            </div>

            {/* ── TAB: SIMULADOR ── */}
            {activeTab === 'simulador' && (
                <div className="row">
                    {/* Price Sliders */}
                    <div className="col-md-6">
                        <div className="x_panel">
                            <div className="x_title">
                                <h2>
                                    <i className="fa fa-sliders text-primary"></i> Simulador de Precificação e Mercado
                                    <HelpInfo title="Simulador" description="Ajuste os valores de preço e contexto econômico para prever o lucro real e o risco de perda para a concorrência." />
                                </h2>
                                <div className="clearfix"></div>
                            </div>
                            <div className="x_content">
                                {/* Inflation & Market Context */}
                                <div className="well bg-light mb-3" style={{ borderLeft: '5px solid #3498db', padding: '10px' }}>
                                    <div className="row align-items-center">
                                        <div className="col-md-7">
                                            <label className="mb-0">Inflação Acumulada (IPCA 12m) %</label>
                                            <p className="text-muted small mb-0">Usado para calcular ganho real de poder de compra.</p>
                                        </div>
                                        <div className="col-md-5">
                                            <div className="input-group">
                                                <input type="number" className="form-control" step="0.1" 
                                                    value={inflacaoIPCA} 
                                                    onChange={e => setInflacaoIPCA(parseFloat(e.target.value))} />
                                                <span className="input-group-addon">%</span>
                                            </div>
                                        </div>
                                    </div>
                                    <div className="mt-2 d-flex align-items-center gap-2" style={{ display: 'flex', gap: '8px' }}>
                                        <span className="label label-danger"><i className="fa fa-crosshairs"></i> Cenário Competitivo</span>
                                        <small className="text-muted">Rua Grátis + Concorrente Vizinho Agressivo</small>
                                    </div>
                                </div>

                                <p className="text-muted small">Ajuste os preços e veja a projeção de receita nominal.</p>

                                {([
                                    { key: 'mensalidadeCarroDiurno', label: 'Mensalidade Carro — Diurno', min: 50, max: 500 },
                                    { key: 'mensalidadeCarroNoturno', label: 'Mensalidade Carro — Noturno', min: 50, max: 500 },
                                    { key: 'mensalidadeMotoDiurno', label: 'Mensalidade Moto — Diurno', min: 30, max: 300 },
                                    { key: 'mensalidadeMotoNoturno', label: 'Mensalidade Moto — Noturno', min: 30, max: 300 },
                                    { key: 'carroDiurno', label: 'Diária Carro', min: 2, max: 80 },
                                    { key: 'motoDiurno', label: 'Diária Moto', min: 2, max: 50 },
                                    { key: 'bicicletaDiurno', label: 'Diária Bicicleta', min: 1, max: 30 },
                                ] as Array<{ key: keyof typeof sim; label: string; min: number; max: number }>).map(s => (
                                    <div key={s.key} className="mb-3">
                                        <div className="d-flex justify-content-between align-items-center mb-1">
                                            <label className="small mb-0">{s.label}</label>
                                            <div className="d-flex align-items-center" style={{ gap: '8px' }}>
                                                <span className="text-muted small">Atual: {formatCurrency(prices[s.key])}</span>
                                                <strong style={{ color: sim[s.key] > prices[s.key] ? '#1ABB9C' : sim[s.key] < prices[s.key] ? '#e74c3c' : '#333', minWidth: '80px', textAlign: 'right' }}>
                                                    {formatCurrency(sim[s.key])}
                                                </strong>
                                                <HelpInfo title="Valor Simulado" description={`Defina o valor desejado para ${s.label.toLowerCase()} nesta simulação.`} placement="left" />
                                            </div>
                                        </div>
                                        <input type="range" className="form-range w-100" min={s.min} max={s.max} step={1}
                                            value={sim[s.key]}
                                            onChange={e => setSim({ ...sim, [s.key]: parseFloat(e.target.value) })}
                                            style={{ accentColor: '#1ABB9C' }} />
                                    </div>
                                ))}

                                <div className="text-right mt-2 d-flex justify-content-between">
                                    <button className="btn btn-sm btn-info" onClick={() => navigate('/configuracoes')}>
                                        <i className="fa fa-cog"></i> Configurar Vagas Reais
                                    </button>
                                    <HelpInfo title="Capacidade Física" description="Configure o limite real de vagas do seu pátio para que os alertas de superlotação e o mapa de calor sejam precisos." placement="top" />
                                    <button className="btn btn-sm btn-default" onClick={() => {
                                        setSim({ ...prices });
                                        setSimCapacities({ ...capacities });
                                        // Reset counts to current actuals
                                        setSimCounts({
                                            manhaCarro: mensalistasAtivos.filter(m => m.periodo === 1 && m.veiculos?.[0]?.tipo === 2).length,
                                            manhaMoto:  mensalistasAtivos.filter(m => m.periodo === 1 && m.veiculos?.[0]?.tipo === 1).length,
                                            tardeCarro: mensalistasAtivos.filter(m => m.periodo === 2 && m.veiculos?.[0]?.tipo === 2).length,
                                            tardeMoto:  mensalistasAtivos.filter(m => m.periodo === 2 && m.veiculos?.[0]?.tipo === 1).length,
                                            noiteCarro: mensalistasAtivos.filter(m => m.periodo === 3 && m.veiculos?.[0]?.tipo === 2).length,
                                            noiteMoto:  mensalistasAtivos.filter(m => m.periodo === 3 && m.veiculos?.[0]?.tipo === 1).length,
                                            manhaBicicleta: mensalistasAtivos.filter(m => m.periodo === 1 && m.veiculos?.[0]?.tipo === 3).length,
                                            tardeBicicleta: mensalistasAtivos.filter(m => m.periodo === 2 && m.veiculos?.[0]?.tipo === 3).length,
                                            noiteBicicleta: mensalistasAtivos.filter(m => m.periodo === 3 && m.veiculos?.[0]?.tipo === 3).length,
                                        });
                                        const volAvg = ((m0.diariaCount || 0) + (m1.diariaCount || 0) + (m2.diariaCount || 0)) / 3;
                                        setSimVolumeDiaristas(Math.round(volAvg));
                                    }}>
                                        <i className="fa fa-undo"></i> Restaurar Valores Atuais
                                    </button>
                                </div>
                            </div>
                        </div>

                        {/* Volume Sliders */}
                        <div className="x_panel" style={{ borderTop: '4px solid #9b59b6' }}>
                            <div className="x_title">
                                <h2>
                                    <i className="fa fa-users text-purple"></i> Simulador de Ocupação (Volume)
                                    <HelpInfo title="Volume de Clientes" description="Simule o ganho ou perda de mensalistas por turno para ver o impacto no faturamento e na lotação do pátio." />
                                </h2>
                                <div className="clearfix"></div>
                            </div>
                            <div className="x_content">
                                <p className="text-muted small">Simule a entrada ou saída de mensalistas por turno.</p>
                                
                                {([
                                    { key: 'manhaCarro', label: 'Manhã — Carros', max: 50 },
                                    { key: 'tardeCarro', label: 'Tarde — Carros', max: 50 },
                                    { key: 'noiteCarro', label: 'Noite — Carros', max: 50 },
                                    { key: 'manhaMoto',  label: 'Manhã — Motos',  max: 30 },
                                    { key: 'tardeMoto',  label: 'Tarde — Motos',  max: 30 },
                                    { key: 'noiteMoto',  label: 'Noite — Motos',  max: 30 },
                                    { key: 'manhaBicicleta', label: 'Manhã — Bikes', max: 30 },
                                    { key: 'tardeBicicleta', label: 'Tarde — Bikes', max: 30 },
                                    { key: 'noiteBicicleta', label: 'Noite — Bikes', max: 30 },
                                ] as Array<{ key: keyof typeof simCounts; label: string; max: number }>).map(s => {
                                    const actual = mensalistasAtivos.filter(m => {
                                        const p = s.key.startsWith('manha') ? 1 : s.key.startsWith('tarde') ? 2 : 3;
                                        const t = s.key.endsWith('Carro') ? 2 : 1;
                                        return m.periodo === p && m.veiculos?.[0]?.tipo === t;
                                    }).length;

                                    return (
                                        <div key={s.key} className="mb-3">
                                            <div className="d-flex justify-content-between align-items-center mb-1">
                                                <label className="small mb-0">{s.label}</label>
                                                <div className="d-flex align-items-center" style={{ gap: '8px' }}>
                                                    <span className="text-muted small">Atual: {actual}</span>
                                                    <strong style={{ color: simCounts[s.key] > actual ? '#1ABB9C' : simCounts[s.key] < actual ? '#e74c3c' : '#333', minWidth: '40px', textAlign: 'right' }}>
                                                        {simCounts[s.key]}
                                                    </strong>
                                                </div>
                                            </div>
                                            <div className="d-flex align-items-center mb-1">
                                                <small className="text-muted mr-2">Frequência: </small>
                                                <select className="form-control form-control-sm" style={{ width: '110px', height: '24px', padding: '0 5px', fontSize: '11px' }}
                                                    value={simWeeklyFreq[s.key as keyof typeof simWeeklyFreq]}
                                                    onChange={e => setSimWeeklyFreq({...simWeeklyFreq, [s.key]: parseInt(e.target.value)})}>
                                                    {[1,2,3,4,5,6,7].map(d => <option key={d} value={d}>{d} dias/semana</option>)}
                                                </select>
                                                <small className="ml-2 text-info" style={{ fontSize: '10px' }}>
                                                    {7 - simWeeklyFreq[s.key as keyof typeof simWeeklyFreq]} dias ociosos
                                                </small>
                                                <HelpInfo title="Frequência Semanal" description="Impacta o Mapa de Calor. Mensalistas que vêm menos dias liberam a vaga para outros clientes em dias alternados." placement="right" />
                                            </div>
                                            <input type="range" className="form-range w-100" min={0} max={s.max} step={1}
                                                value={simCounts[s.key]}
                                                onChange={e => setSimCounts({ ...simCounts, [s.key]: parseInt(e.target.value) })}
                                                style={{ accentColor: '#9b59b6' }} />
                                        </div>
                                    );
                                })}

                                <hr className="my-3" />
                                <div className="mb-3">
                                    <div className="d-flex justify-content-between align-items-center mb-1">
                                        <label className="small mb-0 font-weight-bold">Volume Mensal — Diaristas (Avulsos)</label>
                                        <div className="d-flex align-items-center" style={{ gap: '8px' }}>
                                            <span className="text-muted small">Média 3 meses: {Math.round(((m0.diariaCount || 0) + (m1.diariaCount || 0) + (m2.diariaCount || 0)) / 3)}</span>
                                            <strong style={{ color: simVolumeDiaristas > 0 ? '#1ABB9C' : '#333', minWidth: '40px', textAlign: 'right' }}>
                                                {simVolumeDiaristas}
                                            </strong>
                                            <HelpInfo title="Volume de Diaristas" description="Média mensal de atendimentos avulsos. O simulador inicia com a média dos últimos 3 meses para maior precisão." placement="left" />
                                        </div>
                                    </div>
                                    <input type="range" className="form-range w-100" min={0} max={Math.max(300, simVolumeDiaristas * 3)} step={5}
                                        value={simVolumeDiaristas}
                                        onChange={e => setSimVolumeDiaristas(parseInt(e.target.value))}
                                        style={{ accentColor: '#f39c12' }} />
                                    <p className="text-muted" style={{ fontSize: '10px', marginTop: '4px' }}>
                                        Ajuste o volume para ver como estratégias de marketing ou preço promocional impactam o lucro.
                                    </p>
                                </div>
                                
                                <div className="alert alert-info py-2 mt-2" style={{ fontSize: '11px' }}>
                                    <i className="fa fa-info-circle"></i> Use a IA para sugerir o cenário ideal baseado na lotação atual.
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Right panel: Projection + Heatmap + Scenarios */}
                    <div className="col-md-6">
                        {/* Heatmap Section */}
                        <div className="x_panel" style={{ borderTop: '4px solid #3498db' }}>
                            <div className="x_title">
                                <h2>
                                    <i className="fa fa-calendar text-info"></i> Mapa de Calor — Ocupação Semanal
                                    <HelpInfo title="Mapa de Calor" description="Mostra a ocupação física estimada do pátio ao longo da semana, cruzando quantidade de clientes e frequência de uso." />
                                </h2>
                                <div className="clearfix"></div>
                            </div>
                            <div className="x_content text-center">
                                <p className="text-muted small mb-3">Estimativa de lotação física por turno (Regime Semestral)</p>
                                
                                <div className="table-responsive">
                                    <table className="table table-bordered table-sm text-center" style={{ tableLayout: 'fixed', fontSize: '11px' }}>
                                        <thead>
                                            <tr className="bg-light">
                                                <th style={{ width: '60px' }}>Turno</th>
                                                {['Dom','Seg','Ter','Qua','Qui','Sex','Sab'].map(d => <th key={d}>{d}</th>)}
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {['Manhã', 'Tarde', 'Noite'].map((label, tIdx) => (
                                                <tr key={label}>
                                                    <td className="bg-light font-weight-bold">{label}</td>
                                                    {[0,1,2,3,4,5,6].map(dIdx => {
                                                        const data = getOccupancyForDay(dIdx, tIdx);
                                                        const capKey = tIdx === 2 ? 'carroNoturno' : 'carroDiurno';
                                                        const motoCapKey = tIdx === 2 ? 'motoNoturno' : 'motoDiurno';
                                                        const capacity = (simCapacities[capKey] || 50) + (simCapacities[motoCapKey] || 20); 
                                                        const pct = Math.min(1, data.total / capacity);
                                                        const color = pct > 0.95 ? '#e74c3c' : pct > 0.7 ? '#f39c12' : pct > 0.3 ? '#2ecc71' : pct > 0 ? '#82e0aa' : '#f8f9fa';
                                                        const textColor = pct > 0.9 ? '#fff' : '#333';
                                                        
                                                        return (
                                                            <td key={dIdx} style={{ background: color, color: textColor, padding: '8px 4px', position: 'relative', border: pct > 1 ? '2px solid red' : '' }}>
                                                                <div className="font-weight-bold">{data.total}</div>
                                                                {data.total > capacity && <i className="fa fa-warning text-danger" style={{position:'absolute', top:2, right:2}} title="Acima da capacidade!"></i>}
                                                                {data.total === 0 && <span className="text-muted" style={{fontSize: '9px'}}>Livre</span>}
                                                            </td>
                                                        );
                                                    })}
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                                <div className="d-flex justify-content-center mt-2 small text-muted">
                                    <div className="mr-3"><span style={{ display: 'inline-block', width: '10px', height: '10px', background: '#f8f9fa', border: '1px solid #ddd' }}></span> Vazio</div>
                                    <div className="mr-3"><span style={{ display: 'inline-block', width: '10px', height: '10px', background: '#82e0aa' }}></span> Baixa</div>
                                    <div className="mr-3"><span style={{ display: 'inline-block', width: '10px', height: '10px', background: '#2ecc71' }}></span> Média</div>
                                    <div><span style={{ display: 'inline-block', width: '10px', height: '10px', background: '#e74c3c' }}></span> Alta/Lotado</div>
                                </div>
                            </div>
                        </div>

                        {/* Projection */}
                        <div className="x_panel" style={{ borderTop: '4px solid #1ABB9C' }}>
                            <div className="x_title">
                                <h2>
                                    <i className="fa fa-calculator text-success"></i> Projeção Simulada
                                    <HelpInfo title="Projeção" description="Estimativa mensal baseada na quantidade atual de clientes multiplicada pelos novos preços simulados." />
                                </h2>
                                <div className="clearfix"></div>
                            </div>
                            <div className="x_content">
                                <div className="row text-center">
                                    <div className="col-6">
                                        <div style={{ padding: '12px', background: '#f8f9fa', borderRadius: '8px', marginBottom: '10px' }}>
                                            <div className="text-muted small">Receita Atual</div>
                                            <div style={{ fontSize: '20px', fontWeight: 'bold' }}>{isFinancialLoading ? '...' : formatCurrency(receitaMediaAtual)}</div>
                                        </div>
                                    </div>
                                    <div className="col-6">
                                        <div style={{ padding: '12px', background: receitaSimuladaTotal >= receitaMediaAtual ? '#d4edda' : '#f8d7da', borderRadius: '8px', marginBottom: '10px' }}>
                                            <div className="text-muted small">Receita Simulada</div>
                                            <div style={{ fontSize: '20px', fontWeight: 'bold', color: receitaSimuladaTotal >= (receitaMediaAtual || 0) ? '#1ABB9C' : '#e74c3c' }}>
                                                {formatCurrency(receitaSimuladaTotal)}
                                            </div>
                                        </div>
                                    </div>
                                    <div className="col-6">
                                        <div style={{ padding: '12px', background: '#f8f9fa', borderRadius: '8px' }}>
                                            <div className="text-muted small">Lucro Atual</div>
                                            <div style={{ fontSize: '18px', fontWeight: 'bold' }}>{isFinancialLoading ? '...' : formatCurrency(lucroMedioAtual)}</div>
                                        </div>
                                    </div>
                                    <div className="col-6">
                                        <div style={{ padding: '12px', background: lucroSimulado >= (lucroMedioAtual || 0) ? '#d4edda' : '#f8d7da', borderRadius: '8px' }}>
                                            <div className="text-muted small">Lucro Simulado</div>
                                            <div style={{ fontSize: '18px', fontWeight: 'bold', color: lucroSimulado >= 0 ? '#1ABB9C' : '#e74c3c' }}>
                                                {formatCurrency(lucroSimulado)}
                                            </div>
                                            <div style={{ fontSize: '10px', marginTop: '4px', borderTop: '1px solid rgba(0,0,0,0.05)', paddingTop: '4px' }}>
                                                <span className="text-muted">Real: </span>
                                                <strong style={{ color: (lucroSimulado - (receitaSimuladaTotal * (inflacaoIPCA/100/12))) > 0 ? '#27ae60' : '#c0392b' }}>
                                                    {formatCurrency(lucroSimulado - (receitaSimuladaTotal * (inflacaoIPCA/100/12)))}
                                                </strong>
                                                <HelpInfo title="Lucro Real" description="Valor após descontar o IPCA proporcional. Mostra se você está ganhando ou perdendo para a inflação." placement="bottom" />
                                            </div>
                                        </div>
                                    </div>
                                </div>
                                <div className="mt-3 p-3 bg-light rounded text-center">
                                    <small className="text-muted">Diferença projetada</small>
                                    <div style={{ fontSize: '18px', fontWeight: 'bold', color: receitaSimuladaTotal - receitaMediaAtual >= 0 ? '#1ABB9C' : '#e74c3c' }}>
                                        {receitaSimuladaTotal - (receitaMediaAtual || 0) >= 0 ? '+' : ''}{formatCurrency(receitaSimuladaTotal - receitaMediaAtual)} / mês
                                        {' '}
                                        <span style={{ fontSize: '14px' }}>
                                            ({receitaMediaAtual > 0 ? (((receitaSimuladaTotal - receitaMediaAtual) / receitaMediaAtual) * 100).toFixed(1) : '0'}%)
                                        </span>
                                        <HelpInfo title="Diferença Projetada" description="Estimativa de quanto o faturamento mensal aumentaria ou diminuiria com esta nova precificação." placement="bottom" />
                                    </div>
                                    <div className="text-muted small">Margem simulada: {margemSimulada.toFixed(1)}%</div>
                                </div>
                            </div>
                        </div>

                        {/* Breakeven */}
                        <div className="x_panel" style={{ borderTop: '4px solid #3498db' }}>
                            <div className="x_title">
                                <h2>
                                    <i className="fa fa-balance-scale text-primary"></i> Ponto de Equilíbrio
                                    <HelpInfo title="Cálculo do Equilíbrio" description="Calculado dividindo as Despesas Fixas pelo valor médio das mensalidades simuladas." />
                                </h2>
                                <div className="clearfix"></div>
                            </div>
                            <div className="x_content text-center">
                                <div style={{ fontSize: '14px', color: '#555', marginBottom: '8px' }}>
                                    Com despesas fixas de <strong>{formatCurrency(despesasFixasMedia)}/mês</strong>
                                </div>
                                <div style={{ fontSize: '32px', fontWeight: 'bold', color: '#3498db' }}>{breakevenSimulado}</div>
                                <div style={{ fontSize: '14px', color: '#73879C' }}>mensalistas necessários para cobrir custos fixos</div>
                                <div className="mt-2">
                                    {mensalistasAtivos.length >= breakevenSimulado ? (
                                        <span className="label label-success" style={{ fontSize: '12px', padding: '4px 10px' }}>
                                            ✓ Você tem {mensalistasAtivos.length} mensalistas — {mensalistasAtivos.length - breakevenSimulado} acima do equilíbrio
                                        </span>
                                    ) : (
                                        <span className="label label-danger" style={{ fontSize: '12px', padding: '4px 10px' }}>
                                            ⚠ Faltam {breakevenSimulado - mensalistasAtivos.length} mensalistas para atingir equilíbrio
                                        </span>
                                    )}
                                </div>
                            </div>
                        </div>

                        {/* Scenarios */}
                        <div className="x_panel">
                            <div className="x_title">
                                <h2>
                                    <i className="fa fa-bar-chart"></i> Cenários Projetados
                                    <HelpInfo title="Cenários" description="Variações automáticas para prever meses de alta ou baixa demanda após reajustes." />
                                </h2>
                                <div className="clearfix"></div>
                            </div>
                            <div className="x_content">
                                {[
                                    { label: '🔴 Pessimista (-15%)', value: scenarioPessimista, bg: '#f8d7da', color: '#721c24' },
                                    { label: '🟡 Neutro (tendência atual)', value: lucroSimulado, bg: '#fff3cd', color: '#856404' },
                                    { label: '🟢 Otimista (+15%)', value: scenarioOtimista, bg: '#d4edda', color: '#155724' },
                                ].map((sc, i) => (
                                    <div key={i} style={{ background: sc.bg, borderRadius: '8px', padding: '12px 15px', marginBottom: '10px' }}>
                                        <div className="d-flex justify-content-between align-items-center">
                                            <span style={{ fontWeight: 'bold', color: sc.color }}>{sc.label}</span>
                                            <span style={{ fontSize: '18px', fontWeight: 'bold', color: sc.value >= 0 ? sc.color : '#e74c3c' }}>
                                                {formatCurrency(sc.value)}/mês
                                            </span>
                                            <HelpInfo title={sc.label.split(' ')[1]} description={i === 0 ? "Previsão com queda de 15% na demanda (comum após reajustes)." : i === 2 ? "Previsão com crescimento de 15% ou novos clientes." : "Tendência baseada nos valores exatos simulados."} placement="left" />
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>

                    {/* Composition breakdown */}
                    <div className="col-md-12">
                        <div className="x_panel">
                            <div className="x_title">
                                <h2>
                                    <i className="fa fa-users"></i> Composição Atual do Negócio
                                    <HelpInfo title="Raio-X do Negócio" description="Visão detalhada da sua carteira de clientes ativos e faturamento real deste mês." />
                                </h2>
                                <div className="clearfix"></div>
                            </div>
                            <div className="x_content">
                                <div className="row text-center">
                                    {[
                                        { label: 'Total Mensalistas', value: mensalistasAtivos.length, sub: `${mensalistasCarro.length} carros, ${mensalistasMoto.length} motos`, color: '#3498db' },
                                        { label: 'Turnos', value: `${mensalistasManha.length} / ${mensalistasTarde.length} / ${mensalistasNoite.length}`, sub: 'Manhã / Tarde / Noite', color: '#9b59b6' },
                                        { label: 'Mensalidades (potencial)', value: isFinancialLoading ? '...' : formatCurrency(mrrAtual), sub: 'Receita recorrente bruta', color: '#1ABB9C', help: 'Faturamento esperado se todos os mensalistas pagarem pontualmente este mês (MRR).' },
                                        { label: 'Faturamento Diaristas', value: isFinancialLoading ? '...' : formatCurrency(m0.revenueDiaristas || 0), sub: 'Acumulado mês atual', color: '#f39c12', help: 'Valor total arrecadado com diárias avulsas desde o primeiro dia deste mês.' },
                                    ].map((item, i) => (
                                        <div key={i} className="col-md-3 col-sm-6 mb-3">
                                            <div style={{ padding: '15px', border: `2px solid ${item.color}20`, borderRadius: '8px', borderTop: `4px solid ${item.color}` }}>
                                                <div style={{ fontSize: '22px', fontWeight: 'bold', color: item.color }}>{item.value}</div>
                                                <div style={{ fontWeight: '600', fontSize: '13px' }}>{item.label}</div>
                                                <div style={{ color: '#73879C', fontSize: '12px' }}>{item.sub}</div>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* ── TAB: IA ── */}
            {activeTab === 'ia' && (
                <div className="row">
                    <div className="col-md-12">
                        <div className="x_panel">
                            <div className="x_title" style={{ background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)', borderRadius: '4px 4px 0 0' }}>
                                <h2 style={{ color: 'white' }}>
                                    <i className="fa fa-magic"></i> Análise Inteligente com Gemini AI
                                    {isCached && <span className="label label-info ml-2" style={{ fontSize: '10px', verticalAlign: 'middle', textTransform: 'uppercase', background: 'rgba(255,255,255,0.2)', border: '1px solid rgba(255,255,255,0.3)' }}>Análise Recuperada</span>}
                                    <HelpInfo title="IA do Gemini" description="Análise profunda dos dados financeiros históricos cruzando preços, custos e demanda. Esta análise permanece disponível enquanto os dados não mudarem." />
                                    <small style={{ color: 'rgba(255,255,255,0.8)', display: 'block', fontSize: '12px', marginTop: '2px' }}>
                                        Insights gerados com base nos dados históricos dos últimos 3 meses
                                    </small>
                                </h2>
                                <div className="clearfix"></div>
                            </div>
                            <div className="x_content text-center py-4">
                                {!aiGenerated && !loadingAI && (
                                    <>
                                        <div style={{ fontSize: '48px', marginBottom: '15px' }}>🤖</div>
                                        <h4>Pronto para analisar seu negócio</h4>
                                        <p className="text-muted" style={{ maxWidth: '500px', margin: '0 auto 20px' }}>
                                            O Gemini analisará os dados financeiros dos últimos 3 meses e gerará insights
                                            personalizados sobre destaques, oportunidades, riscos e sugestões de melhoria.
                                        </p>
                                        <div className="alert alert-info d-inline-block text-left" style={{ maxWidth: '500px' }}>
                                            <i className="fa fa-lock"></i> <strong>Privacidade:</strong> Apenas dados agregados e anonimizados
                                            são enviados ao Gemini. Nenhum nome de cliente, placa ou dado pessoal é transmitido.
                                            <HelpInfo title="Segurança de Dados" description="Garantimos que dados sensíveis nunca saem do seu navegador. A IA recebe apenas os totais numéricos." />
                                        </div>
                                        <br /><br />
                                        <button className="btn btn-primary btn-lg" onClick={handleGenerateInsights}>
                                            <i className="fa fa-magic"></i> Gerar Análise com IA
                                        </button>
                                    </>
                                )}

                                {loadingAI && (
                                    <div className="py-5">
                                        <div className="spinner-border text-primary mb-3" role="status" style={{ width: '3rem', height: '3rem' }}></div>
                                        <p className="text-muted">Analisando dados financeiros com Gemini AI...</p>
                                    </div>
                                )}

                                {aiError && (
                                    <div className="alert alert-danger">
                                        <i className="fa fa-exclamation-circle"></i> <strong>Erro:</strong> {aiError}
                                        <br />
                                        <button className="btn btn-sm btn-danger mt-2" onClick={handleGenerateInsights}>
                                            <i className="fa fa-retry"></i> Tentar Novamente
                                        </button>
                                    </div>
                                )}

                                {aiGenerated && (
                                    <div className="text-left mt-4 animate__animated animate__fadeIn">
                                        
                                        {/* Magic Box: Estratégia Sugerida */}
                                        {pricingStrategy && (
                                            <div className="x_panel" style={{ background: '#f0f4ff', border: '2px solid #5a67d8', marginBottom: '25px' }}>
                                                <div className="x_content py-3">
                                                    <div className="row align-items-center">
                                                        <div className="col-md-8">
                                                            <h4 style={{ color: '#5a67d8', marginBottom: '5px' }}>
                                                                <i className="fa fa-lightbulb-o"></i> Estratégia Recomendada pelo Gemini
                                                            </h4>
                                                            <p className="mb-0 text-muted">
                                                                A IA detectou oportunidades de ganho ajustando o volume e os preços por turno.
                                                                Você pode aplicar estes valores automaticamente no simulador para ver os resultados.
                                                            </p>
                                                        </div>
                                                        <div className="col-md-4 text-right">
                                                            <button className="btn btn-primary btn-lg shadow-sm" style={{ backgroundColor: '#5a67d8' }}
                                                                onClick={() => {
                                                                    applyAISuggestion();
                                                                    setActiveTab('simulador');
                                                                    window.scrollTo(0, 0);
                                                                }}>
                                                                <i className="fa fa-magic"></i> Aplicar Sugestão na Simulação
                                                            </button>
                                                        </div>
                                                    </div>
                                                </div>
                                            </div>
                                        )}

                                        <div className="row">
                                            {/* Performance Report */}
                                            {performanceReport && (
                                                <div className="col-md-12 mb-4">
                                                    <div className="card shadow-sm border-0" style={{ backgroundColor: '#1a202c', color: 'white' }}>
                                                        <div className="card-body p-4">
                                                            <div className="d-flex justify-content-between">
                                                                <h5 className="card-title text-success">
                                                                    <i className="fa fa-dashboard"></i> Relatório de Performance Operacional
                                                                </h5>
                                                                <span className="badge badge-success">Consolidado 2026</span>
                                                            </div>
                                                            <p className="mt-3 lead" style={{ fontSize: '16px' }}>{performanceReport.resumo}</p>
                                                            <div className="row mt-4">
                                                                <div className="col-md-7">
                                                                    <h6><i className="fa fa-list"></i> Pontos-Chave:</h6>
                                                                    <ul className="list-unstyled">
                                                                        {performanceReport.pontosChave.map((p, i) => (
                                                                            <li key={i} className="mb-2">
                                                                                <i className="fa fa-check-circle text-success mr-2"></i> {p}
                                                                            </li>
                                                                        ))}
                                                                    </ul>
                                                                </div>
                                                                <div className="col-md-5">
                                                                    <div className="bg-dark p-3 rounded" style={{ borderLeft: '4px solid #1ABB9C' }}>
                                                                        <h6><i className="fa fa-rocket"></i> Próximo Passo:</h6>
                                                                        <p className="mb-0 small">{performanceReport.proximosPassos}</p>
                                                                    </div>
                                                                </div>
                                                            </div>
                                                        </div>
                                                    </div>
                                                </div>
                                            )}

                                            <div className="col-md-12 mt-2">
                                                <h4 className="mb-3 font-weight-bold" style={{ color: '#2C3E50' }}>
                                                    <i className="fa fa-magic text-primary"></i> Insights de Oportunidade e Alerta
                                                </h4>
                                            </div>

                                            {insights.map((insight, i) => {
                                                const cfg = INSIGHT_CONFIG[insight.tipo] || INSIGHT_CONFIG.sugestao;
                                                return (
                                                    <div key={i} className="col-md-6 mb-3">
                                                        <div style={{
                                                            background: cfg.bg,
                                                            borderRadius: '10px',
                                                            padding: '18px',
                                                            height: '100%',
                                                            boxShadow: '0 2px 8px rgba(0,0,0,0.06)'
                                                        }}>
                                                            <div className="d-flex align-items-center mb-2">
                                                                <i className={`fa ${cfg.icon} mr-2`} style={{ fontSize: '18px', width: '24px' }}></i>
                                                                <span className="label" style={{ fontSize: '11px', background: 'rgba(0,0,0,0.1)', color: 'inherit' }}>
                                                                    {cfg.label.toUpperCase()}
                                                                </span>
                                                            </div>
                                                            <h5 style={{ margin: '0 0 8px', fontWeight: 'bold' }}>{insight.titulo}</h5>
                                                            <p style={{ margin: 0, fontSize: '14px', lineHeight: '1.5' }}>{insight.descricao}</p>
                                                        </div>
                                                    </div>
                                                );
                                            })}

                                            {/* Dynamic Pricing Section */}
                                            {pricingStrategy && (
                                                <div className="col-md-12 mt-4">
                                                    <div className="x_panel" style={{ borderLeft: '5px solid #5a67d8', background: '#f8fbff' }}>
                                                        <div className="x_content py-3">
                                                            <h4 className="mb-4 font-weight-bold text-primary">
                                                                <i className="fa fa-usd mr-2"></i> Estratégias de Preços Dinâmicos
                                                            </h4>
                                                            <div className="row">
                                                                {pricingStrategy.insights.map((str, i) => (
                                                                    <div key={i} className="col-md-4 mb-3">
                                                                        <div className="p-3 bg-white shadow-sm rounded" style={{ height: '100%', border: '1px solid #eef2f7' }}>
                                                                            <strong className="d-block mb-1 text-dark" style={{ fontSize: '15px' }}>
                                                                                <i className="fa fa-flash text-warning mr-1"></i> {str.titulo}
                                                                            </strong>
                                                                            <p className="mb-0 text-muted" style={{ fontSize: '13px', lineHeight: '1.4' }}>{str.descricao}</p>
                                                                        </div>
                                                                    </div>
                                                                ))}
                                                            </div>

                                                            {/* Market Elasticity & IPCA Real Metrics */}
                                                            <div className="row mt-4">
                                                                <div className="col-md-6">
                                                                    <div className="p-4 rounded shadow-sm" style={{ background: '#fff9f0', border: '1px solid #ffcc80' }}>
                                                                        <h5 className="font-weight-bold mb-3" style={{ color: '#e67e22' }}>
                                                                            <i className="fa fa-line-chart"></i> Potencial de Captação e Risco
                                                                        </h5>
                                                                        <div className="d-flex justify-content-between mb-4 text-center">
                                                                            <div className="p-3 bg-white rounded flex-fill mr-2" style={{ border: '1px solid #eee' }}>
                                                                                <span className="text-success h4 d-block mb-1">+{pricingStrategy.sugestaoSimulacao.analiseElasticidade.ganhoEstimadoClientes}</span>
                                                                                <small className="text-muted text-uppercase" style={{ fontSize: '10px' }}>Atração Estimada</small>
                                                                            </div>
                                                                            <div className="p-3 bg-white rounded flex-fill ml-2" style={{ border: '1px solid #eee' }}>
                                                                                <span className="text-danger h4 d-block mb-1">-{pricingStrategy.sugestaoSimulacao.analiseElasticidade.riscoPerdaClientes}</span>
                                                                                <small className="text-muted text-uppercase" style={{ fontSize: '10px' }}>Risco de Evasão</small>
                                                                            </div>
                                                                        </div>
                                                                        <div className="p-3 bg-white rounded" style={{ borderLeft: '4px solid #e67e22' }}>
                                                                            <strong>Justificativa de Valor:</strong>
                                                                            <p className="small mb-0 text-muted mt-1">{pricingStrategy.sugestaoSimulacao.analiseElasticidade.justificativaValor}</p>
                                                                        </div>
                                                                    </div>
                                                                </div>

                                                                <div className="col-md-6">
                                                                    <div className="p-4 rounded shadow-sm" style={{ background: pricingStrategy.sugestaoSimulacao.performanceReal.poderCompraVencido ? '#f0fff4' : '#fff5f5', border: `1px solid ${pricingStrategy.sugestaoSimulacao.performanceReal.poderCompraVencido ? '#68d391' : '#feb2b2'}` }}>
                                                                        <h5 className="font-weight-bold mb-3" style={{ color: pricingStrategy.sugestaoSimulacao.performanceReal.poderCompraVencido ? '#276749' : '#9b2c2c' }}>
                                                                            <i className="fa fa-shield"></i> Performance vs. Inflação (IPCA)
                                                                        </h5>
                                                                        <div className="text-center mb-4">
                                                                            <div className="py-2 px-3 d-inline-block rounded-pill mb-2" style={{ background: pricingStrategy.sugestaoSimulacao.performanceReal.poderCompraVencido ? '#c6f6d5' : '#fed7d7', fontSize: '11px', fontWeight: 'bold' }}>
                                                                                {pricingStrategy.sugestaoSimulacao.performanceReal.poderCompraVencido ? 'PROJETANDO GANHO REAL' : 'ALERTA: PERDA DE PODER DE COMPRA'}
                                                                            </div>
                                                                            <h3 className="font-weight-bold mb-0">{formatCurrency(pricingStrategy.sugestaoSimulacao.performanceReal.lucroAjustadoIPCA)}</h3>
                                                                            <small className="text-muted">Lucro real projetado após IPCA</small>
                                                                        </div>
                                                                        <div className="alert bg-white mb-0 border-0 shadow-xs" style={{ fontSize: '12px' }}>
                                                                            <i className="fa fa-info-circle text-info"></i> Esta projeção considera a inflação informada de <strong>{inflacaoIPCA}%</strong> e o cenário competitivo agressivo.
                                                                        </div>
                                                                    </div>
                                                                </div>
                                                            </div>
                                                        </div>
                                                    </div>
                                                </div>
                                            )}

                                            {/* Diarista Opportunity Card */}
                                            {pricingStrategy?.sugestaoSimulacao.diaristas && (
                                                <div className="col-md-12 mb-4">
                                                    <div className="card shadow-sm border-0" style={{ borderLeft: '6px solid #f39c12', background: '#fff9f0' }}>
                                                        <div className="card-body">
                                                            <div className="row align-items-center">
                                                                <div className="col-md-9">
                                                                    <h5 className="text-warning font-weight-bold">
                                                                        <i className="fa fa-bolt"></i> Oportunidade: Atração de Diaristas
                                                                    </h5>
                                                                    <p className="mb-0 text-muted">
                                                                        Baseado no histórico e ocupação atual, a IA recomenda um preço de 
                                                                        <strong> {formatCurrency(pricingStrategy.sugestaoSimulacao.diaristas.precoCarroSugerido || pricingStrategy.sugestaoSimulacao.precos.carroDiurno)}</strong> por diária 
                                                                        para elevar o volume para <strong>{pricingStrategy.sugestaoSimulacao.diaristas.volumeMensal}</strong> atendimentos/mês.
                                                                    </p>
                                                                </div>
                                                                <div className="col-md-3 text-right">
                                                                    <div className="bg-white p-2 rounded border">
                                                                        <div className="small text-muted">Lucro Potencial Diaristas</div>
                                                                        <div className="h4 mb-0 font-weight-bold text-warning">
                                                                            +{formatCurrency((pricingStrategy.sugestaoSimulacao.diaristas.volumeMensal * (pricingStrategy.sugestaoSimulacao.diaristas.precoCarroSugerido || prices.carroDiurno)) - (diariaCount * (prices.carroDiurno || 10)))}
                                                                        </div>
                                                                    </div>
                                                                </div>
                                                            </div>
                                                        </div>
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                        <div className="text-center mt-4">
                                            <button className="btn btn-outline-primary" onClick={handleGenerateInsights}>
                                                <i className="fa fa-refresh"></i> Gerar Nova Análise
                                            </button>
                                            <small className="text-muted ml-3">
                                                Powered by Google Gemini {' '}
                                                <i className="fa fa-lock text-success"></i> dados anonimizados
                                            </small>
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

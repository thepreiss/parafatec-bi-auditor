import { useState, useRef, useEffect, type FC } from 'react';
import { usePeriodReport } from '../hooks/usePeriodReport';
import { InvoiceReport } from '../components/InvoiceReport';
import { useAudit } from '../hooks/useAudit';
import Inputmask from 'inputmask';

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

const getLocalDateStr = (d: Date = new Date()) => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
};

const isoToBR = (iso: string) => {
    if (!iso) return '';
    const [y, m, d] = iso.split('-');
    return `${d}/${m}/${y}`;
};

const brToISO = (br: string): string => {
    if (!br || br.includes('_')) return '';
    const parts = br.split('/');
    if (parts.length !== 3 || parts.some(p => p.length < 2)) return '';
    const [d, m, y] = parts;
    if (Number(y) < 2000) return '';
    return `${y}-${m}-${d}`;
};

// ─────────────────────────────────────────────────────────────────────────────
// Quick Range Presets
// ─────────────────────────────────────────────────────────────────────────────

interface Preset { label: string; icon: string; start: string; end: string; }

const getPresets = (): Preset[] => {
    const today = new Date();
    const yesterday = new Date(today); yesterday.setDate(today.getDate() - 1);
    const weekStart = new Date(today); weekStart.setDate(today.getDate() - today.getDay() + 1);
    const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
    const lastMonthStart = new Date(today.getFullYear(), today.getMonth() - 1, 1);
    const lastMonthEnd = new Date(today.getFullYear(), today.getMonth(), 0);
    const last7 = new Date(today); last7.setDate(today.getDate() - 6);
    const last30 = new Date(today); last30.setDate(today.getDate() - 29);

    return [
        { label: 'Hoje',        icon: 'fa-sun',       start: getLocalDateStr(today),       end: getLocalDateStr(today)       },
        { label: 'Ontem',       icon: 'fa-moon',      start: getLocalDateStr(yesterday),   end: getLocalDateStr(yesterday)   },
        { label: 'Esta Semana', icon: 'fa-calendar',    start: getLocalDateStr(weekStart),   end: getLocalDateStr(today)       },
        { label: 'Últimos 7d',  icon: 'fa-clock',     start: getLocalDateStr(last7),       end: getLocalDateStr(today)       },
        { label: 'Este Mês',    icon: 'fa-calendar',  start: getLocalDateStr(monthStart),  end: getLocalDateStr(today)       },
        { label: 'Últimos 30d', icon: 'fa-bar-chart',   start: getLocalDateStr(last30),      end: getLocalDateStr(today)       },
        { label: 'Mês Anterior',icon: 'fa-archive',     start: getLocalDateStr(lastMonthStart), end: getLocalDateStr(lastMonthEnd) },
    ];
};

// ─────────────────────────────────────────────────────────────────────────────
// Component
// ─────────────────────────────────────────────────────────────────────────────

export const Reports: FC = () => {
    const today = getLocalDateStr();
    const [startDate, setStartDate] = useState(today);
    const [endDate, setEndDate]     = useState(today);
    const [activePreset, setActivePreset] = useState<string>('Hoje');

    const startRef = useRef<HTMLInputElement>(null as unknown as HTMLInputElement);
    const endRef   = useRef<HTMLInputElement>(null as unknown as HTMLInputElement);

    const { loading, report, error, fetchPeriod, clearCache } = usePeriodReport();
    const { logAction } = useAudit();

    const presets = getPresets();

    // ── Input masks ──────────────────────────────────────────────────────────
    useEffect(() => {
        const applyMask = (ref: { current: HTMLInputElement | null }, setter: (v: string) => void) => {
            if (!ref.current) return;
            Inputmask({
                mask: '99/99/9999',
                placeholder: 'DD/MM/AAAA',
                oncomplete: (e: any) => {
                    const iso = brToISO(e.target.value);
                    if (iso) setter(iso);
                },
            }).mask(ref.current);
        };
        applyMask(startRef, setStartDate);
        applyMask(endRef, setEndDate);
    }, []);

    // ── Preset handler ───────────────────────────────────────────────────────
    const applyPreset = (preset: Preset) => {
        setActivePreset(preset.label);
        setStartDate(preset.start);
        setEndDate(preset.end);

        if (startRef.current) startRef.current.value = isoToBR(preset.start);
        if (endRef.current)   endRef.current.value   = isoToBR(preset.end);

        // Remove inputmask and reapply after setting value
        setTimeout(() => {
            if (startRef.current) Inputmask({ mask: '99/99/9999', placeholder: 'DD/MM/AAAA' }).mask(startRef.current);
            if (endRef.current)   Inputmask({ mask: '99/99/9999', placeholder: 'DD/MM/AAAA' }).mask(endRef.current);
        }, 50);

        handleGenerate(preset.start, preset.end);
    };

    // ── Generate ─────────────────────────────────────────────────────────────
    const handleGenerate = (sDate?: string, eDate?: string) => {
        const s = sDate ?? (brToISO(startRef.current?.value || '') || startDate);
        const e = eDate ?? (brToISO(endRef.current?.value   || '') || endDate);
        if (s && e && s <= e) {
            fetchPeriod(s, e);
        }
    };

    const handleRefresh = () => {
        clearCache();
        handleGenerate();
    };

    // ── Export Excel ─────────────────────────────────────────────────────────
    const handleExportExcel = async () => {
        if (!report) return;
        // Dynamic import to keep bundle light
        const { exportPeriodReportToExcel } = await import('../services/ReportExcelService');
        await exportPeriodReportToExcel(report);
        await logAction('UPDATE', 'relatorio', `${report.startDate}|${report.endDate}`,
            `Exportação Excel: ${isoToBR(report.startDate)} a ${isoToBR(report.endDate)}`);
    };

    // Load today on first render
    useEffect(() => { fetchPeriod(today, today); }, []);

    return (
        <div className="reports-page-container">
            <div className="reports-page">

                {/* ── Page Title ──────────────────────────────────────────── */}
                <div className="page-title mb-3">
                    <div className="title_left">
                        <h3 className="font-weight-bold text-dark mb-0">Relatórios Operacionais</h3>
                        <p className="text-muted mb-0" style={{ fontSize: '0.9rem' }}>
                            Análise financeira detalhada com visão de nota fiscal
                        </p>
                    </div>
                </div>

                {/* ── Filter Panel ─────────────────────────────────────────── */}
                <div className="card border-0 shadow-sm mb-4" style={{ borderRadius: '14px' }}>
                    <div className="card-body p-3">
                        {/* Quick presets */}
                        <div className="mb-3">
                            <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#666', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '8px' }}>
                                Atalhos Rápidos
                            </div>
                            <div className="d-flex flex-wrap" style={{ gap: '6px' }}>
                                {presets.map(p => (
                                    <button
                                        key={p.label}
                                        className="btn btn-sm"
                                        style={{
                                            borderRadius: '20px',
                                            fontSize: '0.8rem',
                                            padding: '4px 14px',
                                            background: activePreset === p.label ? '#3498db' : '#f0f2f5',
                                            color: activePreset === p.label ? '#fff' : '#555',
                                            border: 'none',
                                            fontWeight: activePreset === p.label ? 700 : 400,
                                            transition: 'all 0.2s',
                                        }}
                                        onClick={() => applyPreset(p)}
                                    >
                                        <i className={`fa ${p.icon} mr-1`}></i>
                                        {p.label}
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* Custom date range */}
                        <div className="row align-items-end">
                            <div className="col-md-4 col-sm-6 mb-2">
                                <label className="mb-1" style={{ fontSize: '0.75rem', fontWeight: 700, color: '#666', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                                    Data Início
                                </label>
                                <div className="input-group">
                                    <div className="input-group-prepend">
                                        <span className="input-group-text bg-white border-right-0" style={{ borderRadius: '10px 0 0 10px' }}>
                                            <i className="fa fa-calendar text-primary"></i>
                                        </span>
                                    </div>
                                    <input
                                        ref={startRef}
                                        type="text"
                                        className="form-control border-left-0"
                                        defaultValue={isoToBR(today)}
                                        placeholder="DD/MM/AAAA"
                                        style={{ borderRadius: '0 10px 10px 0' }}
                                    />
                                </div>
                            </div>
                            <div className="col-md-4 col-sm-6 mb-2">
                                <label className="mb-1" style={{ fontSize: '0.75rem', fontWeight: 700, color: '#666', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                                    Data Fim
                                </label>
                                <div className="input-group">
                                    <div className="input-group-prepend">
                                        <span className="input-group-text bg-white border-right-0" style={{ borderRadius: '10px 0 0 10px' }}>
                                            <i className="fa fa-calendar text-success"></i>
                                        </span>
                                    </div>
                                    <input
                                        ref={endRef}
                                        type="text"
                                        className="form-control border-left-0"
                                        defaultValue={isoToBR(today)}
                                        placeholder="DD/MM/AAAA"
                                        style={{ borderRadius: '0 10px 10px 0' }}
                                    />
                                </div>
                            </div>
                            <div className="col-md-4 col-sm-12 mb-2">
                                <div className="d-flex" style={{ gap: '8px' }}>
                                    <button
                                        className="btn btn-primary flex-fill py-2"
                                        onClick={() => { setActivePreset(''); handleGenerate(); }}
                                        disabled={loading}
                                        style={{ borderRadius: '10px', fontWeight: 700 }}
                                    >
                                        {loading ? <i className="fa fa-spinner fa-spin mr-2"></i> : <i className="fa fa-refresh mr-2"></i>}
                                        Gerar Relatório
                                    </button>
                                    {report && (
                                        <button
                                            className="btn btn-outline-secondary py-2"
                                            onClick={handleRefresh}
                                            title="Limpar cache e recarregar dados"
                                            disabled={loading}
                                            style={{ borderRadius: '10px' }}
                                        >
                                            <i className="fa fa-refresh"></i>
                                        </button>
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                {/* ── States ───────────────────────────────────────────────── */}
                {loading && (
                    <div className="text-center py-5">
                        <i className="fa fa-spinner fa-spin fa-2x text-primary mb-3"></i>
                        <p className="text-muted">Processando dados do período...</p>
                    </div>
                )}

                {error && !loading && (
                    <div className="alert alert-danger d-flex align-items-center" style={{ borderRadius: '10px' }}>
                        <i className="fa fa-exclamation-circle fa-lg mr-3"></i>
                        <div>
                            <strong>Erro ao carregar relatório</strong>
                            <p className="mb-0 mt-1" style={{ fontSize: '0.85rem' }}>{error}</p>
                        </div>
                    </div>
                )}

                {!report && !loading && !error && (
                    <div className="text-center py-5" style={{ opacity: 0.5 }}>
                        <i className="fa fa-line-chart fa-3x text-muted mb-3"></i>
                        <h5 className="text-muted">Selecione um período e clique em Gerar Relatório</h5>
                    </div>
                )}

                {/* ── Report ──────────────────────────────────────────────── */}
                {report && !loading && (
                    <div>
                        {/* Report header */}
                        <div className="d-flex justify-content-between align-items-center mb-4">
                            <div>
                                <h5 className="font-weight-bold mb-0">
                                    <i className="fa fa-file-alt mr-2 text-muted"></i>
                                    {report.startDate === report.endDate
                                        ? `Relatório de ${isoToBR(report.startDate)}`
                                        : `Relatório: ${isoToBR(report.startDate)} a ${isoToBR(report.endDate)}`}
                                </h5>
                                <small className="text-muted">
                                    Gerado em {new Date(report.generatedAt).toLocaleString('pt-BR')}
                                    {report.summary.qtdTransacoes === 0 && (
                                        <span className="ml-2 badge badge-warning">Nenhuma transação neste período</span>
                                    )}
                                </small>
                            </div>
                            <button
                                className="btn btn-success btn-sm px-3"
                                onClick={handleExportExcel}
                                style={{ borderRadius: '8px', fontWeight: 600 }}
                            >
                                <i className="bi bi-file-earmark-excel mr-2"></i>Baixar Planilha (Excel)
                            </button>
                        </div>

                        <InvoiceReport report={report} />
                    </div>
                )}
            </div>

            <style>{`
                .reports-page-container { padding: 10px; }
                .btn:hover { transform: translateY(-1px); }
                .btn { transition: all 0.2s; }
                @media print {
                    .nav-md .container.body .right_col { margin-left: 0 !important; padding: 0 !important; }
                    .left_col, .top_nav, footer { display: none !important; }
                    body { background: #fff !important; }
                }
            `}</style>
        </div>
    );
};

import React, { useState } from 'react';
import type { PeriodReport, DayBreakdown, TransactionEntry, PaymentMethod, DayCategoryTotals } from '../hooks/usePeriodReport';
import { formatDuration } from '../lib/dateUtils';

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

const fmt = (v: number) =>
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v);

const fmtNum = (v: number) =>
    new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v);

const formatDateBR = (iso: string) => {
    if (!iso) return '';
    const [y, m, d] = iso.split('-');
    return `${d}/${m}/${y}`;
};

const formatDateLong = (iso: string) => {
    if (!iso) return '';
    const d = new Date(iso + 'T12:00:00');
    return d.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' });
};

const methodColors: Record<PaymentMethod, string> = {
    Dinheiro: '#27ae60',
    Cartão:   '#2980b9',
    PIX:      '#8e44ad',
    Outros:   '#e67e22',
    'N/A':    '#95a5a6',
};

// ─────────────────────────────────────────────────────────────────────────────
// Math Breakdown: shows every value and the sum formula
// ─────────────────────────────────────────────────────────────────────────────

const MathBreakdown: React.FC<{
    entries: TransactionEntry[];
    total: number;
    color: string;
    label: string;
}> = ({ entries, total, color, label }) => {
    if (entries.length === 0) return (
        <div style={{ padding: '8px 16px', color: '#aaa', fontSize: '0.82rem', fontStyle: 'italic' }}>
            Nenhum lançamento neste período.
        </div>
    );

    return (
        <div style={{ padding: '10px 16px 4px', background: '#fafafa', fontSize: '0.83rem' }}>
            {/* Individual values */}
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '4px', marginBottom: '6px' }}>
                {entries.map((e, i) => (
                    <React.Fragment key={e.id}>
                        {i > 0 && (
                            <span style={{ color: '#999', fontWeight: 700, fontSize: '1rem', lineHeight: 1 }}>+</span>
                        )}
                        <span
                            title={`${e.identificador} · ${e.hora} · ${e.metodo}`}
                            style={{
                                background: '#fff',
                                border: `1px solid ${color}40`,
                                borderRadius: '6px',
                                padding: '2px 8px',
                                color: '#2c3e50',
                                fontWeight: 600,
                                cursor: 'default',
                                whiteSpace: 'nowrap',
                            }}
                        >
                            {fmt(e.valor)}<span style={{ color: '#999', fontWeight: 400, fontSize: '0.75rem', marginLeft: '4px' }}>({e.identificador})</span>
                        </span>
                    </React.Fragment>
                ))}
                <span style={{ color: '#666', fontWeight: 700, fontSize: '1rem' }}> = </span>
                <span style={{ fontWeight: 900, color, fontSize: '1rem' }}>{fmt(total)}</span>
            </div>
            {/* Verification footer */}
            <div style={{ fontSize: '0.75rem', color: '#888', borderTop: '1px dashed #e0e0e0', paddingTop: '4px' }}>
                <i className="fa fa-check-circle text-success mr-1"></i>
                {label}: {entries.length} lançamento{entries.length !== 1 ? 's' : ''} · Soma = <strong>{fmt(total)}</strong>
            </div>
        </div>
    );
};

// ─────────────────────────────────────────────────────────────────────────────
// Category Section in Demonstrativo
// ─────────────────────────────────────────────────────────────────────────────

const CategorySection: React.FC<{
    label: string;
    icon: string;
    color: string;
    bg: string;
    cat: DayCategoryTotals | { qtd: number; total: number; entries: TransactionEntry[] };
    avgNote?: string;
}> = ({ label, icon, color, bg, cat, avgNote }) => {
    const [open, setOpen] = useState(false);
    const avg = cat.qtd > 0 ? cat.total / cat.qtd : 0;

    return (
        <div style={{ borderBottom: '1px solid #f0f0f0' }}>
            <div
                style={{ display: 'flex', alignItems: 'center', padding: '10px 16px', cursor: cat.qtd > 0 ? 'pointer' : 'default' }}
                onClick={() => cat.qtd > 0 && setOpen(o => !o)}
            >
                <div style={{ flex: 1 }}>
                    <span style={{ color: '#555' }}>
                        <i className={`fa ${icon} mr-2`} style={{ color }}></i>
                        {label}
                    </span>
                    {cat.qtd > 0 && (
                        <span style={{ marginLeft: '12px', fontSize: '0.78rem', color: '#888' }}>
                            {cat.qtd} lançamento{cat.qtd !== 1 ? 's' : ''}
                            {avgNote ?? (cat.qtd > 1 ? ` · Média ${fmt(avg)}/lançamento` : '')}
                        </span>
                    )}
                </div>
                <div style={{ textAlign: 'center', minWidth: '80px', color: '#aaa', fontSize: '0.82rem' }}>
                    {cat.qtd > 0 ? `${cat.qtd}×` : '—'}
                </div>
                <div style={{ minWidth: '200px', fontSize: '0.78rem', color: '#aaa', textAlign: 'center' }}>
                    {cat.qtd > 1
                        ? `${entries_formula(cat.entries)} = ${fmt(cat.total)}`
                        : cat.qtd === 1
                        ? fmt(cat.entries[0]?.valor ?? 0)
                        : '—'}
                </div>
                <div style={{ minWidth: '120px', textAlign: 'right', fontWeight: 700, color: cat.qtd > 0 ? color : '#ccc', paddingRight: '16px' }}>
                    {fmt(cat.total)}
                </div>
                {cat.qtd > 0 && (
                    <i className={`fa fa-chevron-${open ? 'up' : 'down'} text-muted ml-2`} style={{ fontSize: '0.75rem' }}></i>
                )}
            </div>
            {open && cat.qtd > 0 && (
                <div style={{ background: bg }}>
                    <MathBreakdown entries={cat.entries} total={cat.total} color={color} label={label} />
                </div>
            )}
        </div>
    );
};

// show formula "R$1 + R$2 + ..." capped at 5 items then "..."
function entries_formula(entries: TransactionEntry[]): string {
    const vals = entries.map(e => fmt(e.valor));
    if (vals.length <= 4) return vals.join(' + ');
    return vals.slice(0, 3).join(' + ') + ` + ... (${vals.length - 3} mais)`;
}

// ─────────────────────────────────────────────────────────────────────────────
// Line Item (individual transaction in day accordion)
// ─────────────────────────────────────────────────────────────────────────────

const LineItem: React.FC<{ entry: TransactionEntry; index: number }> = ({ entry, index }) => (
    <tr style={{ fontSize: '0.88rem', borderBottom: '1px solid #f0f0f0' }}>
        <td className="text-muted" style={{ width: '32px', paddingLeft: '16px' }}>{index + 1}</td>
        <td style={{ minWidth: '60px', fontWeight: 600 }}>{entry.hora}</td>
        <td>
            <span className={`badge badge-${entry.tipo === 'diarista' ? 'info' : 'primary'}`}
                style={{ fontSize: '0.72rem', verticalAlign: 'middle' }}>
                <i className={`fa ${entry.subtipo === 'noturno' ? 'fa-moon-o' : entry.subtipo === 'mensalidade' ? 'fa-user' : 'fa-sun-o'} mr-1`}></i>
                {entry.subtipo === 'diurno' ? 'Diurno' : entry.subtipo === 'noturno' ? 'Noturno' : 'Mensalidade'}
            </span>
        </td>
        <td className="font-weight-bold">{entry.identificador}</td>
        {entry.tipo === 'diarista' ? (
            <td className="text-muted" style={{ fontSize: '0.82rem' }}>
                {entry.horaEntrada ?? '--:--'} → {entry.horaSaida ?? '--:--'}
                    {entry.duracaoMinutos != null && (
                        <span className="ml-1">
                            ({formatDuration(entry.duracaoMinutos)})
                        </span>
                    )}
            </td>
        ) : (
            <td className="text-muted" style={{ fontSize: '0.82rem' }}>Registrado às {entry.horaSaida}</td>
        )}
        <td>
            <span className="badge" style={{
                backgroundColor: methodColors[entry.metodo] + '20',
                color: methodColors[entry.metodo],
                border: `1px solid ${methodColors[entry.metodo]}40`,
                fontSize: '0.78rem',
            }}>
                {entry.metodo}
            </span>
        </td>
        <td className="text-right font-weight-bold" style={{ color: '#2c3e50', paddingRight: '16px' }}>
            {fmt(entry.valor)}
        </td>
    </tr>
);

// ─────────────────────────────────────────────────────────────────────────────
// Day Card
// ─────────────────────────────────────────────────────────────────────────────

const DayCard: React.FC<{ day: DayBreakdown; index: number }> = ({ day, index }) => {
    const [open, setOpen] = useState(index === 0);
    const hasMovement = day.entries.length > 0;

    return (
        <div className="card mb-3 border-0 shadow-sm" style={{ borderRadius: '12px', overflow: 'hidden' }}>
            <div
                className="d-flex justify-content-between align-items-center px-4 py-3"
                style={{
                    cursor: hasMovement ? 'pointer' : 'default',
                    background: hasMovement ? '#fff' : '#f8f9fa',
                    borderLeft: `4px solid ${hasMovement ? '#3498db' : '#dee2e6'}`,
                }}
                onClick={() => hasMovement && setOpen(o => !o)}
            >
                <div>
                    <div className="font-weight-bold text-capitalize" style={{ fontSize: '0.95rem', color: '#2c3e50' }}>
                        {formatDateLong(day.date)}
                    </div>
                    <div className="text-muted" style={{ fontSize: '0.8rem' }}>
                        {hasMovement
                            ? `${day.entries.length} transaç${day.entries.length === 1 ? 'ão' : 'ões'} — ${day.subtotais.diurno.qtd} diurno, ${day.subtotais.noturno.qtd} noturno, ${day.subtotais.mensalidades.qtd} mensalistas`
                            : 'Sem movimento neste dia'}
                    </div>
                </div>
                <div className="d-flex align-items-center">
                    {hasMovement && (
                        <>
                            <div className="text-right d-none d-md-block mr-4" style={{ fontSize: '0.8rem', color: '#666' }}>
                                <div>Avulsos: <strong className="text-info">{fmt(day.totalDiaristas)}</strong></div>
                                <div>Mensalidades: <strong className="text-primary">{fmt(day.totalMensalistas)}</strong></div>
                            </div>
                            <div className="font-weight-bold mr-3" style={{ fontSize: '1.15rem', color: '#27ae60' }}>
                                {fmt(day.totalDia)}
                            </div>
                            <i className={`fa fa-chevron-${open ? 'up' : 'down'} text-muted`}></i>
                        </>
                    )}
                    {!hasMovement && <span className="text-muted small">R$ 0,00</span>}
                </div>
            </div>

            {open && hasMovement && (
                <div>
                    <div className="table-responsive">
                        <table className="table table-hover mb-0" style={{ fontSize: '0.88rem' }}>
                            <thead style={{ backgroundColor: '#f8f9fa' }}>
                                <tr>
                                    <th style={{ paddingLeft: '16px', fontWeight: 600, color: '#666', fontSize: '0.78rem', width: '32px' }}>#</th>
                                    <th style={{ fontWeight: 600, color: '#666', fontSize: '0.78rem' }}>Hora</th>
                                    <th style={{ fontWeight: 600, color: '#666', fontSize: '0.78rem' }}>Tipo</th>
                                    <th style={{ fontWeight: 600, color: '#666', fontSize: '0.78rem' }}>Identificador</th>
                                    <th style={{ fontWeight: 600, color: '#666', fontSize: '0.78rem' }}>Duração / Registro</th>
                                    <th style={{ fontWeight: 600, color: '#666', fontSize: '0.78rem' }}>Pagamento</th>
                                    <th className="text-right" style={{ fontWeight: 600, color: '#666', fontSize: '0.78rem', paddingRight: '16px' }}>Valor</th>
                                </tr>
                            </thead>
                            <tbody>
                                {day.entries.map((e, i) => <LineItem key={e.id} entry={e} index={i} />)}
                            </tbody>
                        </table>
                    </div>

                    {/* Day subtotals with math */}
                    <div className="px-4 py-3" style={{ background: '#f8f9fa', borderTop: '2px solid #e9ecef' }}>
                        <div className="row">
                            <div className="col-md-8">
                                <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#666', marginBottom: '8px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                                    Subtotais — Operações do Dia
                                </div>
                                <div style={{ background: '#fff', border: '1px solid #e0e0e0', borderRadius: '8px', overflow: 'hidden', marginBottom: '8px' }}>
                                    {day.subtotais.diurno.qtd > 0 && (
                                        <div style={{ padding: '6px 12px', borderBottom: '1px solid #f0f0f0', fontSize: '0.83rem' }}>
                                            <i className="fa fa-sun-o text-warning mr-1"></i>
                                            <strong>Diurno</strong>:&nbsp;
                                            {day.subtotais.diurno.entries.map((e, i) => (
                                                <span key={e.id}>{i > 0 && ' + '}<span title={e.identificador} style={{ fontWeight: 600, color: '#17a2b8' }}>{fmt(e.valor)}</span></span>
                                            ))}
                                            &nbsp;= <strong className="text-info">{fmt(day.subtotais.diurno.total)}</strong>
                                        </div>
                                    )}
                                    {day.subtotais.noturno.qtd > 0 && (
                                        <div style={{ padding: '6px 12px', borderBottom: '1px solid #f0f0f0', fontSize: '0.83rem' }}>
                                            <i className="fa fa-moon-o text-info mr-1"></i>
                                            <strong>Noturno</strong>:&nbsp;
                                            {day.subtotais.noturno.entries.map((e, i) => (
                                                <span key={e.id}>{i > 0 && ' + '}<span title={e.identificador} style={{ fontWeight: 600, color: '#17a2b8' }}>{fmt(e.valor)}</span></span>
                                            ))}
                                            &nbsp;= <strong className="text-info">{fmt(day.subtotais.noturno.total)}</strong>
                                        </div>
                                    )}
                                    {day.subtotais.mensalidades.qtd > 0 && (
                                        <div style={{ padding: '6px 12px', fontSize: '0.83rem' }}>
                                            <i className="fa fa-user text-primary mr-1"></i>
                                            <strong>Mensalidades</strong>:&nbsp;
                                            {day.subtotais.mensalidades.entries.map((e, i) => (
                                                <span key={e.id}>{i > 0 && ' + '}<span title={e.identificador} style={{ fontWeight: 600, color: '#6f42c1' }}>{fmt(e.valor)}</span></span>
                                            ))}
                                            &nbsp;= <strong className="text-primary" style={{ color: '#6f42c1' }}>{fmt(day.subtotais.mensalidades.total)}</strong>
                                        </div>
                                    )}
                                </div>
                                {/* Dia total formula */}
                                <div style={{ fontSize: '0.83rem', color: '#555', background: '#eaf6e9', border: '1px solid #b2dfdb', borderRadius: '8px', padding: '6px 12px' }}>
                                    <strong>Total do Dia</strong> = {fmt(day.totalDiaristas)} (avulsos) + {fmt(day.totalMensalistas)} (mensalidades) = <strong style={{ color: '#27ae60', fontSize: '1rem' }}>{fmt(day.totalDia)}</strong>
                                </div>
                            </div>

                            <div className="col-md-4 mt-2 mt-md-0 d-flex justify-content-end">
                                <div style={{
                                    background: '#fff',
                                    border: '2px solid #27ae60',
                                    borderRadius: '10px',
                                    padding: '10px 20px',
                                    textAlign: 'right',
                                    minWidth: '200px',
                                }}>
                                    <div style={{ fontSize: '0.75rem', color: '#666', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                                        Subtotal do Dia
                                    </div>
                                    <div style={{ fontWeight: 900, fontSize: '1.4rem', color: '#27ae60' }}>
                                        {fmt(day.totalDia)}
                                    </div>
                                    <div style={{ fontSize: '0.75rem', color: '#888' }}>
                                        {fmt(day.totalDiaristas)} + {fmt(day.totalMensalistas)}
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

// ─────────────────────────────────────────────────────────────────────────────
// Main Component
// ─────────────────────────────────────────────────────────────────────────────

interface Props {
    report: PeriodReport;
}

export const InvoiceReport: React.FC<Props> = ({ report }) => {
    const { summary, days } = report;
    const isSingleDay = report.startDate === report.endDate;
    const daysWithMovement = days.filter(d => d.entries.length > 0).length;

    return (
        <div className="invoice-report">

            {/* ── Summary Cards ─────────────────────────────────────────── */}
            <div className="row mb-4">
                <div className="col-lg-3 col-md-6 mb-3">
                    <div className="card border-0 shadow-sm h-100" style={{ borderRadius: '14px', borderLeft: '4px solid #27ae60' }}>
                        <div className="card-body p-3">
                            <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#666', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Total Geral do Período</div>
                            <div style={{ fontSize: '1.9rem', fontWeight: 900, color: '#27ae60', lineHeight: 1.1 }}>{fmt(summary.totalGeral)}</div>
                            <div className="text-muted mt-1" style={{ fontSize: '0.78rem' }}>{summary.qtdTransacoes} transaç{summary.qtdTransacoes === 1 ? 'ão' : 'ões'} registradas</div>
                        </div>
                    </div>
                </div>
                <div className="col-lg-3 col-md-6 mb-3">
                    <div className="card border-0 shadow-sm h-100" style={{ borderRadius: '14px', borderLeft: '4px solid #17a2b8' }}>
                        <div className="card-body p-3">
                            <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#666', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Receita Avulsos</div>
                            <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#17a2b8' }}>{fmt(summary.totalDiaristas)}</div>
                            <div className="text-muted" style={{ fontSize: '0.78rem' }}>
                                {summary.qtdDiaristas} veíc. · Diurno {summary.qtdDiurno}, Noturno {summary.qtdNoturno}
                            </div>
                        </div>
                    </div>
                </div>
                <div className="col-lg-3 col-md-6 mb-3">
                    <div className="card border-0 shadow-sm h-100" style={{ borderRadius: '14px', borderLeft: '4px solid #6f42c1' }}>
                        <div className="card-body p-3">
                            <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#666', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Receita Mensalidades</div>
                            <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#6f42c1' }}>{fmt(summary.totalMensalistas)}</div>
                            <div className="text-muted" style={{ fontSize: '0.78rem' }}>{summary.qtdMensalistas} pagamentos processados</div>
                        </div>
                    </div>
                </div>
                <div className="col-lg-3 col-md-6 mb-3">
                    <div className="card border-0 shadow-sm h-100" style={{ borderRadius: '14px', borderLeft: '4px solid #e67e22' }}>
                        <div className="card-body p-3">
                            <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#666', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Receita Aluguéis</div>
                            <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#e67e22' }}>{fmt(summary.totalAlugueis)}</div>
                            <div className="text-muted" style={{ fontSize: '0.78rem' }}>{summary.qtdAlugueis} pagamento{summary.qtdAlugueis !== 1 ? 's' : ''} de aluguel</div>
                        </div>
                    </div>
                </div>
                <div className="col-lg-3 col-md-6 mb-3">
                    <div className="card border-0 shadow-sm h-100" style={{ borderRadius: '14px', borderLeft: '4px solid #fd7e14' }}>
                        <div className="card-body p-3">
                            <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#666', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Média Diária</div>
                            <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#fd7e14' }}>{fmt(summary.mediaDiaria)}</div>
                            <div className="text-muted" style={{ fontSize: '0.78rem' }}>em {summary.diasComMovimento} dia{summary.diasComMovimento !== 1 ? 's' : ''} com movimento</div>
                        </div>
                    </div>
                </div>
            </div>

            {/* ── Demonstrativo de Cálculo ──────────────────────────────── */}
            <div className="card border-0 shadow-sm mb-4" style={{ borderRadius: '14px' }}>
                <div className="card-header border-0 py-3 px-4" style={{ background: '#2c3e50', borderRadius: '14px 14px 0 0' }}>
                    <h6 className="text-white mb-0 font-weight-bold">
                        <i className="fa fa-calculator mr-2"></i>
                        Demonstrativo de Cálculo — Visão Consolidada
                        <small className="ml-3 opacity-75" style={{ fontWeight: 400, fontSize: '0.78rem' }}>
                            Clique em cada linha para ver a operação detalhada
                        </small>
                    </h6>
                </div>
                <div className="card-body p-0">
                    <table className="table mb-0" style={{ fontSize: '0.88rem' }}>
                        <thead style={{ background: '#f8f9fa' }}>
                            <tr>
                                <th style={{ paddingLeft: '16px', color: '#666', fontSize: '0.78rem', fontWeight: 600 }}>Categoria</th>
                                <th className="text-center" style={{ width: '90px', color: '#666', fontSize: '0.78rem', fontWeight: 600 }}>Qtd.</th>
                                <th className="text-center" style={{ minWidth: '220px', color: '#666', fontSize: '0.78rem', fontWeight: 600 }}>Operação Matemática</th>
                                <th className="text-right pr-4" style={{ color: '#666', fontSize: '0.78rem', fontWeight: 600 }}>Subtotal</th>
                            </tr>
                        </thead>
                        <tbody>
                            {/* Avulsos section header */}
                            <tr style={{ background: '#f0f7ff' }}>
                                <td colSpan={4} className="px-4 py-2" style={{ fontWeight: 700, color: '#17a2b8', fontSize: '0.8rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                                    <i className="fa fa-car mr-2"></i> Avulsos (Diaristas)
                                </td>
                            </tr>
                        </tbody>
                    </table>

                    <CategorySection
                        label="Período Diurno"
                        icon="fa-sun-o"
                        color="#17a2b8"
                        bg="#f0f7ff"
                        cat={{ qtd: summary.qtdDiurno, total: summary.totalDiurno, entries: summary.allDiurnoEntries }}
                        avgNote={summary.qtdDiurno > 1 ? ` · Média ${fmt(summary.totalDiurno / summary.qtdDiurno)}/veíc.` : undefined}
                    />
                    <CategorySection
                        label="Período Noturno"
                        icon="fa-moon-o"
                        color="#17a2b8"
                        bg="#f0f7ff"
                        cat={{ qtd: summary.qtdNoturno, total: summary.totalNoturno, entries: summary.allNoturnoEntries }}
                        avgNote={summary.qtdNoturno > 1 ? ` · Média ${fmt(summary.totalNoturno / summary.qtdNoturno)}/veíc.` : undefined}
                    />

                    {/* Avulsos Subtotal */}
                    <div style={{ background: '#e8f4fd', borderTop: '2px solid #17a2b8', padding: '10px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span className="font-weight-bold" style={{ fontSize: '0.88rem' }}>
                            Subtotal Avulsos ({summary.qtdDiurno} Diurno + {summary.qtdNoturno} Noturno = {summary.qtdDiaristas} veículos)
                            <span style={{ fontWeight: 400, fontSize: '0.82rem', color: '#555', marginLeft: '8px' }}>
                                {fmt(summary.totalDiurno)} + {fmt(summary.totalNoturno)} = <strong className="text-info">{fmt(summary.totalDiaristas)}</strong>
                            </span>
                        </span>
                        <span className="font-weight-bold" style={{ color: '#17a2b8', fontSize: '1rem' }}>{fmt(summary.totalDiaristas)}</span>
                    </div>

                    <table className="table mb-0" style={{ fontSize: '0.88rem' }}>
                        <tbody>
                            {/* Mensalidades section header */}
                            <tr style={{ background: '#f5f0ff' }}>
                                <td colSpan={4} className="px-4 py-2" style={{ fontWeight: 700, color: '#6f42c1', fontSize: '0.8rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                                    <i className="fa fa-user mr-2"></i> Mensalidades
                                </td>
                            </tr>
                        </tbody>
                    </table>

                    <CategorySection
                        label="Pagamentos de Mensalistas"
                        icon="fa-user"
                        color="#6f42c1"
                        bg="#f5f0ff"
                        cat={{ qtd: summary.qtdMensalistas, total: summary.totalMensalistas, entries: summary.allMensalidadeEntries }}
                        avgNote={summary.qtdMensalistas > 1 ? ` · Média ${fmt(summary.totalMensalistas / summary.qtdMensalistas)}/pgto.` : undefined}
                    />

                    {/* Mensalidades Subtotal */}
                    <div style={{ background: '#ede7ff', borderTop: '2px solid #6f42c1', padding: '10px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span className="font-weight-bold" style={{ fontSize: '0.88rem' }}>
                            Subtotal Mensalidades ({summary.qtdMensalistas} pagamentos)
                        </span>
                        <span className="font-weight-bold" style={{ color: '#6f42c1', fontSize: '1rem' }}>{fmt(summary.totalMensalistas)}</span>
                    </div>

                    {/* Alugueis Section */}
                    {summary.qtdAlugueis > 0 && (<>
                        <table className="table mb-0" style={{ fontSize: '0.88rem' }}>
                            <tbody>
                                <tr style={{ background: '#fff3e0' }}>
                                    <td colSpan={4} className="px-4 py-2" style={{ fontWeight: 700, color: '#e67e22', fontSize: '0.8rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                                        <i className="fa fa-building mr-2"></i> Aluguéis
                                    </td>
                                </tr>
                            </tbody>
                        </table>
                        <CategorySection
                            label="Pagamentos de Aluguel"
                            icon="fa-building"
                            color="#e67e22"
                            bg="#fff3e0"
                            cat={{ qtd: summary.qtdAlugueis, total: summary.totalAlugueis, entries: summary.allAluguelEntries }}
                            avgNote={summary.qtdAlugueis > 1 ? ` · Média ${fmt(summary.totalAlugueis / summary.qtdAlugueis)}/pgto.` : undefined}
                        />
                        <div style={{ background: '#ffe0b2', borderTop: '2px solid #e67e22', padding: '10px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <span className="font-weight-bold" style={{ fontSize: '0.88rem' }}>
                                Subtotal Aluguéis ({summary.qtdAlugueis} pagamento{summary.qtdAlugueis !== 1 ? 's' : ''})
                            </span>
                            <span className="font-weight-bold" style={{ color: '#e67e22', fontSize: '1rem' }}>{fmt(summary.totalAlugueis)}</span>
                        </div>
                    </>)}

                    {/* Grand Total */}
                    <div style={{ background: '#2c3e50', padding: '14px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span className="text-white font-weight-bold" style={{ fontSize: '0.95rem' }}>
                            <i className="fa fa-check-circle mr-2"></i>
                            TOTAL GERAL{!isSingleDay ? ` (${formatDateBR(report.startDate)} a ${formatDateBR(report.endDate)})` : ` (${formatDateBR(report.startDate)})`}
                            <span className="ml-3" style={{ fontWeight: 400, fontSize: '0.82rem', color: '#aaa' }}>
                                = {fmt(summary.totalDiaristas)} + {fmt(summary.totalMensalistas)}{summary.totalAlugueis > 0 ? ` + ${fmt(summary.totalAlugueis)}` : ''}
                            </span>
                        </span>
                        <span className="text-white font-weight-bold" style={{ fontSize: '1.3rem' }}>{fmt(summary.totalGeral)}</span>
                    </div>
                </div>
            </div>

            {/* ── Payment Methods ───────────────────────────────────────── */}
            {summary.pagamentoBreakdown.length > 0 && (
                <div className="card border-0 shadow-sm mb-4" style={{ borderRadius: '14px' }}>
                    <div className="card-header border-0 py-3 px-4" style={{ background: '#f8f9fa', borderRadius: '14px 14px 0 0' }}>
                        <h6 className="mb-0 font-weight-bold text-dark">
                            <i className="fa fa-credit-card mr-2 text-muted"></i>
                            Breakdown por Método de Pagamento
                        </h6>
                    </div>
                    <div className="card-body p-0">
                        <table className="table mb-0" style={{ fontSize: '0.88rem' }}>
                            <thead style={{ background: '#f8f9fa' }}>
                                <tr>
                                    <th style={{ paddingLeft: '16px', fontWeight: 600, color: '#666', fontSize: '0.78rem' }}>Método</th>
                                    <th className="text-center" style={{ fontWeight: 600, color: '#666', fontSize: '0.78rem' }}>Qtd</th>
                                    <th style={{ fontWeight: 600, color: '#666', fontSize: '0.78rem', minWidth: '200px' }}>% do Total (visual)</th>
                                    <th className="text-right pr-4" style={{ fontWeight: 600, color: '#666', fontSize: '0.78rem' }}>Total</th>
                                </tr>
                            </thead>
                            <tbody>
                                {summary.pagamentoBreakdown.map(pb => {
                                    const pct = summary.totalGeral > 0 ? (pb.total / summary.totalGeral) * 100 : 0;
                                    return (
                                        <tr key={pb.metodo}>
                                            <td style={{ paddingLeft: '16px', paddingTop: '10px', paddingBottom: '10px' }}>
                                                <span className="badge" style={{
                                                    backgroundColor: methodColors[pb.metodo] + '20',
                                                    color: methodColors[pb.metodo],
                                                    border: `1px solid ${methodColors[pb.metodo]}40`,
                                                    fontSize: '0.8rem',
                                                    padding: '4px 10px',
                                                }}>
                                                    {pb.metodo}
                                                </span>
                                            </td>
                                            <td className="text-center text-muted">{pb.qtd}</td>
                                            <td>
                                                <div className="d-flex align-items-center">
                                                    <div style={{
                                                        height: '6px',
                                                        width: `${pct}%`,
                                                        maxWidth: '180px',
                                                        background: methodColors[pb.metodo],
                                                        borderRadius: '3px',
                                                        marginRight: '8px',
                                                        minWidth: '4px',
                                                    }} />
                                                    <span className="text-muted" style={{ fontSize: '0.8rem' }}>
                                                        {fmtNum(pct)}% · {fmt(pb.total)} / {fmt(summary.totalGeral)}
                                                    </span>
                                                </div>
                                            </td>
                                            <td className="text-right pr-4 font-weight-bold" style={{ color: methodColors[pb.metodo] }}>
                                                {fmt(pb.total)}
                                            </td>
                                        </tr>
                                    );
                                })}
                                <tr style={{ background: '#f8f9fa', fontWeight: 700 }}>
                                    <td style={{ paddingLeft: '16px' }}>TOTAL</td>
                                    <td className="text-center">{summary.qtdTransacoes}</td>
                                    <td className="text-muted" style={{ fontSize: '0.82rem' }}>
                                        {summary.pagamentoBreakdown.map(pb => `${fmt(pb.total)} (${pb.metodo})`).join(' + ')} = {fmt(summary.totalGeral)}
                                    </td>
                                    <td className="text-right pr-4" style={{ color: '#27ae60', fontSize: '1rem' }}>{fmt(summary.totalGeral)}</td>
                                </tr>
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {/* ── Day-by-Day ────────────────────────────────────────────── */}
            <div className="mb-3 d-flex justify-content-between align-items-center">
                <h6 className="font-weight-bold text-dark mb-0">
                    <i className="fa fa-list-alt mr-2 text-muted"></i>
                    Detalhamento Diário
                    <span className="badge badge-secondary ml-2" style={{ fontSize: '0.75rem' }}>
                        {daysWithMovement} dia{daysWithMovement !== 1 ? 's' : ''} com movimento
                    </span>
                </h6>
                <small className="text-muted">Clique no dia para expandir</small>
            </div>

            {days.map((day, i) => <DayCard key={day.date} day={day} index={i} />)}

            {/* Verification Footer */}
            <div className="text-center text-muted mt-4 py-3" style={{ borderTop: '1px solid #dee2e6', fontSize: '0.78rem' }}>
                <i className="fa fa-check-circle text-success mr-1"></i>
                Relatório gerado em {new Date(report.generatedAt).toLocaleString('pt-BR')} ·
                Total verificado: {fmt(summary.totalDiaristas)} (avulsos) + {fmt(summary.totalMensalistas)} (mensalidades){summary.totalAlugueis > 0 ? ` + ${fmt(summary.totalAlugueis)} (aluguéis)` : ''} = <strong>{fmt(summary.totalGeral)}</strong>
            </div>
        </div>
    );
};

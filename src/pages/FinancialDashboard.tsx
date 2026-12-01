import React, { useState, useEffect } from 'react';
import { useFinancialData } from '../hooks/useFinancialData';
import { useData } from '../hooks/useData';
import { Chart, registerables } from 'chart.js';
import { Link } from 'react-router-dom';
import { parseDate } from '../lib/dateUtils';

Chart.register(...registerables);

export const FinancialDashboard: React.FC = () => {
    const today = new Date();
    const [month, setMonth] = useState(today.getMonth() + 1);
    const [year, setYear] = useState(today.getFullYear());
    
    const { 
        revenueMensalistas, 
        revenueDiaristas, 
        revenueAlugueis,
        expensesFixas, 
        expensesFixasProjected,
        expensesOcasionais, 
        loading: fLoading 
    } = useFinancialData(month, year);
    const { compositeRecentPayments, allPayments: payments, aluguelPayments, diaristas, loading: dLoading } = useData();

    const loading = fLoading || dLoading;


    useEffect(() => {
        const ctx = document.getElementById('chart_plot_01') as HTMLCanvasElement;
        let chartInstance: Chart | null = null;
        
        if (ctx && !loading) {
            try {
                const months = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
                const revenueData = new Array(12).fill(0);
                const aluguelData = new Array(12).fill(0);
                
                // 1. Process Mensalista Payments
                payments.forEach(p => {
                    let date: Date | null = null;
                    if (p.timestamp) {
                        date = new Date(p.timestamp);
                    } else if (p.dataPagamento) {
                        date = parseDate(p.dataPagamento);
                    }

                    if (date && !isNaN(date.getTime()) && date.getFullYear() === year) {
                        const monthIndex = date.getMonth();
                        if (monthIndex >= 0 && monthIndex < 12) {
                            // Safeguard: Do not count "Isento" (ID 5) in revenue chart
                            if (p.formaPagamento !== 5 && p.formaPagamento !== 0) {
                                revenueData[monthIndex] += p.valorPago || 0;
                            }
                        }
                    }
                });

                // 2. Process Diarista Revenue
                diaristas.forEach(d => {
                    const date = d.saidaTimestamp ? new Date(d.saidaTimestamp) : null;
                    if (date && !isNaN(date.getTime()) && date.getFullYear() === year) {
                        // CRITICAL: Exclude mensalistas from diarista revenue
                        if (!d.mensalIstaIdRef) {
                            const monthIndex = date.getMonth();
                            revenueData[monthIndex] += d.valorCobrado || 0;
                        }
                    }
                });

                // 3. Process Aluguel Payments
                if (aluguelPayments) {
                    aluguelPayments.forEach(p => {
                        let date: Date | null = null;
                        if (p.timestamp) {
                            date = new Date(p.timestamp);
                        } else if (p.dataPagamento) {
                            date = parseDate(p.dataPagamento);
                        }

                        if (date && !isNaN(date.getTime()) && date.getFullYear() === year) {
                            const monthIndex = date.getMonth();
                            if (monthIndex >= 0 && monthIndex < 12) {
                                if (p.formaPagamento !== 5 && p.formaPagamento !== 0) {
                                    aluguelData[monthIndex] += p.valorPago || 0;
                                    revenueData[monthIndex] += p.valorPago || 0; // Somar na receita total
                                }
                            }
                        }
                    });
                }

                chartInstance = new Chart(ctx, {
                    type: 'line',
                    data: {
                        labels: months,
                        datasets: [
                            {
                                label: 'Receita Total (R$)',
                                data: revenueData,
                                borderColor: '#1ABB9C',
                                backgroundColor: 'rgba(26, 187, 156, 0.1)',
                                borderWidth: 2,
                                fill: true,
                                tension: 0.4
                            },
                            {
                                label: 'Aluguéis (R$)',
                                data: aluguelData,
                                borderColor: '#9b59b6',
                                backgroundColor: 'rgba(155, 89, 182, 0.1)',
                                borderWidth: 2,
                                fill: true,
                                tension: 0.4
                            }
                        ]
                    },
                    options: {
                        responsive: true,
                        maintainAspectRatio: false,
                        plugins: {
                            legend: { position: 'top' },
                            tooltip: {
                                callbacks: {
                                    label: (context) => `R$ ${(context.parsed.y || 0).toFixed(2)}`
                                }
                            }
                        },
                        scales: {
                            y: { 
                                beginAtZero: true,
                                ticks: {
                                    callback: (value) => `R$ ${value}`
                                }
                            },
                        }
                    }
                });
            } catch (err) {
                console.error("Chart Rendering Error:", err);
            }
        }

        return () => {
            if (chartInstance) chartInstance.destroy();
        };
    }, [loading, payments, diaristas]);


    const totalRevenue = (revenueMensalistas || 0) + (revenueDiaristas || 0) + (revenueAlugueis || 0);
    const totalExpenses = (expensesFixas || 0) + (expensesOcasionais || 0);
    const totalExpensesProjected = (expensesFixasProjected || 0) + (expensesOcasionais || 0);
    const netProfit = totalRevenue - totalExpenses;
    const netProfitProjected = totalRevenue - totalExpensesProjected;
    const roi = totalRevenue > 0 ? (netProfit / totalRevenue) * 100 : 0;

    const formatCurrency = (val: number) => `R$ ${val.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

    return (
        <div className="">
            <div className="page-title">
                <div className="title_left">
                    <h3>Painel Financeiro</h3>
                </div>
            </div>

            <div className="clearfix"></div>

            <div className="row">
                <div className="col-md-12 col-sm-12">
                    <div className="x_panel">
                        <div className="x_title d-flex justify-content-between align-items-center">
                            <h2>Visão Geral de Lucratividade <small>Contraste Receita vs Despesa</small></h2>
                            <div className="d-flex gap-2" style={{ display: 'flex', gap: '10px' }}>
                                <select className="form-control" value={month} onChange={e => setMonth(Number(e.target.value))} style={{ width: '130px' }}>
                                    {Array.from({ length: 12 }, (_, i) => (
                                        <option key={i + 1} value={i + 1}>
                                            {new Date(0, i).toLocaleString('pt-BR', { month: 'long' })}
                                        </option>
                                    ))}
                                </select>
                                <select className="form-control" value={year} onChange={e => setYear(Number(e.target.value))} style={{ width: '100px' }}>
                                    {[2024, 2025, 2026, 2027].map(y => (
                                        <option key={y} value={y}>{y}</option>
                                    ))}
                                </select>
                            </div>
                        </div>
                        <div className="x_content">
                            {loading ? (
                                <div className="text-center py-5">
                                    <i className="fa fa-spinner fa-spin fa-3x text-primary"></i>
                                    <p className="mt-2">Calculando métricas financeiras...</p>
                                </div>
                            ) : (
                                <>

                                    <div className="row" style={{ display: 'flex', flexWrap: 'wrap', marginBottom: '20px', width: '100%', margin: '0' }}>
                                        <div className="col-md-3 col-sm-6" style={{ marginBottom: '15px' }}>
                                            <div style={{ backgroundColor: '#fff', padding: '20px', border: '1px solid #E6E9ED', borderRadius: '4px', height: '100%', display: 'flex', flexDirection: 'column', textAlign: 'left', boxShadow: '0 2px 4px rgba(0,0,0,0.02)' }}>
                                                <span style={{ fontSize: '13px', color: '#73879C', textTransform: 'uppercase', fontWeight: 'bold', marginBottom: '10px' }}>
                                                    <i className="fa fa-money"></i> Receita Total
                                                </span>
                                                <small style={{display: 'block', fontSize: '10px', color: '#999', marginTop: '-8px', marginBottom: '5px'}}>Regime de Caixa (Mês Base)</small>
                                                <div style={{ fontSize: '26px', fontWeight: 'bold', color: '#26B99A', margin: '5px 0' }}>
                                                    {formatCurrency(totalRevenue)}
                                                </div>
                                                <div style={{ borderTop: '1px solid #f0f0f0', marginTop: '10px', paddingTop: '10px', fontSize: '13px', color: '#73879C' }}>
                                                    <i className="fa fa-users green pr-1"></i> <strong className="green">{formatCurrency(revenueMensalistas)}</strong> Mensalistas
                                                    <br />
                                                    <i className="fa fa-truck purple pr-1 mt-1"></i> <strong className="purple" style={{ color: '#9b59b6' }}>{formatCurrency(revenueAlugueis)}</strong> Aluguéis
                                                </div>
                                            </div>
                                        </div>
                                        <div className="col-md-3 col-sm-6" style={{ marginBottom: '15px' }}>
                                            <div style={{ backgroundColor: '#fff', padding: '20px', border: '1px solid #E6E9ED', borderRadius: '4px', height: '100%', display: 'flex', flexDirection: 'column', textAlign: 'left', boxShadow: '0 2px 4px rgba(0,0,0,0.02)' }}>
                                                <span style={{ fontSize: '13px', color: '#73879C', textTransform: 'uppercase', fontWeight: 'bold', marginBottom: '10px' }}>
                                                    <i className="fa fa-shopping-cart"></i> Despesas Totais
                                                </span>
                                                <small style={{display: 'block', fontSize: '10px', color: '#999', marginTop: '-8px', marginBottom: '5px'}}>Competência (Mês de Referência)</small>
                                                <div style={{ fontSize: '26px', fontWeight: 'bold', color: '#d9534f', margin: '5px 0' }}>
                                                    {formatCurrency(totalExpenses)} <small style={{ fontSize: '12px', fontWeight: 'normal', color: '#777' }}>Real</small>
                                                </div>
                                                <div style={{ borderTop: '1px solid #f0f0f0', marginTop: '10px', paddingTop: '10px', fontSize: '12px', color: '#73879C' }}>
                                                    <div className="d-flex justify-content-between">
                                                        <span><i className="fa fa-calculator red"></i> Fixas (Real):</span>
                                                        <strong className="red">{formatCurrency(expensesFixas)}</strong>
                                                    </div>
                                                    <div className="d-flex justify-content-between mt-1 text-muted" title="Projeção total para o mês">
                                                        <span><i className="fa fa-line-chart"></i> Previsto (Mês):</span>
                                                        <strong>{formatCurrency(totalExpensesProjected)}</strong>
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                        <div className="col-md-3 col-sm-6" style={{ marginBottom: '15px' }}>
                                            <div style={{ backgroundColor: '#fff', padding: '20px', border: '1px solid #E6E9ED', borderRadius: '4px', height: '100%', display: 'flex', flexDirection: 'column', textAlign: 'left', boxShadow: '0 2px 4px rgba(0,0,0,0.02)' }}>
                                                <span style={{ fontSize: '13px', color: '#73879C', textTransform: 'uppercase', fontWeight: 'bold', marginBottom: '10px' }}>
                                                    <i className="fa fa-bank"></i> Lucro Líquido
                                                </span>
                                                <small style={{display: 'block', fontSize: '10px', color: '#999', marginTop: '-8px', marginBottom: '5px'}}>Resultado Cruzado (Mês Base)</small>
                                                <div style={{ fontSize: '26px', fontWeight: 'bold', color: netProfit >= 0 ? '#26B99A' : '#d9534f', margin: '5px 0' }}>
                                                    {formatCurrency(netProfit || 0)}
                                                </div>
                                                <div style={{ borderTop: '1px solid #f0f0f0', marginTop: '10px', paddingTop: '10px', fontSize: '12px', color: '#73879C' }}>
                                                    <div className="d-flex justify-content-between">
                                                        <span>Resultado Real:</span>
                                                        <strong>{formatCurrency(netProfit)}</strong>
                                                    </div>
                                                    <div className="d-flex justify-content-between mt-1 text-muted">
                                                        <span>Previsto (Final):</span>
                                                        <strong>{formatCurrency(netProfitProjected)}</strong>
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                        <div className="col-md-3 col-sm-6" style={{ marginBottom: '15px' }}>
                                            <div style={{ backgroundColor: '#fff', padding: '20px', border: '1px solid #E6E9ED', borderRadius: '4px', height: '100%', display: 'flex', flexDirection: 'column', textAlign: 'left', boxShadow: '0 2px 4px rgba(0,0,0,0.02)' }}>
                                                <span style={{ fontSize: '13px', color: '#73879C', textTransform: 'uppercase', fontWeight: 'bold', marginBottom: '10px' }}>
                                                    <i className="fa fa-pie-chart"></i> Rendimento (ROI)
                                                </span>
                                                <small style={{display: 'block', fontSize: '10px', color: '#999', marginTop: '-8px', marginBottom: '5px'}}>Aproximação Bruta Mensal</small>
                                                <div style={{ fontSize: '26px', fontWeight: 'bold', color: roi >= 20 ? '#26B99A' : roi >= 0 ? '#3498db' : '#d9534f', margin: '5px 0' }}>
                                                    {(roi || 0).toFixed(1)}%
                                                </div>
                                                <div style={{ borderTop: '1px solid #f0f0f0', marginTop: '10px', paddingTop: '10px', fontSize: '13px', color: '#73879C' }}>
                                                    Eficiência no Período
                                                </div>
                                            </div>
                                        </div>
                                    </div>


                                    <div className="row mt-4">
                                        <div className="col-md-6">
                                            <div className="x_panel">
                                                <div className="x_title">
                                                    <h2>Composição de Receita <small>Valores apurados em Caixa</small></h2>
                                                    <div className="clearfix"></div>
                                                </div>
                                                <div className="x_content">
                                                    <table className="table table-bordered">
                                                        <tbody>
                                                            <tr>
                                                                <th>Mensalistas</th>
                                                                <td className="text-right">{formatCurrency(revenueMensalistas)}</td>
                                                                <td style={{ width: '40%' }}>
                                                                    <div className="progress progress_sm">
                                                                        <div className="progress-bar bg-green" role="progressbar" style={{ width: `${totalRevenue > 0 ? (revenueMensalistas / totalRevenue) * 100 : 0}%` }}></div>
                                                                    </div>
                                                                </td>
                                                            </tr>
                                                            <tr>
                                                                <th>Diaristas / Diárias</th>
                                                                <td className="text-right">{formatCurrency(revenueDiaristas)}</td>
                                                                <td>
                                                                    <div className="progress progress_sm">
                                                                        <div className="progress-bar bg-blue" role="progressbar" style={{ width: `${totalRevenue > 0 ? (revenueDiaristas / totalRevenue) * 100 : 0}%` }}></div>
                                                                    </div>
                                                                </td>
                                                            </tr>
                                                            <tr>
                                                                <th>Aluguéis de Espaço</th>
                                                                <td className="text-right">{formatCurrency(revenueAlugueis)}</td>
                                                                <td>
                                                                    <div className="progress progress_sm">
                                                                        <div className="progress-bar bg-purple" role="progressbar" style={{ width: `${totalRevenue > 0 ? (revenueAlugueis / totalRevenue) * 100 : 0}%`, backgroundColor: '#9b59b6' }}></div>
                                                                    </div>
                                                                </td>
                                                            </tr>
                                                        </tbody>
                                                    </table>
                                                </div>
                                            </div>
                                        </div>
                                        <div className="col-md-6">
                                            <div className="x_panel">
                                                <div className="x_title">
                                                    <h2>Composição de Custos <small>Apurados por Competência</small></h2>
                                                    <div className="clearfix"></div>
                                                </div>
                                                <div className="x_content">
                                                    <table className="table table-bordered">
                                                        <tbody>
                                                            <tr>
                                                                <th>Custos Fixos (Real)</th>
                                                                <td className="text-right">
                                                                    <strong>{formatCurrency(expensesFixas)}</strong>
                                                                    <div className="small text-muted" title="Projeção do mês todo">Previsto: {formatCurrency(expensesFixasProjected)}</div>
                                                                </td>
                                                                <td style={{ width: '40%' }}>
                                                                    <div className="progress progress_sm" title={`Real: ${totalExpenses > 0 ? ((expensesFixas / totalExpenses) * 100).toFixed(0) : 0}%`}>
                                                                        <div className="progress-bar bg-red" role="progressbar" style={{ width: `${totalExpensesProjected > 0 ? (expensesFixasProjected / totalExpensesProjected) * 100 : 0}%` }}></div>
                                                                    </div>
                                                                </td>
                                                            </tr>
                                                            <tr>
                                                                <th>Custos Ocasionais</th>
                                                                <td className="text-right">{formatCurrency(expensesOcasionais)}</td>
                                                                <td>
                                                                    <div className="progress progress_sm">
                                                                        <div className="progress-bar bg-orange" role="progressbar" style={{ width: `${totalExpenses > 0 ? (expensesOcasionais / totalExpenses) * 100 : 0}%` }}></div>
                                                                    </div>
                                                                </td>
                                                            </tr>
                                                        </tbody>
                                                    </table>
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="row mt-4">
                                        <div className="col-md-12">
                                            <div className="x_panel">
                                                <div className="x_title">
                                                    <h3>Atividade de Pagamentos <small>Apurado por Recebimento Real (Caixa do Ano)</small></h3>
                                                    <div className="clearfix"></div>
                                                </div>
                                                <div className="x_content">
                                                    <div id="chart_plot_01_container" style={{ height: '300px' }}>
                                                        <canvas id="chart_plot_01"></canvas>
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="row mt-4">
                                        <div className="col-md-12">
                                            <div className="x_panel">
                                                <div className="x_title">
                                                    <h2>Últimos Recebimentos <small>Fluxo de caixa recente (Unificado)</small></h2>
                                                    <div className="clearfix"></div>
                                                </div>
                                                <div className="x_content">
                                                    <div className="table-responsive">
                                                        <table className="table table-striped jambo_table bulk_action">
                                                            <thead>
                                                                <tr className="headings">
                                                                    <th className="column-title">Origem / Cliente</th>
                                                                    <th className="column-title">Referência</th>
                                                                    <th className="column-title">Valor</th>
                                                                    <th className="column-title">Data</th>
                                                                    <th className="column-title">Método</th>
                                                                    <th className="column-title no-link last text-right">Ação</th>
                                                                </tr>
                                                            </thead>
                                                            <tbody>
                                                                {compositeRecentPayments.map((p) => (
                                                                    <tr key={p.id} className="even pointer">
                                                                        <td>
                                                                            {p.tipo === 'mensalista' ? (
                                                                                <i className="fa fa-user blue" title="Mensalista"></i>
                                                                            ) : p.tipo === 'aluguel' ? (
                                                                                <i className="fa fa-truck" style={{ color: '#9b59b6' }} title="Aluguel"></i>
                                                                            ) : (
                                                                                <i className="fa fa-clock-o green" title="Diarista"></i>
                                                                            )}
                                                                            <span className="ml-2" style={{ marginLeft: '8px', fontWeight: 'bold' }}>{p.nome}</span>
                                                                        </td>
                                                                        <td>
                                                                            {p.tipo === 'mensalista' ? (
                                                                                <span className="badge bg-blue">{p.referencia}</span>
                                                                            ) : p.tipo === 'aluguel' ? (
                                                                                <span className="badge" style={{ backgroundColor: '#9b59b6' }}>{p.referencia}</span>
                                                                            ) : (
                                                                                <span className="badge bg-green">AVULSO</span>
                                                                            )}
                                                                        </td>
                                                                        <td className="font-bold" style={{ fontWeight: 'bold' }}>R$ {(p.valor || 0).toFixed(2)}</td>
                                                                        <td>{p.data}</td>
                                                                        <td>
                                                                            {p.metodo === 1 ? <span className="badge bg-info">DINHEIRO</span> :
                                                                             p.metodo === 2 ? <span className="badge bg-success">PIX</span> :
                                                                             p.metodo === 3 ? <span className="badge bg-primary">C. CRÉDITO</span> :
                                                                             p.metodo === 4 ? <span className="badge bg-secondary">C. DÉBITO</span> :
                                                                             <span className="badge bg-dark">ISENTO</span>}
                                                                        </td>
                                                                        <td className="last text-right">
                                                                            {p.tipo === 'mensalista' && p.mensalistaId && (
                                                                                <Link to={`/mensalistas/perfil/${p.mensalistaId}`} className="btn btn-xs btn-primary">
                                                                                    <i className="fa fa-search"></i> Ver
                                                                                </Link>
                                                                            )}
                                                                        </td>
                                                                    </tr>
                                                                ))}
                                                            </tbody>
                                                        </table>
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </>
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

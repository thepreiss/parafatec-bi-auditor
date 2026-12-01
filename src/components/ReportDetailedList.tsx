import React from 'react';
import type { DayReport, ReportItem } from '../hooks/useDailyReport';

interface Props {
    report: DayReport;
    compareReport?: DayReport | null;
}

const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);
};

export const ReportDetailedList: React.FC<Props> = ({ report, compareReport }) => {

    const renderDeltaBadge = (current: number, previous: number) => {
        if (!compareReport) return null;
        
        let delta = 0;
        if (previous > 0) {
            delta = ((current - previous) / previous) * 100;
        } else if (current > 0) {
            delta = 100;
        }

        const isPositive = delta > 0;
        const isNegative = delta < 0;

        let colorStyle = { backgroundColor: '#17a2b8', color: '#fff' }; // Blue (Equal)
        if (isPositive) colorStyle = { backgroundColor: '#28a745', color: '#fff' }; // Green
        if (isNegative) colorStyle = { backgroundColor: '#dc3545', color: '#fff' }; // Red

        return (
            <span className="badge ml-2" style={{ ...colorStyle, fontSize: '0.75rem', fontWeight: 900 }}>
                {delta > 0 ? '+' : ''}{delta.toFixed(1)}%
            </span>
        );
    };
    
    const renderTable = (list: ReportItem[], type: 'mensalista' | 'diarista') => {
        if (list.length === 0) {
            return <p className="text-muted p-3 mb-0">Nenhum registro encontrado para este período.</p>;
        }

        return (
            <div className="table-responsive m-0">
                <table className="table table-striped jambo_table bulk_action mb-0">
                    <thead>
                        <tr className="headings">
                            <th className="column-title">{type === 'mensalista' ? 'Nome' : 'Placa'}</th>
                            <th className="column-title">Entrada</th>
                            <th className="column-title">Pagamento/Saída</th>
                            <th className="column-title">Método</th>
                            <th className="column-title text-right">Valor</th>
                        </tr>
                    </thead>
                    <tbody>
                        {list.map((item, index) => (
                            <tr key={index} className={index % 2 === 0 ? 'even pointer' : 'odd pointer'}>
                                <td>{type === 'mensalista' ? item.nome : item.placa}</td>
                                <td>{item.horaEntrada || '--:--'}</td>
                                <td>{item.horaSaida || '--:--'}</td>
                                <td>{item.metodo}</td>
                                <td className="text-right font-weight-bold text-dark">{formatCurrency(item.valor)}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        );
    };

    const sections = [
        { id: 'mensalistas', title: 'Pagamentos de Mensalistas', data: report.mensalistasList, compareData: compareReport?.mensalistasList || [], type: 'mensalista' as const },
        { id: 'diurno', title: 'Movimento Diurno (Avulsos)', data: report.diurnoList, compareData: compareReport?.diurnoList || [], type: 'diarista' as const },
        { id: 'noturno', title: 'Movimento Noturno (Avulsos)', data: report.noturnoList, compareData: compareReport?.noturnoList || [], type: 'diarista' as const },
        { id: 'integral', title: 'Movimento Integral (Avulsos)', data: report.integralList, compareData: compareReport?.integralList || [], type: 'diarista' as const }
    ];

    return (
        <div className="accordion" id={`accordion-${report.date.replace(/-/g, '')}`} role="tablist" aria-multiselectable="true">
            {sections.map((sec) => {
                const totalVal = sec.data.reduce((acc, curr) => acc + curr.valor, 0);
                const compareTotalVal = sec.compareData.reduce((acc, curr) => acc + curr.valor, 0);
                
                const headingId = `heading-${sec.id}-${report.date}`;
                const collapseId = `collapse-${sec.id}-${report.date}`;
                
                return (
                    <div className="panel" key={sec.id}>
                        <a className="panel-heading collapsed" role="tab" id={headingId} data-toggle="collapse" data-parent={`#accordion-${report.date.replace(/-/g, '')}`} href={`#${collapseId}`} aria-expanded="false" aria-controls={collapseId}>
                            <div className="d-flex justify-content-between align-items-center w-100">
                                <h4 className="panel-title mb-0">
                                    <i className="fa fa-list-ul mr-2"></i>
                                    {sec.title}
                                    <span className="badge badge-secondary ml-2" style={{ color: '#333', backgroundColor: '#e9ecef', border: '1px solid #ccc' }}>
                                        {sec.data.length}
                                    </span>
                                    {renderDeltaBadge(sec.data.length, sec.compareData.length)}
                                </h4>
                                <div className="ml-auto d-flex align-items-center">
                                    {renderDeltaBadge(totalVal, compareTotalVal)}
                                    <span className="font-weight-bold ml-2 mr-3 text-success" style={{ fontSize: '1.1rem', textShadow: '0 0 1px rgba(0,0,0,0.1)' }}>
                                        {formatCurrency(totalVal)}
                                    </span>
                                </div>
                            </div>
                        </a>
                        <div id={collapseId} className="panel-collapse collapse in print-expanded" role="tabpanel" aria-labelledby={headingId}>
                            <div className="panel-body p-0">
                                {renderTable(sec.data, sec.type)}
                            </div>
                        </div>
                    </div>
                );
            })}
        </div>
    );
};

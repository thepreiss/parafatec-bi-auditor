import ExcelJS from 'exceljs';
import { saveAs } from 'file-saver';
import type { PeriodReport } from '../hooks/usePeriodReport';
import type { DayReport } from '../hooks/useDailyReport';

const formatDateBR = (iso: string) => {
    if (!iso || !iso.includes('-')) return iso;
    const [y, m, d] = iso.split('-');
    return `${d}/${m}/${y}`;
};

const roundCents = (v: number) => Math.round(v * 100) / 100;

// ─────────────────────────────────────────────────────────────────────────────
// New: Period Report Export
// ─────────────────────────────────────────────────────────────────────────────

export const exportPeriodReportToExcel = async (report: PeriodReport) => {
    const wb = new ExcelJS.Workbook();
    wb.creator = 'ParaFatec Migration';
    wb.created = new Date();

    const { summary } = report;
    const isSingleDay = report.startDate === report.endDate;
    const periodoLabel = isSingleDay
        ? formatDateBR(report.startDate)
        : `${formatDateBR(report.startDate)} a ${formatDateBR(report.endDate)}`;

    // ── STYLES ─────────────────────────────────────────────────────────────
    const headerFill = (color: string): ExcelJS.Fill => ({
        type: 'pattern', pattern: 'solid', fgColor: { argb: color }
    });
    const boldFont = (color = '000000', size = 11): Partial<ExcelJS.Font> => ({
        bold: true, color: { argb: color }, size
    });
    const borderAll: Partial<ExcelJS.Borders> = {
        top: { style: 'thin' }, bottom: { style: 'thin' },
        left: { style: 'thin' }, right: { style: 'thin' }
    };
    const currencyFmt = 'R$ #,##0.00';

    // ╔═════════════════════════════════════════════════════════════════════╗
    // ║  ABA 1: RESUMO EXECUTIVO                                           ║
    // ╚═════════════════════════════════════════════════════════════════════╝
    const shResumo = wb.addWorksheet('Resumo Executivo');
    shResumo.columns = [
        { key: 'a', width: 38 },
        { key: 'b', width: 22 },
        { key: 'c', width: 22 },
        { key: 'd', width: 18 },
    ];

    // Title block
    const titleRow = shResumo.addRow(['RELATÓRIO OPERACIONAL DE ESTACIONAMENTO']);
    titleRow.font = boldFont('FFFFFF', 16);
    titleRow.fill = headerFill('FF2C3E50');
    titleRow.height = 32;
    titleRow.alignment = { vertical: 'middle' };
    shResumo.mergeCells('A1:D1');

    shResumo.addRow(['Período:', periodoLabel, '', 'Sistema: ParaFatec Migration']);
    shResumo.addRow(['Gerado em:', new Date(report.generatedAt).toLocaleString('pt-BR')]);
    shResumo.addRow([]);

    // ── Summary metrics ──────────────────────────────────────────────────
    const secHeader = (label: string) => {
        const r = shResumo.addRow([label]);
        r.font = boldFont('FFFFFF', 11);
        r.fill = headerFill('FF3498DB');
        shResumo.mergeCells(`A${r.number}:D${r.number}`);
    };

    secHeader('TOTAIS FINANCEIROS');
    const addMetric = (label: string, value: number, note?: string) => {
        const r = shResumo.addRow([label, value, note || '']);
        r.getCell(2).numFmt = currencyFmt;
        r.getCell(2).font = boldFont('1A5276');
        r.border = borderAll;
    };
    addMetric('Total Geral do Período', summary.totalGeral);
    addMetric('Receita Avulsos (Diaristas)', summary.totalDiaristas, `${summary.qtdDiaristas} veículos`);
    addMetric('  → Período Diurno', summary.totalDiurno, `${summary.qtdDiurno} veículos`);
    addMetric('  → Período Noturno', summary.totalNoturno, `${summary.qtdNoturno} veículos`);
    addMetric('Receita Mensalidades', summary.totalMensalistas, `${summary.qtdMensalistas} pagamentos`);
    addMetric('Receita Aluguéis', summary.totalAlugueis, `${summary.qtdAlugueis} pagamento${summary.qtdAlugueis !== 1 ? 's' : ''}`);
    shResumo.addRow([]);


    secHeader('INDICADORES DO PERÍODO');
    const addIndicator = (label: string, value: string | number) => {
        const r = shResumo.addRow([label, value]);
        r.border = borderAll;
    };
    addIndicator('Dias com Movimento', summary.diasComMovimento);
    addIndicator('Total de Transações', summary.qtdTransacoes);
    addIndicator('Média de Receita por Dia', summary.mediaDiaria);
    shResumo.getRow(shResumo.lastRow!.number).getCell(2).numFmt = currencyFmt;
    addIndicator('Ticket Médio (Diaristas)',
        summary.qtdDiaristas > 0
            ? roundCents(summary.totalDiaristas / summary.qtdDiaristas)
            : 0);
    shResumo.getRow(shResumo.lastRow!.number).getCell(2).numFmt = currencyFmt;

    shResumo.addRow([]);
    secHeader('PAGAMENTOS POR MÉTODO');
    const mhRow = shResumo.addRow(['Método', 'Qtd.', 'Total', '% do Total']);
    mhRow.font = boldFont('000000');
    mhRow.fill = headerFill('FFD6EAF8');
    summary.pagamentoBreakdown.forEach(pb => {
        const pct = summary.totalGeral > 0 ? ((pb.total / summary.totalGeral) * 100).toFixed(2) + '%' : '0%';
        const r = shResumo.addRow([pb.metodo, pb.qtd, pb.total, pct]);
        r.getCell(3).numFmt = currencyFmt;
        r.border = borderAll;
    });
    const totalR = shResumo.addRow(['TOTAL', summary.qtdTransacoes, summary.totalGeral, '100%']);
    totalR.font = boldFont();
    totalR.fill = headerFill('FFD5F5E3');
    totalR.getCell(3).numFmt = currencyFmt;

    // ╔═════════════════════════════════════════════════════════════════════╗
    // ║  ABA 2: DETALHAMENTO POR TRANSAÇÃO                                 ║
    // ╚═════════════════════════════════════════════════════════════════════╝
    const shDetail = wb.addWorksheet('Detalhamento Transações');
    shDetail.columns = [
        { header: 'Data',           key: 'data',    width: 14 },
        { header: 'Hora',           key: 'hora',    width: 10 },
        { header: 'Tipo',           key: 'tipo',    width: 14 },
        { header: 'Período',        key: 'periodo', width: 14 },
        { header: 'Identificador',  key: 'ident',   width: 28 },
        { header: 'Entrada',        key: 'entrada', width: 10 },
        { header: 'Saída',          key: 'saida',   width: 10 },
        { header: 'Duração (min)',   key: 'duracao', width: 14 },
        { header: 'Método Pagto.',  key: 'metodo',  width: 18 },
        { header: 'Valor (R$)',     key: 'valor',   width: 16 },
    ];
    const dh = shDetail.getRow(1);
    dh.font = boldFont('FFFFFF');
    dh.fill = headerFill('FF2C3E50');
    dh.height = 20;

    const subtipoLabel: Record<string, string> = {
        diurno: 'Diurno', noturno: 'Noturno', integral: 'Integral', mensalidade: 'Mensalidade',
    };

    report.allEntries.forEach(e => {
        const r = shDetail.addRow({
            data:    formatDateBR(e.date),
            hora:    e.hora,
            tipo:    e.tipo === 'diarista' ? 'Avulso' : 'Mensalista',
            periodo: subtipoLabel[e.subtipo] ?? e.subtipo,
            ident:   e.identificador,
            entrada: e.horaEntrada ?? '',
            saida:   e.horaSaida ?? '',
            duracao: e.duracaoMinutos ?? '',
            metodo:  e.metodo,
            valor:   e.valor,
        });
        r.getCell('valor').numFmt = currencyFmt;
        r.border = borderAll;

        // Colour-code rows by type
        if (e.tipo === 'mensalista') {
            r.fill = headerFill('FFF5EEF8'); // light purple
        }
    });

    // ── Totals footer ─────────────────────────────────────────────────────
    shDetail.addRow([]);
    const tRow = shDetail.addRow({
        ident: `TOTAL (${report.allEntries.length} transações)`,
        valor: summary.totalGeral,
    });
    tRow.font = boldFont('000000', 12);
    tRow.fill = headerFill('FFD5F5E3');
    tRow.getCell('valor').numFmt = currencyFmt;

    // ╔═════════════════════════════════════════════════════════════════════╗
    // ║  ABA 3: SUBTOTAIS DIÁRIOS                                          ║
    // ╚═════════════════════════════════════════════════════════════════════╝
    const shDaily = wb.addWorksheet('Subtotais Diários');
    shDaily.columns = [
        { header: 'Data',           key: 'data',     width: 16 },
        { header: 'Qtd. Diurno',    key: 'qDiurno',  width: 14 },
        { header: 'R$ Diurno',      key: 'vDiurno',  width: 16 },
        { header: 'Qtd. Noturno',   key: 'qNot',     width: 14 },
        { header: 'R$ Noturno',     key: 'vNot',     width: 16 },
        { header: 'Qtd. Mensalist.',key: 'qMens',    width: 16 },
        { header: 'R$ Mensalist.',  key: 'vMens',    width: 16 },
        { header: 'Total Diaristas',key: 'tDiar',    width: 18 },
        { header: 'Total Mensalist.',key: 'tMens',   width: 18 },
        { header: 'TOTAL DIA',      key: 'tDia',     width: 18 },
    ];
    const dhd = shDaily.getRow(1);
    dhd.font = boldFont('FFFFFF');
    dhd.fill = headerFill('FF2C3E50');
    dhd.height = 20;

    const currCols = ['vDiurno','vNot','vMens','tDiar','tMens','tDia'];
    let sumDiar = 0, sumMens = 0, sumTotal = 0;

    report.days.forEach(day => {
        const { subtotais } = day;
        const r = shDaily.addRow({
            data:    formatDateBR(day.date),
            qDiurno: subtotais.diurno.qtd,
            vDiurno: subtotais.diurno.total,
            qNot:    subtotais.noturno.qtd,
            vNot:    subtotais.noturno.total,
            qMens:   subtotais.mensalidades.qtd,
            vMens:   subtotais.mensalidades.total,
            tDiar:   day.totalDiaristas,
            tMens:   day.totalMensalistas,
            tDia:    day.totalDia,
        });
        currCols.forEach(k => { r.getCell(k).numFmt = currencyFmt; });
        r.border = borderAll;
        if (day.entries.length === 0) r.fill = headerFill('FFF9F9F9');

        sumDiar  = roundCents(sumDiar + day.totalDiaristas);
        sumMens  = roundCents(sumMens + day.totalMensalistas);
        sumTotal = roundCents(sumTotal + day.totalDia);
    });

    // Totals row
    const dtRow = shDaily.addRow({
        data: 'TOTAL DO PERÍODO', tDiar: sumDiar, tMens: sumMens, tDia: sumTotal,
    });
    dtRow.font = boldFont('000000', 12);
    dtRow.fill = headerFill('FFD5F5E3');
    currCols.forEach(k => { dtRow.getCell(k).numFmt = currencyFmt; });

    // ╔═════════════════════════════════════════════════════════════════════╗
    // ║  ABA 4: DETALHAMENTO COMPLETO (DADOS BRUTOS)                       ║
    // ╚═════════════════════════════════════════════════════════════════════╝
    const shFull = wb.addWorksheet('Detalhamento Completo');
    shFull.columns = [
        { header: 'ID Transação',    key: 'id',      width: 25 },
        { header: 'Data',           key: 'data',    width: 14 },
        { header: 'Hora',           key: 'hora',    width: 10 },
        { header: 'Tipo Registro',  key: 'tipo',    width: 15 },
        { header: 'Placa',          key: 'placa',   width: 12 },
        { header: 'Veículo',        key: 'vTipo',   width: 12 },
        { header: 'Nome/Identif.',  key: 'nome',    width: 30 },
        { header: 'Celular',        key: 'cel',     width: 18 },
        { header: 'Telefone',       key: 'tel',     width: 18 },
        { header: 'Endereço',       key: 'end',     width: 25 },
        { header: 'Nº',             key: 'num',     width: 8 },
        { header: 'Bairro',         key: 'bairro',  width: 18 },
        { header: 'Cidade (IBGE)',  key: 'cibge',   width: 14 },
        { header: 'Curso',          key: 'curso',   width: 20 },
        { header: 'Semestre',       key: 'sem',     width: 10 },
        { header: 'Entrada',        key: 'ent',     width: 12 },
        { header: 'Saída',          key: 'saida',   width: 12 },
        { header: 'Duração (min)',   key: 'dur',     width: 14 },
        { header: 'Mês Ref.',       key: 'mRef',    width: 10 },
        { header: 'Ano Ref.',       key: 'aRef',    width: 10 },
        { header: 'Método Pagto.',  key: 'metodo',  width: 18 },
        { header: 'Valor Pago (R$)',key: 'valor',   width: 16 },
        { header: 'Observações',    key: 'obs',     width: 30 },
    ];
    const fh = shFull.getRow(1);
    fh.font = boldFont('FFFFFF');
    fh.fill = headerFill('FF16A085'); // Greenish
    fh.height = 20;

    const courseMap: Record<number, string> = {
        1: "ADS", 2: "Gestão Empresarial", 3: "Jogos Digitais", 4: "Logística",
        5: "Produção Têxtil", 6: "Segurança da Informação", 7: "Têxtil e Moda", 8: "Outros"
    };
    const fpMap: Record<number, string> = {
        1: "Dinheiro", 2: "Pix", 3: "CC", 4: "CD", 5: "Isento"
    };

    report.allEntries.forEach(e => {
        shFull.addRow({
            id:      e.id,
            data:    formatDateBR(e.date),
            hora:    e.hora,
            tipo:    e.tipo === 'diarista' ? 'Avulso' : 'Mensalista',
            placa:   e.placa || (e.tipo === 'diarista' ? e.identificador : ''),
            vTipo:   e.veiculoTipo === 1 ? 'Moto' : (e.veiculoTipo === 2 ? 'Carro' : (e.veiculoTipo === 3 ? 'Bicicleta' : '')),
            nome:    e.tipo === 'mensalista' ? e.identificador : '',
            cel:     e.celular || '',
            tel:     e.telefone || '',
            end:     e.endereco || '',
            num:     e.numero || '',
            bairro:  e.bairro || '',
            cibge:   e.cidadeIbge || '',
            curso:   e.curso ? courseMap[e.curso] || e.curso : '',
            sem:     e.semestre || '',
            ent:     e.horaEntrada || '',
            saida:   e.horaSaida || '',
            dur:     e.duracaoMinutos || '',
            mRef:    e.mesReferencia || '',
            aRef:    e.anoReferencia || '',
            metodo:  e.formaPagamento ? fpMap[e.formaPagamento] || e.metodo : e.metodo,
            valor:   e.valor,
            obs:     e.observacoes || '',
        }).getCell('valor').numFmt = currencyFmt;
    });

    // ── Save ──────────────────────────────────────────────────────────────
    const buf = await wb.xlsx.writeBuffer();
    const blob = new Blob([buf], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    });
    const fileName = isSingleDay
        ? `Relatorio_${report.startDate.split('-').reverse().join('_')}.xlsx`
        : `Relatorio_${report.startDate.split('-').reverse().join('_')}_a_${report.endDate.split('-').reverse().join('_')}.xlsx`;

    saveAs(blob, fileName);
};

// ─────────────────────────────────────────────────────────────────────────────
// Legacy: kept for backward compatibility (DayReport)
// ─────────────────────────────────────────────────────────────────────────────

export const exportReportToExcel = async (primaryReport: DayReport, compareReport: DayReport | null) => {
    const wb = new ExcelJS.Workbook();
    wb.creator = 'ParaFatec Migration';

    const shResumo = wb.addWorksheet('Resumo');
    shResumo.addRow(['Relatório de Movimento de Pátio']).font = { bold: true, size: 14 };
    shResumo.addRow(['Data:', formatDateBR(primaryReport.date)]);
    shResumo.addRow([]);
    shResumo.addRow(['Métrica', 'Valor']).font = { bold: true };
    shResumo.addRow(['Receita Total', primaryReport.totalRevenue]);
    shResumo.addRow(['Receita Diaristas', primaryReport.revenueDiaristas]);
    shResumo.addRow(['Receita Mensalistas', primaryReport.revenueMensalistas]);

    if (compareReport) {
        shResumo.addRow([]);
        shResumo.addRow(['Comparação com:', formatDateBR(compareReport.date)]).font = { bold: true };
        const calcDelta = (p: number, c: number) => c === 0 ? (p > 0 ? 100 : 0) : ((p - c) / c) * 100;
        shResumo.addRow(['Receita Total', primaryReport.totalRevenue, compareReport.totalRevenue,
            calcDelta(primaryReport.totalRevenue, compareReport.totalRevenue).toFixed(2) + '%']);
    }

    const buf = await wb.xlsx.writeBuffer();
    const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    saveAs(blob, `Relatorio_Legacy_${primaryReport.date.split('-').reverse().join('_')}.xlsx`);
};

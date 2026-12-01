import jsPDF from 'jspdf';
import type { Recibo } from '../types';

interface ReciboConfig {
    nomeEstacionamento: string;
    cnpj?: string;
    endereco: string;
    telefone: string;
    assinaturaUrl?: string;
}

const FORMAS_PAGAMENTO: Record<number, string> = {
    1: 'Dinheiro',
    2: 'PIX',
    3: 'Cartão de Débito',
    4: 'Cartão de Crédito',
    5: 'Outro',
};

/**
 * Draws one receipt copy onto the PDF at the given Y offset.
 */
function drawReciboCopy(
    doc: jsPDF,
    recibo: Recibo,
    config: ReciboConfig,
    yStart: number
) {
    const pageW = doc.internal.pageSize.getWidth();
    const marginL = 15;
    const marginR = pageW - 15;
    const contentW = pageW - 30;

    let y = yStart;

    // ── Header ─────────────────────────────────────────────────────────────
    doc.setFillColor(30, 60, 100);
    doc.rect(marginL, y, contentW, 12, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(255, 255, 255);
    doc.text(config.nomeEstacionamento.toUpperCase(), pageW / 2, y + 8, { align: 'center' });
    y += 14;

    // Sub-header info
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(80, 80, 80);
    const subInfo: string[] = [];
    if (config.endereco) subInfo.push(config.endereco);
    if (config.cnpj) subInfo.push(`CNPJ: ${config.cnpj}`);
    if (config.telefone) subInfo.push(`Tel: ${config.telefone}`);
    doc.text(subInfo.join('  |  '), pageW / 2, y + 4, { align: 'center' });
    y += 8;

    // ── Title bar ──────────────────────────────────────────────────────────
    doc.setFillColor(240, 240, 240);
    doc.rect(marginL, y, contentW, 8, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(30, 60, 100);
    doc.text(`RECIBO DE PAGAMENTO  Nº ${recibo.numero}`, pageW / 2, y + 5.5, { align: 'center' });
    y += 11;

    // ── Body ──────────────────────────────────────────────────────────────
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(30, 30, 30);

    const lineH = 7;

    // Recebi de
    doc.setFont('helvetica', 'bold');
    doc.text('Recebi de:', marginL, y + 5);
    doc.setFont('helvetica', 'normal');
    doc.text(recibo.pagadorNome || '_______________________________________________', marginL + 22, y + 5);
    if (recibo.pagadorCpfCnpj) {
        doc.setFont('helvetica', 'bold');
        doc.text('CPF/CNPJ:', marginR - 60, y + 5);
        doc.setFont('helvetica', 'normal');
        doc.text(recibo.pagadorCpfCnpj, marginR - 38, y + 5);
    }
    y += lineH;

    // Valor
    doc.setFont('helvetica', 'bold');
    doc.text('A importância de:', marginL, y + 5);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(30, 100, 30);
    const valorFormatted = `R$ ${recibo.valor.toFixed(2).replace('.', ',')}`;
    doc.text(valorFormatted, marginL + 42, y + 5.5);
    doc.setFontSize(10);
    doc.setTextColor(30, 30, 30);
    y += lineH;

    // Por extenso
    doc.setFont('helvetica', 'italic');
    doc.text(`Por extenso: ${recibo.valorExtenso}`, marginL, y + 5);
    y += lineH;

    // Referente a
    doc.setFont('helvetica', 'bold');
    doc.text('Referente a:', marginL, y + 5);
    doc.setFont('helvetica', 'normal');
    const referenteLines = doc.splitTextToSize(recibo.referente, contentW - 30);
    doc.text(referenteLines, marginL + 27, y + 5);
    y += Math.max(lineH, referenteLines.length * lineH);

    // Forma de pagamento
    doc.setFont('helvetica', 'bold');
    doc.text('Forma de Pagamento:', marginL, y + 5);
    doc.setFont('helvetica', 'normal');
    doc.text(FORMAS_PAGAMENTO[recibo.formaPagamento] || 'Não informado', marginL + 48, y + 5);
    y += lineH;

    // Data e local
    doc.setFont('helvetica', 'normal');
    const dataFormatted = (() => {
        const meses = ['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
        const parts = recibo.dataEmissao.split('/');
        if (parts.length === 3) {
            return `${recibo.cidade}, ${parseInt(parts[0])} de ${meses[parseInt(parts[1]) - 1]} de ${parts[2]}`;
        }
        return `${recibo.cidade}, ${recibo.dataEmissao}`;
    })();
    doc.text(dataFormatted, marginL, y + 5);
    y += lineH + 4;

    // ── Signature line ────────────────────────────────────────────────────
    if (config.assinaturaUrl && config.assinaturaUrl.startsWith('data:image')) {
        try {
            // Determine format from data URL if possible
            let format = 'PNG';
            if (config.assinaturaUrl.includes('image/jpeg') || config.assinaturaUrl.includes('image/jpg')) {
                format = 'JPEG';
            } else if (config.assinaturaUrl.includes('image/webp')) {
                format = 'WEBP';
            }

            const sigW = 40;
            const sigH = 15;
            doc.addImage(config.assinaturaUrl, format, pageW / 2 - sigW / 2, y - sigH + 1, sigW, sigH);
        } catch (e) {
            console.warn("Aviso: Falha ao incluir imagem da assinatura no PDF. Continuando sem imagem.", e);
        }
    }

    doc.setDrawColor(120, 120, 120);
    doc.setLineWidth(0.3);
    const sigStart = pageW / 2 - 35;
    const sigEnd = pageW / 2 + 35;
    doc.line(sigStart, y, sigEnd, y);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 100, 100);
    doc.text('Assinatura e carimbo do emitente', pageW / 2, y + 4, { align: 'center' });
    y += 8;

    // ── Outer border ──────────────────────────────────────────────────────
    doc.setDrawColor(30, 60, 100);
    doc.setLineWidth(0.5);
    doc.rect(marginL, yStart, contentW, y - yStart);
}

/**
 * Generates a receipt PDF with 2 copies per A4 sheet and triggers download.
 */
export function generateReceiptPDF(recibo: Recibo, config: ReciboConfig): void {
    console.log(`[PDF] Iniciando geração do Recibo Nº ${recibo.numero}...`);
    try {
        const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
        const pageH = doc.internal.pageSize.getHeight();
        const halfH = pageH / 2 - 15;

        // 1ª via — Emitente
        doc.setFontSize(7);
        doc.setTextColor(120, 120, 120);
        doc.text('1ª VIA — EMITENTE', 15, 8);
        drawReciboCopy(doc, recibo, config, 10);

        // Dotted separator
        doc.setDrawColor(150, 150, 150);
        doc.setLineWidth(0.3);
        doc.setLineDashPattern([2, 2], 0);
        doc.line(15, halfH + 10, doc.internal.pageSize.getWidth() - 15, halfH + 10);
        doc.setLineDashPattern([], 0);
        doc.setFontSize(7);
        doc.setTextColor(120, 120, 120);
        doc.text('✂', doc.internal.pageSize.getWidth() / 2, halfH + 9.5, { align: 'center' });

        // 2ª via — Pagador
        doc.text('2ª VIA — PAGADOR', 15, halfH + 14);
        drawReciboCopy(doc, recibo, config, halfH + 16);

        doc.save(`Recibo_${recibo.numero}.pdf`);
        console.log(`[PDF] Recibo Nº ${recibo.numero} gerado com sucesso.`);
    } catch (err) {
        console.error("[PDF] Erro crítico na geração do PDF:", err);
        throw new Error("Erro ao gerar arquivo PDF. O registro foi salvo, mas o arquivo não pôde ser criado.");
    }
}

/**
 * Converts a numeric value to Portuguese words (Brazilian standard).
 */
export function valorParaExtenso(valor: number): string {
    if (isNaN(valor) || valor < 0) return '';

    const inteiro = Math.floor(valor);
    const centavos = Math.round((valor - inteiro) * 100);

    const unidades = ['', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove',
        'dez', 'onze', 'doze', 'treze', 'quatorze', 'quinze', 'dezesseis', 'dezessete', 'dezoito', 'dezenove'];
    const dezenas = ['', '', 'vinte', 'trinta', 'quarenta', 'cinquenta', 'sessenta', 'setenta', 'oitenta', 'noventa'];
    const centenas = ['', 'cento', 'duzentos', 'trezentos', 'quatrocentos', 'quinhentos',
        'seiscentos', 'setecentos', 'oitocentos', 'novecentos'];

    function converteGrupo(n: number): string {
        if (n === 0) return '';
        if (n === 100) return 'cem';
        const c = Math.floor(n / 100);
        const resto = n % 100;
        const d = Math.floor(resto / 10);
        const u = resto % 10;
        const partes: string[] = [];
        if (c > 0) partes.push(centenas[c]);
        if (resto < 20 && resto > 0) partes.push(unidades[resto]);
        else {
            if (d > 0) partes.push(dezenas[d]);
            if (u > 0) partes.push(unidades[u]);
        }
        return partes.join(' e ');
    }

    if (inteiro === 0 && centavos === 0) return 'zero reais';

    const partes: string[] = [];

    if (inteiro > 0) {
        const m = Math.floor(inteiro / 1000000);
        const mil = Math.floor((inteiro % 1000000) / 1000);
        const resto = inteiro % 1000;

        if (m > 0) partes.push(`${converteGrupo(m)} ${m === 1 ? 'milhão' : 'milhões'}`);
        if (mil > 0) partes.push(mil === 1 ? 'mil' : `${converteGrupo(mil)} mil`);
        if (resto > 0) partes.push(converteGrupo(resto));

        partes[partes.length - 1] += ` ${inteiro === 1 ? 'real' : 'reais'}`;
    }

    if (centavos > 0) {
        partes.push(`${converteGrupo(centavos)} ${centavos === 1 ? 'centavo' : 'centavos'}`);
    }

    return partes.join(' e ');
}

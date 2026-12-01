import React, { useState } from 'react';
import { useReceipts } from '../hooks/useReceipts';
import { useGlobalConfig } from '../hooks/useGlobalConfig';
import { useAuth } from '../hooks/useAuth';
import { generateReceiptPDF, valorParaExtenso } from '../services/ReceiptPDFService';
import type { Recibo } from '../types';

const FORMAS_PAGAMENTO = [
    { value: 1, label: 'Dinheiro' },
    { value: 2, label: 'PIX' },
    { value: 3, label: 'Cartão de Débito' },
    { value: 4, label: 'Cartão de Crédito' },
    { value: 5, label: 'Outro' },
];

const today = () => {
    const d = new Date();
    return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
};

const emptyForm = () => ({
    pagadorNome: '',
    pagadorCpfCnpj: '',
    valor: '',
    referente: '',
    formaPagamento: 1,
    dataEmissao: today(),
});

export const Receipts: React.FC = () => {
    const { recibos, loading, getNextNumber, createRecibo, cancelRecibo } = useReceipts();
    const { config: globalConfig } = useGlobalConfig();
    const { user } = useAuth();

    const [showForm, setShowForm] = useState(false);
    const [form, setForm] = useState(emptyForm());
    const [isSaving, setIsSaving] = useState(false);
    const [searchTerm, setSearchTerm] = useState('');
    const [filterYear, setFilterYear] = useState(new Date().getFullYear());

    const valorNumerico = parseFloat(form.valor.replace(',', '.')) || 0;
    const extenso = valorParaExtenso(valorNumerico);

    const cidade = (() => {
        // Try to extract city from address (e.g. "Rua X, 123, Piracicaba/SP")
        const addr = globalConfig?.endereco || '';
        const match = addr.match(/,\s*([^,/]+)\/?/g);
        if (match && match.length >= 2) {
            return match[match.length - 1].replace(/,\s*|\//g, '').trim().split(' ').slice(0, 2).join(' ');
        }
        return '';
    })();

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!user) return;
        if (valorNumerico <= 0) { alert('Informe um valor válido.'); return; }

        setIsSaving(true);
        try {
            const year = new Date().getFullYear();
            const numero = await getNextNumber(year);

            const recibo: Omit<Recibo, 'id'> = {
                numero,
                pagadorNome: form.pagadorNome.trim(),
                pagadorCpfCnpj: form.pagadorCpfCnpj.trim() || '',
                valor: valorNumerico,
                valorExtenso: extenso,
                referente: form.referente.trim(),
                formaPagamento: form.formaPagamento,
                dataEmissao: form.dataEmissao,
                cidade,
                emitidoEm: Date.now(),
                emitidoPor: user.email || 'sistema',
                cancelado: false,
            };

            // 1. Save to Firestore
            try {
                await createRecibo(recibo);
            } catch (dbErr) {
                console.error('Erro ao salvar no Firestore:', dbErr);
                alert('Erro ao salvar os dados no sistema. Verifique sua conexão e tente novamente.');
                return; // Stop if DB fails
            }

            // 2. Generate and download PDF
            try {
                generateReceiptPDF(
                    { ...recibo, id: '' },
                    {
                        nomeEstacionamento: globalConfig?.nome || 'Estacionamento',
                        cnpj: globalConfig?.cnpj,
                        endereco: globalConfig?.endereco || '',
                        telefone: globalConfig?.telefone || '',
                        assinaturaUrl: globalConfig?.assinaturaUrl,
                    }
                );
            } catch (pdfErr: any) {
                console.error('Erro na geração do PDF:', pdfErr);
                alert('O recibo foi SALVO no banco de dados, mas houve um erro ao gerar o arquivo PDF. Você pode tentar reimprimir pelo histórico.\n\nDetalhe: ' + pdfErr.message);
            }

            setForm(emptyForm());
            setShowForm(false);
        } catch (err) {
            console.error('Erro inesperado ao emitir recibo:', err);
            alert('Ocorreu um erro inesperado ao emitir o recibo.');
        } finally {
            setIsSaving(false);
        }
    };

    const handleReprint = (r: Recibo) => {
        generateReceiptPDF(r, {
            nomeEstacionamento: globalConfig?.nome || 'Estacionamento',
            cnpj: globalConfig?.cnpj,
            endereco: globalConfig?.endereco || '',
            telefone: globalConfig?.telefone || '',
            assinaturaUrl: globalConfig?.assinaturaUrl,
        });
    };

    const handleWhatsApp = (r: Recibo) => {
        const formaLabel = FORMAS_PAGAMENTO.find(f => f.value === r.formaPagamento)?.label || '';
        const msg = encodeURIComponent(
            `*RECIBO Nº ${r.numero}*\n` +
            `${globalConfig?.nome || 'Estacionamento'}\n` +
            `Pagador: ${r.pagadorNome}\n` +
            `Valor: R$ ${r.valor.toFixed(2).replace('.', ',')}\n` +
            `Referente: ${r.referente}\n` +
            `Forma: ${formaLabel}\n` +
            `Data: ${r.dataEmissao}\n\n` +
            `_O recibo em PDF foi enviado em seguida._`
        );
        window.open(`https://web.whatsapp.com/send?text=${msg}`, 'whatsapp_session');
    };

    const handleCancel = async (id: string) => {
        if (!confirm('Cancelar este recibo? Esta ação não pode ser desfeita.')) return;
        await cancelRecibo(id);
    };

    const filtered = recibos.filter(r => {
        const yearMatch = r.numero.startsWith(`${filterYear}-`);
        const searchMatch = !searchTerm || r.pagadorNome.toLowerCase().includes(searchTerm.toLowerCase()) || r.numero.includes(searchTerm);
        return yearMatch && searchMatch;
    });

    const totalEmitido = filtered.filter(r => !r.cancelado).reduce((s, r) => s + r.valor, 0);

    return (
        <div>
            <div className="page-title">
                <div className="title_left">
                    <h3>Emissão de Recibos</h3>
                </div>
                <div className="title_right">
                    <div className="pull-right">
                        <button className="btn btn-success" onClick={() => setShowForm(!showForm)}>
                            <i className="fa fa-plus"></i> Emitir Novo Recibo
                        </button>
                    </div>
                </div>
            </div>
            <div className="clearfix"></div>

            {/* ── FORM ─────────────────────────────────────────────────────── */}
            {showForm && (
                <div className="row">
                    <div className="col-md-12">
                        <div className="x_panel" style={{ border: '2px solid #1ABB9C' }}>
                            <div className="x_title" style={{ backgroundColor: '#f0fdf9' }}>
                                <h2><i className="fa fa-file-alt text-success"></i> Novo Recibo</h2>
                                <div className="clearfix"></div>
                            </div>
                            <div className="x_content">
                                <form className="form-horizontal form-label-left" onSubmit={handleSubmit}>
                                    <div className="row">
                                        <div className="col-md-8">
                                            <div className="form-group row">
                                                <label className="control-label col-md-3">Recebido de *</label>
                                                <div className="col-md-9">
                                                    <input type="text" className="form-control"
                                                        value={form.pagadorNome}
                                                        onChange={e => setForm({ ...form, pagadorNome: e.target.value })}
                                                        placeholder="Nome completo do pagador"
                                                        required />
                                                </div>
                                            </div>
                                            <div className="form-group row">
                                                <label className="control-label col-md-3">CPF / CNPJ</label>
                                                <div className="col-md-9">
                                                    <input type="text" className="form-control"
                                                        value={form.pagadorCpfCnpj}
                                                        onChange={e => setForm({ ...form, pagadorCpfCnpj: e.target.value })}
                                                        placeholder="Opcional" />
                                                </div>
                                            </div>
                                            <div className="form-group row">
                                                <label className="control-label col-md-3">Valor (R$) *</label>
                                                <div className="col-md-4">
                                                    <input type="text" className="form-control"
                                                        value={form.valor}
                                                        onChange={e => setForm({ ...form, valor: e.target.value })}
                                                        placeholder="0,00"
                                                        required />
                                                </div>
                                                <div className="col-md-5">
                                                    <input type="text" className="form-control bg-light text-muted"
                                                        value={extenso ? `Por extenso: ${extenso}` : ''}
                                                        readOnly
                                                        placeholder="Por extenso (automático)" />
                                                </div>
                                            </div>
                                            <div className="form-group row">
                                                <label className="control-label col-md-3">Referente a *</label>
                                                <div className="col-md-9">
                                                    <textarea className="form-control" rows={3}
                                                        value={form.referente}
                                                        onChange={e => setForm({ ...form, referente: e.target.value })}
                                                        placeholder="Descreva o serviço ou produto pelo qual o pagamento foi realizado"
                                                        required />
                                                </div>
                                            </div>
                                        </div>
                                        <div className="col-md-4">
                                            <div className="form-group row">
                                                <label className="control-label col-md-5">Forma de Pagamento *</label>
                                                <div className="col-md-7">
                                                    <select className="form-control"
                                                        value={form.formaPagamento}
                                                        onChange={e => setForm({ ...form, formaPagamento: parseInt(e.target.value) })}>
                                                        {FORMAS_PAGAMENTO.map(f => (
                                                            <option key={f.value} value={f.value}>{f.label}</option>
                                                        ))}
                                                    </select>
                                                </div>
                                            </div>
                                            <div className="form-group row">
                                                <label className="control-label col-md-5">Data *</label>
                                                <div className="col-md-7">
                                                    <input type="text" className="form-control"
                                                        value={form.dataEmissao}
                                                        onChange={e => setForm({ ...form, dataEmissao: e.target.value })}
                                                        placeholder="dd/MM/aaaa"
                                                        required />
                                                </div>
                                            </div>
                                            <div className="alert alert-info mt-3" style={{ fontSize: '12px' }}>
                                                <i className="fa fa-info-circle"></i> O PDF será gerado com <strong>2 vias</strong> (emitente e pagador) em uma única folha A4.
                                            </div>
                                        </div>
                                    </div>
                                    <div className="ln_solid"></div>
                                    <div className="form-group row">
                                        <div className="col-md-9 offset-md-3">
                                            <button type="button" className="btn btn-default mr-2" onClick={() => setShowForm(false)}>
                                                Cancelar
                                            </button>
                                            <button type="submit" className="btn btn-success" disabled={isSaving}>
                                                <i className="fa fa-file-pdf"></i> {isSaving ? 'Gerando...' : 'Emitir Recibo e Baixar PDF'}
                                            </button>
                                        </div>
                                    </div>
                                </form>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* ── HISTORY ──────────────────────────────────────────────────── */}
            <div className="row">
                <div className="col-md-12">
                    <div className="x_panel">
                        <div className="x_title">
                            <h2>Histórico de Recibos</h2>
                            <div className="pull-right d-flex" style={{ gap: '10px' }}>
                                <select className="form-control form-control-sm"
                                    value={filterYear}
                                    onChange={e => setFilterYear(parseInt(e.target.value))}
                                    style={{ width: '100px' }}>
                                    {[2024, 2025, 2026, 2027].map(y => (
                                        <option key={y} value={y}>{y}</option>
                                    ))}
                                </select>
                                <input type="text" className="form-control form-control-sm"
                                    placeholder="Buscar por nome ou nº..."
                                    value={searchTerm}
                                    onChange={e => setSearchTerm(e.target.value)}
                                    style={{ width: '220px' }} />
                            </div>
                            <div className="clearfix"></div>
                        </div>
                        <div className="x_content">
                            {filtered.filter(r => !r.cancelado).length > 0 && (
                                <div className="alert alert-success py-2">
                                    <strong>{filtered.filter(r => !r.cancelado).length} recibo(s)</strong> emitido(s) em {filterYear} — Total: <strong>R$ {totalEmitido.toFixed(2).replace('.', ',')}</strong>
                                </div>
                            )}
                            <div className="table-responsive">
                                <table className="table table-hover jambo_table">
                                    <thead>
                                        <tr>
                                            <th>Nº Recibo</th>
                                            <th>Pagador</th>
                                            <th>Referente</th>
                                            <th>Valor</th>
                                            <th>Forma Pagamento</th>
                                            <th>Data</th>
                                            <th>Status</th>
                                            <th className="text-right">Ações</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {loading ? (
                                            <tr><td colSpan={8} className="text-center">Carregando...</td></tr>
                                        ) : filtered.length === 0 ? (
                                            <tr>
                                                <td colSpan={8} className="text-center py-4">
                                                    <i className="fa fa-file-alt" style={{ fontSize: '32px', color: '#ccc' }}></i>
                                                    <p className="mt-2 text-muted">Nenhum recibo emitido para este período.</p>
                                                    <button className="btn btn-success btn-sm" onClick={() => setShowForm(true)}>
                                                        <i className="fa fa-plus"></i> Emitir o Primeiro Recibo
                                                    </button>
                                                </td>
                                            </tr>
                                        ) : filtered.map(r => (
                                            <tr key={r.id} className={r.cancelado ? 'text-muted' : ''}>
                                                <td>
                                                    <strong style={{ fontFamily: 'monospace' }}>{r.numero}</strong>
                                                </td>
                                                <td>{r.pagadorNome}</td>
                                                <td style={{ maxWidth: '200px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                                    {r.referente}
                                                </td>
                                                <td><strong>R$ {(r.valor || 0).toFixed(2).replace('.', ',')}</strong></td>
                                                <td>
                                                    {FORMAS_PAGAMENTO.find(f => f.value === r.formaPagamento)?.label || '-'}
                                                </td>
                                                <td>{r.dataEmissao}</td>
                                                <td>
                                                    {r.cancelado
                                                        ? <span className="label label-danger">Cancelado</span>
                                                        : <span className="label label-success">Válido</span>
                                                    }
                                                </td>
                                                <td className="text-right">
                                                    {!r.cancelado && (
                                                        <div className="btn-group">
                                                            <button className="btn btn-xs btn-primary" title="Reimprimir PDF"
                                                                onClick={() => handleReprint(r)}>
                                                                <i className="fa fa-file-pdf"></i>
                                                            </button>
                                                            <button className="btn btn-xs btn-success" title="Enviar via WhatsApp"
                                                                onClick={() => handleWhatsApp(r)}>
                                                                <i className="fab fa-whatsapp"></i>
                                                            </button>
                                                            <button className="btn btn-xs btn-danger" title="Cancelar Recibo"
                                                                onClick={() => handleCancel(r.id)}>
                                                                <i className="fa fa-ban"></i>
                                                            </button>
                                                        </div>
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
        </div>
    );
};

import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { doc, getDoc, collection, onSnapshot, deleteDoc, updateDoc, query, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import CryptoJS from 'crypto-js';
import { ContractService, type AceiteContrato, type Contrato } from '../services/ContractService';
import { useCollections } from '../hooks/useCollections';
import { useAudit } from '../hooks/useAudit';
import { useSharing } from '../hooks/useSharing';
import { usePatio } from '../hooks/usePatio';
import { CheckInModal } from '../components/CheckInModal';
import { CheckOutModal } from '../components/CheckOutModal';
import { formatDuration } from '../lib/dateUtils';
import type { Mensalista, Payment, DailyUsage } from '../types';

export const MensalistaProfile: React.FC = () => {
    const { id } = useParams();
    const navigate = useNavigate();
    const { getCollection, isDemo } = useCollections();
    const { logAction } = useAudit();
    const { shareViaWhatsApp, copyToClipboard, copyImageToClipboard, getShareData } = useSharing();
    const { presence } = usePatio();
    const [mensalista, setMensalista] = useState<Mensalista | null>(null);
    const [payments, setPayments] = useState<Payment[]>([]);
    const [usageHistory, setUsageHistory] = useState<DailyUsage[]>([]);
    const [aceites, setAceites] = useState<AceiteContrato[]>([]);
    const [contratosDetalhes, setContratosDetalhes] = useState<Record<string, Contrato>>({});
    const [loading, setLoading] = useState(true);

    const [isCheckInOpen, setIsCheckInOpen] = useState(false);
    const [isCheckOutOpen, setIsCheckOutOpen] = useState(false);
    const [selectedVehicleForCheckIn, setSelectedVehicleForCheckIn] = useState<any>(null);

    useEffect(() => {
        if (!id) return;

        const collName = getCollection('mensalistas');
        const docRef = doc(db, collName, id);
        
        const fetchMensalista = async () => {
            const snap = await getDoc(docRef);
            if (snap.exists()) {
                const d = snap.data() as any;
                const ibgeId = Number(d.cidadeIbge || d.cidade_ibge || d.id_cidade || 0);
                
                let resolvedCidadeNome = d.cidadeNome || d.cidade_nome || d.nm_cidade || d.cidade || (ibgeId ? `Cid: ${ibgeId}` : '');
                
                // Quick enrichment if only ID is present
                if (ibgeId > 0 && resolvedCidadeNome.startsWith('Cid:')) {
                    try {
                        const resp = await fetch(`https://servicodados.ibge.gov.br/api/v1/localidades/municipios/${ibgeId}`);
                        if (resp.ok) {
                            const city = await resp.json();
                            resolvedCidadeNome = city.nome;
                        }
                    } catch (e) { console.error(e); }
                }

                setMensalista({
                    id: snap.id,
                    ...d,
                    nome: d.nome || 'Sem Nome',
                    periodo: Number(d.periodo || 3),
                    curso: Number(d.curso || 1),
                    placa: (d.veiculos && d.veiculos[0] ? d.veiculos[0].placa : (d.placa || '')),
                    cidadeNome: resolvedCidadeNome,
                    status: d.status || (d.statusPagamento === 0 ? 'ativo' : (d.statusPagamento === 1 ? 'atrasado' : 'não pago'))
                } as Mensalista);

                // Fetch Contracts
                try {
                    const userAceites = await ContractService.getUserAcceptedContracts(snap.id, isDemo);
                    setAceites(userAceites);
                    
                    const detalhes: Record<string, Contrato> = {};
                    for (const a of userAceites) {
                        const c = await ContractService.getContractById(a.contratoId, isDemo);
                        if (c) detalhes[a.contratoId] = c;
                    }
                    setContratosDetalhes(detalhes);
                } catch (err) {
                    console.error("Profile Contracts Error:", err);
                }
            }
        };

        const qPay = collection(db, getCollection('mensalistas'), id, 'pagamentos');

        const unsubscribePay = onSnapshot(qPay, (snapshot) => {
            const data = snapshot.docs.map(doc => {
                const d = doc.data() as any;
                return {
                    id: doc.id,
                    ...d,
                    valorPago: d.valorPago || d.valor || 0,
                    mesReferencia: d.mesReferencia,
                    anoReferencia: d.anoReferencia,
                } as Payment;
            });
            // Client-side sort: prioritize dataPagamento (DD/MM/YYYY) if timestamp is missing
            data.sort((a, b) => {
                const timeA = a.timestamp || 0;
                const timeB = b.timestamp || 0;
                if (timeA !== 0 || timeB !== 0) return timeB - timeA;
                
                // Fallback to month/year if no timestamp
                if (a.anoReferencia !== b.anoReferencia) return b.anoReferencia - a.anoReferencia;
                return b.mesReferencia - a.mesReferencia;
            });
            setPayments(data);
            setLoading(false);
        }, (err) => {
            console.error("Profile Payments Error:", err);
            setLoading(false);
        });

        // Fetch Stay History (last 30 days)
        const qUsage = query(
            collection(db, getCollection('patio_diarias')),
            where('mensalIstaIdRef', '==', id)
        );

        const thirtyDaysAgo = Date.now() - (30 * 24 * 60 * 60 * 1000);

        const unsubscribeUsage = onSnapshot(qUsage, (snapshot) => {
            const data = snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            } as DailyUsage))
            .filter(record => record.entradaTimestamp >= thirtyDaysAgo)
            .sort((a, b) => b.entradaTimestamp - a.entradaTimestamp); // Sort by most recent
            
            setUsageHistory(data);
        }, (err) => {
            console.error("Profile Usage History Error:", err);
        });

        fetchMensalista();
        return () => {
            unsubscribePay();
            unsubscribeUsage();
        };
    }, [id, getCollection, isDemo]);

    const handleDeletePayment = async (paymentId: string) => {
        if (!id || !confirm('Tem certeza que deseja excluir este registro de pagamento?')) return;

        try {
            const collName = getCollection('mensalistas');
            const payRef = doc(db, collName, id, 'pagamentos', paymentId);
            await deleteDoc(payRef);

            // Audit Log
            await logAction(
                'DELETE',
                'pagamento',
                paymentId,
                `Exclusão de registro de pagamento para ${mensalista?.nome} - ID: ${paymentId}`
            );

            // Recalculate status based on remaining payments
            const remainingPayments = payments.filter(p => p.id !== paymentId);
            if (remainingPayments.length > 0) {
                const latest = remainingPayments[0]; 
                const [d, mon, y] = latest.dataPagamento.split('/').map(Number);
                const pDate = new Date(y, mon - 1, d);
                const today = new Date();
                today.setHours(0,0,0,0);
                const nextDue = new Date(pDate);
                nextDue.setMonth(nextDue.getMonth() + 1);
                const newStatus = today.getTime() <= nextDue.getTime() ? 0 : 1;

                await updateDoc(doc(db, collName, id), {
                    statusPagamento: newStatus,
                    ultimaDataPagamento: latest.dataPagamento,
                    status: newStatus === 0 ? 'ativo' : 'atrasado',
                    updatedAt: new Date().toISOString()
                });
            } else {
                await updateDoc(doc(db, collName, id), {
                    statusPagamento: 2,
                    ultimaDataPagamento: '',
                    status: 'não pago',
                    updatedAt: new Date().toISOString()
                });
            }
            alert('Pagamento excluído com sucesso!');
        } catch (err) {
            console.error("Error deleting payment:", err);
            alert('Erro ao excluir pagamento.');
        }
    };

    const getStatusInfo = () => {
        if (!mensalista) return { label: 'Desconhecido', color: 'bg-secondary' };

        if (mensalista.status === 'isento') return { label: 'Em Dia (Isento)', color: 'bg-info text-light' };
        if (mensalista.status === 'inativo') {
            const hasPayments = payments.length > 0;
            return { label: hasPayments ? 'Inativo' : 'Não Pago', color: hasPayments ? 'bg-dark text-light' : 'bg-danger' };
        }

        switch(mensalista.statusPagamento) {
            case 0: return { label: 'Em Dia', color: 'bg-success' };
            case 1: return { label: 'Em Atraso', color: 'bg-warning' };
            case 2: return { label: 'Não Pago', color: 'bg-danger' };
            default: return { label: 'Desconhecido', color: 'bg-secondary' };
        }
    };

    const getCourseLabel = (m: any) => {
        const courses = {
            1: "ADS", 2: "Gestão Empresarial", 3: "Jogos Digitais", 4: "Logística",
            5: "Produção Têxtil", 6: "Segurança da Informação", 7: "Têxtil e Moda", 8: "Outros"
        };
        return (courses as any)[m.curso] || m.cursoNome || '-';
    };

    const getPaymentMethodLabel = (id: number) => {
        switch (id) {
            case 1: return <span className="badge bg-info">Dinheiro (💵)</span>;
            case 2: return <span className="badge bg-success">Pix (⚡)</span>;
            case 3: return <span className="badge bg-primary">C. Crédito (💳)</span>;
            case 4: return <span className="badge bg-secondary">C. Débito (💳)</span>;
            case 5: return <span className="badge bg-dark">Isento (🎓)</span>;
            default: return <span className="badge bg-dark">N/A</span>;
        }
    };

    const formatDateTime = (ts: number | undefined) => {
        if (!ts) return '-';
        return new Date(ts).toLocaleString('pt-BR', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });
    };

    const getHistoricalDuration = (start: number, end?: number) => {
        if (!end) return <span className="text-primary font-bold">Em Pátio</span>;
        const diff = end - start;
        
        if (diff > 0 && diff < 60000) return "1m"; // Mínimo de 1 minuto para qualquer estadia concluída

        const mins = Math.floor(diff / 60000);
        return formatDuration(mins);
    };

    const handleShare = () => {
        if (!mensalista) return;
        shareViaWhatsApp(mensalista);
    };

    const handleCopyImage = async () => {
        if (!mensalista) return;
        const { qrUrl } = getShareData(mensalista);
        const success = await copyImageToClipboard(qrUrl);
        if (success) {
            alert('Imagem do QR Code copiada! Agora você pode colar (Ctrl+V) no WhatsApp.');
        } else {
            alert('Seu navegador não suporta cópia direta de imagem. Clique com o botão direito na imagem abaixo e escolha "Copiar Imagem".');
        }
    };

    const handleCopyLink = async () => {
        if (!mensalista) return;
        const { clientUrl } = getShareData(mensalista);
        const success = await copyToClipboard(clientUrl);
        if (success) alert('Link de acesso copiado!');
    };

    const currentStay = presence.find(p => p.mensalIstaIdRef === id);

    if (loading) return <div>Carregando perfil...</div>;
    if (!mensalista) return <div className="alert alert-danger m-5">Mensalista não encontrado.</div>;

    const statusInfo = getStatusInfo();

    return (
        <div className="">
            <div className="page-title">
                <div className="title_left">
                    <button className="btn btn-sm btn-default" onClick={() => navigate(-1)} style={{ marginRight: '10px' }}>
                        <i className="fa fa-arrow-left"></i>
                    </button>
                    <h3>Perfil do Mensalista</h3>
                </div>
                <div className="title_right">
                    <div className="pull-right">
                        {currentStay ? (
                            <button className="btn btn-warning" onClick={() => setIsCheckOutOpen(true)}>
                                <i className="fa fa-sign-out"></i> Check-Out Manual
                            </button>
                        ) : (
                            <div className="btn-group">
                                {mensalista.veiculos && mensalista.veiculos.length > 1 ? (
                                    <>
                                        <button type="button" className="btn btn-primary" onClick={() => {
                                            setSelectedVehicleForCheckIn({ placa: mensalista.veiculos[0].placa, mensalistaId: id });
                                            setIsCheckInOpen(true);
                                        }}>
                                            <i className="fa fa-sign-in"></i> Check-In Manual
                                        </button>
                                        <button type="button" className="btn btn-primary dropdown-toggle dropdown-toggle-split" data-toggle="dropdown" aria-haspopup="true" aria-expanded="false">
                                            <span className="caret"></span>
                                        </button>
                                        <ul className="dropdown-menu dropdown-menu-right">
                                            {mensalista.veiculos.map((v, idx) => (
                                                <li key={idx}>
                                                    <a href="#" className="dropdown-item" onClick={(e) => {
                                                        e.preventDefault();
                                                        setSelectedVehicleForCheckIn({ placa: v.placa, mensalistaId: id });
                                                        setIsCheckInOpen(true);
                                                    }}>
                                                        Check-In Placa: <strong>{v.placa}</strong>
                                                    </a>
                                                </li>
                                            ))}
                                        </ul>
                                    </>
                                ) : (
                                    <button className="btn btn-primary" onClick={() => {
                                        setSelectedVehicleForCheckIn({ 
                                            placa: mensalista.veiculos?.[0]?.placa || '', 
                                            mensalistaId: id 
                                        });
                                        setIsCheckInOpen(true);
                                    }}>
                                        <i className="fa fa-sign-in"></i> Check-In Manual
                                    </button>
                                )}
                            </div>
                        )}
                        <button onClick={handleShare} className="btn btn-success ms-2">
                            <i className="fab fa-whatsapp"></i> Compartilhar
                        </button>
                        <Link to={`/mensalistas/editar/${id}`} className="btn btn-info"><i className="fa fa-edit"></i> Editar</Link>
                        <Link to={`/pagamentos/novo?mensalistaId=${id}`} className="btn btn-success"><i className="fa fa-plus"></i> Pagamento</Link>
                    </div>
                </div>
            </div>

            <div className="clearfix"></div>

            <div className="row">
                <div className="col-md-4 col-sm-4">
                    <div className="x_panel">
                        <div className="x_title">
                            <h2>Dados Cadastrais</h2>
                            <div className="clearfix"></div>
                        </div>
                        <div className="x_content">
                            <ul className="list-unstyled">
                                <li className="mb-2"><strong>Nome:</strong> {mensalista.nome}</li>
                                <li className="mb-2"><strong>Email:</strong> {mensalista.email || '-'}</li>
                                <li className="mb-2"><strong>Tel:</strong> {mensalista.telefone}</li>
                                <li className="mb-2"><strong>Cel:</strong> {mensalista.celular || '-'}</li>
                                <hr />
                                <li className="mb-2"><strong>Cidade:</strong> {mensalista.cidadeNome || '-'}</li>
                                <li className="mb-2"><strong>Endereço:</strong> {mensalista.endereco || '-'}, {mensalista.numero || '-'}</li>
                                <li className="mb-2"><strong>Bairro:</strong> {mensalista.bairro || '-'}</li>
                                 <li className="mb-2"><strong>Início:</strong> {mensalista.dataInicio || '-'}</li>
                                <li className="mb-2"><strong>Curso:</strong> {getCourseLabel(mensalista)}</li>
                                <li className="mb-2"><strong>Semestre:</strong> {mensalista.semestre ? `${mensalista.semestre}º` : '-'}</li>
                                <li className="mb-1"><strong>Status:</strong> 
                                    <span className={`badge ${statusInfo.color} ms-2`}>
                                        {statusInfo.label.toUpperCase()}
                                    </span>
                                </li>
                                <li className="mb-2"><strong>Período:</strong> {mensalista.periodo === 1 ? 'Manhã' : (mensalista.periodo === 2 ? 'Tarde' : 'Noite')}</li>
                            </ul>
                        </div>
                    </div>

                    <div className="x_panel">
                        <div className="x_title">
                            <h2>Veículos Cadastrados</h2>
                            <div className="clearfix"></div>
                        </div>
                        <div className="x_content">
                            <ul className="list-unstyled">
                                {mensalista.veiculos?.map((v, i) => (
                                    <li key={i} className="mb-3 border-bottom pb-2">
                                        <div className="mb-1">
                                            <span className="badge bg-secondary">{v.placa || 'Sem Identificador'}</span> {v.tipo === 3 ? 'Bike' : v.tipo === 1 ? 'Moto' : 'Carro'}
                                        </div>
                                        {v.tipo !== 3 && (v.marca || v.modelo || v.cor) && (
                                            <div className="small text-muted">
                                                {v.marca && <span className="me-2"><strong>Marca:</strong> {v.marca}</span>}
                                                {v.modelo && <span className="me-2"><strong>Mod:</strong> {v.modelo}</span>}
                                                {v.cor && <span><strong>Cor:</strong> {v.cor}</span>}
                                            </div>
                                        )}
                                    </li>
                                ))}
                            </ul>
                        </div>
                    </div>

                    {/* NOVO: Card do QR Code */}
                    <div className="x_panel">
                        <div className="x_title">
                            <h2>Cartão de Acesso (QR)</h2>
                            <div className="clearfix"></div>
                        </div>
                        <div className="x_content text-center">
                            <div className="bg-white p-3 rounded d-inline-block border mb-2 shadow-sm">
                                <img 
                                    src={`https://api.qrserver.com/v1/create-qr-code/?size=300x300&ecc=H&qzone=4&data=${mensalista.qrToken}`} 
                                    alt="QR Code" 
                                    style={{ width: '180px', height: '180px' }}
                                />
                            </div>
                            <p className="text-muted small mb-3">
                                <i className="fa fa-lightbulb-o text-warning"></i> <strong>Dica de Leitura:</strong> Se houver reflexo ou for noite, não é necessário brilho máximo no celular.
                            </p>
                            <div className="btn-group-vertical w-100">
                                <button onClick={handleCopyImage} className="btn btn-sm btn-default mb-2">
                                    <i className="fa fa-copy"></i> Copiar QR Code (Imagem)
                                </button>
                                <button onClick={handleCopyLink} className="btn btn-sm btn-default mb-2">
                                    <i className="fa fa-link"></i> Copiar Link de Acesso
                                </button>
                                <button onClick={handleShare} className="btn btn-sm btn-success">
                                    <i className="fab fa-whatsapp"></i> Compartilhar WhatsApp
                                </button>
                            </div>
                        </div>
                    </div>
                </div>

                <div className="col-md-8 col-sm-8">
                    <div className="x_panel">
                        <div className="x_title">
                            <h2>Histórico de Pagamentos</h2>
                            <div className="clearfix"></div>
                        </div>
                        <div className="x_content">
                            <table className="table table-striped jambo_table">
                                <thead>
                                    <tr className="headings">
                                        <th>Mês Ref.</th>
                                        <th>Valor</th>
                                        <th>Data Pag.</th>
                                        <th>Método</th>
                                        <th>Ação</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {payments.length === 0 ? (
                                        <tr><td colSpan={5} className="text-center">Nenhum pagamento registrado.</td></tr>
                                    ) : (
                                        payments.map(p => (
                                            <tr key={p.id}>
                                                <td>{String(p.mesReferencia).padStart(2, '0')}/{p.anoReferencia}</td>
                                                <td className="font-bold">R$ {(p.valorPago || 0).toFixed(2)}</td>
                                                <td>{p.dataPagamento || '-'}</td>
                                                <td>{getPaymentMethodLabel(p.formaPagamento)}</td>
                                                <td>
                                                    <div className="btn-group">
                                                        <Link to={`/pagamentos/novo?mensalistaId=${id}&paymentId=${p.id}`} className="btn btn-xs btn-info">
                                                            <i className="fa fa-edit"></i>
                                                        </Link>
                                                        <button 
                                                            className="btn btn-xs btn-danger"
                                                            onClick={() => handleDeletePayment(p.id)}
                                                        >
                                                            <i className="fa fa-trash"></i>
                                                        </button>
                                                        <button className="btn btn-xs btn-default">
                                                            <i className="fa fa-print"></i>
                                                        </button>
                                                    </div>
                                                </td>
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>

                    <div className="x_panel">
                        <div className="x_title">
                            <h2>Histórico de Acesso (Últimos 30 dias)</h2>
                            <div className="clearfix"></div>
                        </div>
                        <div className="x_content">
                            <table className="table table-striped jambo_table">
                                <thead>
                                    <tr className="headings">
                                        <th>Placa</th>
                                        <th>Entrada</th>
                                        <th>Saída</th>
                                        <th>Duração</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {usageHistory.length === 0 ? (
                                        <tr><td colSpan={4} className="text-center">Nenhum registro de acesso nos últimos 30 dias.</td></tr>
                                    ) : (
                                        usageHistory.map(u => (
                                            <tr key={u.id}>
                                                <td><span className="badge bg-secondary">{u.placa}</span></td>
                                                <td>{formatDateTime(u.entradaTimestamp)}</td>
                                                <td>{formatDateTime(u.saidaTimestamp)}</td>
                                                <td>{getHistoricalDuration(u.entradaTimestamp, u.saidaTimestamp)}</td>
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>

                    <div className="x_panel">
                        <div className="x_title">
                            <h2>Contratos e Termos Assinados</h2>
                            <div className="clearfix"></div>
                        </div>
                        <div className="x_content">
                            {aceites.length === 0 ? (
                                <p className="text-muted text-center p-4">Nenhum contrato assinado por este mensalista.</p>
                            ) : (
                                <div>
                                    {aceites.map((aceite) => {
                                        const c = contratosDetalhes[aceite.contratoId];
                                        let signatureData = '';
                                        try {
                                            const secretKey = import.meta.env.VITE_ENCRYPTION_KEY || 'default-secret';
                                            const bytes = CryptoJS.AES.decrypt(aceite.assinaturaBase64, secretKey);
                                            signatureData = bytes.toString(CryptoJS.enc.Utf8);
                                        } catch (e) {
                                            signatureData = '';
                                        }

                                        return (
                                            <div key={aceite.id} style={{ marginBottom: '15px', border: '1px solid #e5e5e5', borderRadius: '4px', padding: '15px' }}>
                                                <h4 style={{ marginTop: 0 }}>{c ? c.titulo : `Contrato ID: ${aceite.contratoId}`} <small>(Versão {aceite.versaoContrato})</small></h4>
                                                <p className="text-muted"><i className="fa fa-clock-o"></i> Assinado em: {new Date(aceite.aceitoEm).toLocaleString('pt-BR')}</p>
                                                
                                                <h5 style={{ marginTop: '15px' }}>Assinatura do Cliente:</h5>
                                                {signatureData ? (
                                                    <div style={{ border: '1px dashed #ccc', padding: '10px', backgroundColor: '#f9f9f9', textAlign: 'center', marginBottom: '15px' }}>
                                                        <img src={signatureData} alt="Assinatura" style={{ maxHeight: '150px', maxWidth: '100%' }} />
                                                    </div>
                                                ) : (
                                                    <p className="text-danger"><i className="fa fa-exclamation-triangle"></i> Falha ao descriptografar assinatura.</p>
                                                )}

                                                <details>
                                                    <summary style={{ cursor: 'pointer', color: '#337ab7', fontWeight: 'bold' }}>Ver termos aceitos na íntegra</summary>
                                                    {c ? (
                                                        <div style={{ marginTop: '10px', padding: 0, backgroundColor: '#f9f9f9', border: '1px solid #eee', height: '250px', overflow: 'hidden' }}>
                                                            <iframe 
                                                                srcDoc={c.conteudo} 
                                                                style={{ width: '100%', height: '100%', border: 'none' }} 
                                                                title={`Contrato ${c.titulo}`}
                                                            />
                                                        </div>
                                                    ) : (
                                                        <p className="text-muted mt-2">Conteúdo do contrato não encontrado.</p>
                                                    )}
                                                </details>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            </div>

            <CheckInModal 
                isOpen={isCheckInOpen} 
                onClose={() => setIsCheckInOpen(false)} 
                initialData={selectedVehicleForCheckIn}
            />

            <CheckOutModal 
                isOpen={isCheckOutOpen} 
                onClose={() => setIsCheckOutOpen(false)} 
                vehicle={currentStay}
            />
        </div>
    );
};

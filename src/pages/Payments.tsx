import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { doc, updateDoc, getDocs, collection, deleteDoc, collectionGroup, setDoc, getDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { usePayments } from '../hooks/usePayments';
import { useCollections } from '../hooks/useCollections';
import { useAudit } from '../hooks/useAudit';
import { clearFinancialCache } from '../hooks/useFinancialData';

export const Payments: React.FC = () => {
    const { payments, loading } = usePayments();
    const { getCollection } = useCollections();
    const { logAction } = useAudit();
    const [searchTerm, setSearchTerm] = useState('');
    const [repairing, setRepairing] = useState(false);
    const [recovering, setRecovering] = useState(false);
    const [expandedRows, setExpandedRows] = useState<Set<string>>(new Set());

    const toggleRow = (id: string) => {
        const newExpanded = new Set(expandedRows);
        if (newExpanded.has(id)) {
            newExpanded.delete(id);
        } else {
            newExpanded.add(id);
        }
        setExpandedRows(newExpanded);
    };

    const recoverOrphanedPayments = async () => {
        if (!confirm("Isso irá buscar todos os pagamentos e recriar os perfis anonimizados dos mensalistas excluídos no passado para recuperar o histórico financeiro. Deseja continuar?")) return;
        
        setRecovering(true);
        const collName = getCollection('mensalistas');
        let recoveredCount = 0;

        try {
            // 1. Get all active mensalistas
            const mensalistaSnap = await getDocs(collection(db, collName));
            const activeIds = new Set(mensalistaSnap.docs.map(d => d.id));

            // 2. Get ALL pagamentos via collectionGroup
            const payQuery = collectionGroup(db, 'pagamentos');
            const allPaymentsSnap = await getDocs(payQuery);

            // 3. Find unique missing parent IDs
            const missingIds = new Set<string>();
            allPaymentsSnap.docs.forEach(docSnap => {
                const parentRef = docSnap.ref.parent.parent;
                if (parentRef && parentRef.parent?.id === collName && !activeIds.has(parentRef.id)) {
                    missingIds.add(parentRef.id);
                }
            });

            // 4. Recreate missing docs
            for (const mId of missingIds) {
                const mRef = doc(db, collName, mId);
                const checkSnap = await getDoc(mRef);
                if (!checkSnap.exists()) {
                    await setDoc(mRef, {
                        nome: "Cliente Removido (" + mId.substring(0, 5).toUpperCase() + ")",
                        status: "removido",
                        statusPagamento: 2,
                        observacoes: "Restaurado automaticamente pelo sistema para manter o histórico financeiro.",
                        createdAt: new Date().toISOString(),
                        updatedAt: new Date().toISOString()
                    });
                    recoveredCount++;
                }
            }

            if (recoveredCount > 0) {
                clearFinancialCache();
                alert(`Sucesso! ${recoveredCount} mensalistas excluídos foram restaurados anonimamente. O histórico reaparecerá no faturamento e na lista após atualizar a página.`);
                window.location.reload();
            } else {
                alert("Nenhum histórico órfão encontrado. A base de dados está em dia!");
            }
        } catch (err: any) {
            console.error("Error recovering orphaned payments:", err);
            const msg = err?.message || "";
            const urlMatch = msg.match(/https:\/\/console\.firebase\.google\.com[^\s]*/);
            if (urlMatch) {
                alert("O Firebase requer um índice (collectionGroup) para esta operação.\n\nVamos abrir a página do Firebase para você criá-lo. Basta clicar em 'Create Index' na página que irá abrir. Após concluído (leva cerca de 5 a 10 minutos), tente novamente.");
                window.open(urlMatch[0], '_blank');
            } else {
                alert("Erro ao recuperar histórico. É possível que o banco precise de um índice para collectionGroup. O console do navegador pode ter um link direto para a criação.");
            }
        } finally {
            setRecovering(false);
        }
    };

    const repairInconsistentPayments = async () => {
        if (!confirm("Isso irá verificar todos os mensalistas e sincronizar o vencimento do perfil deles com o último registro de pagamento contratual (Mês/Ano). Deseja continuar?")) return;
        
        setRepairing(true);
        let fixedStatus = 0;
        const collName = getCollection('mensalistas');
        const now = new Date();
        now.setHours(0,0,0,0);

        try {
            const mensalistaSnap = await getDocs(collection(db, collName));
            
            for (const mDoc of mensalistaSnap.docs) {
                const data = mDoc.data() as any;
                const mId = mDoc.id;
                
                // Fetch full history for this mensalista
                const paymentsColl = collection(db, collName, mId, 'pagamentos');
                const pSnap = await getDocs(paymentsColl);
                const mPayments = pSnap.docs.map(d => ({ id: d.id, ...d.data() } as any));

                let updateData: any = null;

                if (mPayments.length === 0) {
                    // No history: Status 2 (Não Pago) and reset due to dataInicio
                    if (data.statusPagamento !== 2 || data.proximoVencimento !== data.dataInicio) {
                        updateData = {
                            ...updateData,
                            statusPagamento: 2,
                            status: data.status === 'removido' ? 'removido' : 'inativo',
                            proximoVencimento: data.dataInicio || '',
                            ultimaDataPagamento: '',
                            updatedAt: new Date().toISOString()
                        };
                    }
                } else {
                    // Sort by Contractual Reference Period (Year/Month)
                    const sorted = mPayments.sort((a: any, b: any) => {
                        const valA = (Number(a.anoReferencia || 0) * 100) + Number(a.mesReferencia || 0);
                        const valB = (Number(b.anoReferencia || 0) * 100) + Number(b.mesReferencia || 0);
                        return valB - valA;
                    });
                    
                    const latest = sorted[0];
                    
                    // Recalculate status based on the latest contractual due date
                    // Support both Date object and "dd/MM/yyyy" string
                    let vDate: Date | null = null;
                    if (latest.dataVencimento) {
                        const parts = latest.dataVencimento.split('/');
                        if (parts.length === 3) {
                            vDate = new Date(Number(parts[2]), Number(parts[1]) - 1, Number(parts[0]), 23, 59, 59);
                        }
                    }

                    if (vDate) {
                        const isAhead = now.getTime() <= vDate.getTime();
                        const correctStatus = isAhead ? 0 : 1;

                        if (data.statusPagamento !== correctStatus || 
                            data.proximoVencimento !== latest.dataVencimento ||
                            data.ultimaDataPagamento !== latest.dataPagamento) {
                            
                            updateData = {
                                ...updateData,
                                statusPagamento: correctStatus,
                                status: data.status === 'removido' ? 'removido' : (isAhead ? 'ativo' : 'atrasado'),
                                proximoVencimento: latest.dataVencimento,
                                ultimaDataPagamento: latest.dataPagamento,
                                ultimoValorPago: latest.valorPago,
                                updatedAt: new Date().toISOString()
                            };
                        }
                    }
                }

                // Auto-fix name and force status for removed clients
                if (typeof data.nome === 'string' && data.nome.startsWith("Cliente Removido")) {
                    const isLegacyName = data.nome === "Cliente Removido (Recuperado)";
                    const shouldFixStatus = data.status !== 'removido' || (updateData && updateData.status !== 'removido');
                    
                    if (isLegacyName || shouldFixStatus) {
                        updateData = {
                            ...updateData,
                            status: "removido"
                        };
                        if (isLegacyName) {
                            updateData.nome = "Cliente Removido (" + mId.substring(0, 5).toUpperCase() + ")";
                        }
                    }
                }

                if (updateData) {
                    await updateDoc(doc(db, collName, mId), updateData);
                    fixedStatus++;
                }
            }

            await logAction(
                'UPDATE',
                'pagamento',
                'batch_repair',
                `Reparo global de histórico concluído: ${fixedStatus} perfis de mensalistas sincronizados.`
            );

            clearFinancialCache();
            alert(`Reparo concluído!\n- ${fixedStatus} cadastros de mensalistas foram corrigidos e sincronizados com seus respectivos históricos.`);
        } catch (err) {
            console.error("Repair Error:", err);
            alert("Erro ao realizar reparo. Verifique o console.");
        } finally {
            setRepairing(false);
        }
    };

    const handleDeletePayment = async (paymentId: string, mensalistaId: string) => {
        if (!confirm('Tem certeza que deseja excluir este registro de pagamento?')) return;

        try {
            const collName = getCollection('mensalistas');
            const payRef = doc(db, collName, mensalistaId, 'pagamentos', paymentId);
            await deleteDoc(payRef);

            // Recalculate status for this specific mensalista
            const otherPayments = payments.filter(p => p.mensalistaId === mensalistaId && p.id !== paymentId);
            
            if (otherPayments.length > 0) {
                const latest = [...otherPayments].sort((a, b) => {
                    const timeA = a.timestamp || 0;
                    const timeB = b.timestamp || 0;
                    return timeB - timeA;
                })[0];

                const [d, mon, y] = latest.dataPagamento.split('/').map(Number);
                const pDate = new Date(y, mon - 1, d);
                const today = new Date();
                today.setHours(0,0,0,0);
                const nextDue = new Date(pDate);
                nextDue.setMonth(nextDue.getMonth() + 1);
                const newStatus = today.getTime() <= nextDue.getTime() ? 0 : 1;

                await updateDoc(doc(db, collName, mensalistaId), {
                    statusPagamento: newStatus,
                    ultimaDataPagamento: latest.dataPagamento,
                    status: newStatus === 0 ? 'ativo' : 'atrasado',
                    updatedAt: new Date().toISOString()
                });
            } else {
                await updateDoc(doc(db, collName, mensalistaId), {
                    statusPagamento: 2,
                    ultimaDataPagamento: '',
                    status: 'inativo',
                    updatedAt: new Date().toISOString()
                });
            }
            await logAction(
                'DELETE',
                'pagamento',
                paymentId,
                `Exclusão de pagamento do mensalista ID: ${mensalistaId}`
            );
            alert('Pagamento excluído com sucesso!');
        } catch (err) {
            console.error("Error deleting payment:", err);
            alert('Erro ao excluir pagamento.');
        }
    };

    const filteredPayments = payments.filter(p => 
        (p.mensalistaNome?.toLowerCase() || '').includes(searchTerm.toLowerCase()) ||
        String(p.mesReferencia).includes(searchTerm)
    );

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

    // Grouping Logic
    const groupedPayments = filteredPayments.reduce((acc, p) => {
        if (!acc[p.mensalistaId]) {
            acc[p.mensalistaId] = {
                id: p.mensalistaId,
                nome: p.mensalistaNome || 'Mensalista',
                status: (p as any).mensalistaStatus || '',
                dataRecent: p.dataPagamento,
                payments: []
            };
        }
        acc[p.mensalistaId].payments.push(p);
        return acc;
    }, {} as Record<string, { id: string, nome: string, status: string, dataRecent: string, payments: any[] }>);

    const groups = Object.values(groupedPayments);

    return (
        <div className="">
            <div className="page-title">
                <div className="title_left">
                    <h3>Histórico de Pagamentos</h3>
                </div>
                <div className="title_right">
                    <div className="pull-right">
                        <button 
                            className="btn btn-info" 
                            style={{ marginRight: '10px' }}
                            onClick={recoverOrphanedPayments}
                            disabled={recovering || loading}
                        >
                            <i className={`fa ${recovering ? 'fa-spinner fa-spin' : 'fa-history'}`}></i> {recovering ? 'Recuperando...' : 'Recuperar Excluídos'}
                        </button>
                        <button 
                            className="btn btn-warning" 
                            style={{ marginRight: '10px' }}
                            onClick={repairInconsistentPayments}
                            disabled={repairing || loading}
                        >
                            <i className={`fa ${repairing ? 'fa-spinner fa-spin' : 'fa-wrench'}`}></i> {repairing ? 'Reparar Histórico' : 'Reparar Histórico'}
                        </button>
                        <Link to="/pagamentos/novo" className="btn btn-success"><i className="fa fa-plus"></i> Novo Cadastro de Pagamento</Link>
                    </div>
                </div>
            </div>

            <div className="clearfix"></div>

            <div className="row">
                <div className="col-md-12 col-sm-12">
                    <div className="x_panel">
                        <div className="x_title d-flex justify-content-between align-items-center">
                            <h2>Transações Recentes <small>{payments.length} registros no total</small></h2>
                            <div className="col-md-4 col-sm-4 p-0">
                                <div className="input-group">
                                    <input 
                                        type="text" 
                                        className="form-control" 
                                        placeholder="Pesquisar por mensalista ou mês..." 
                                        value={searchTerm}
                                        onChange={(e) => setSearchTerm(e.target.value)}
                                    />
                                    <span className="input-group-btn">
                                        <button className="btn btn-default" type="button"><i className="fa fa-search"></i></button>
                                    </span>
                                </div>
                            </div>
                            <div className="clearfix"></div>
                        </div>
                        <div className="x_content">
                            <div className="table-responsive">
                                <table className="table table-striped jambo_table bulk_action">
                                    <thead>
                                        <tr className="headings">
                                            <th className="column-title">Mensalista</th>
                                            <th className="column-title">Mês Referência</th>
                                            <th className="column-title">Valor</th>
                                            <th className="column-title">Data Pagamento</th>
                                            <th className="column-title">Método</th>
                                            <th className="column-title">Observações</th>
                                            <th className="column-title no-link last"><span className="nobr">Ação</span></th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {loading ? (
                                            <tr><td colSpan={7} className="text-center">Carregando...</td></tr>
                                        ) : groups.length === 0 ? (
                                            <tr><td colSpan={7} className="text-center">Nenhum pagamento encontrado.</td></tr>
                                        ) : groups.map(group => (
                                            <React.Fragment key={group.id}>
                                                {/* Group Header Row */}
                                                <tr 
                                                    className="even pointer group-header" 
                                                    onClick={() => toggleRow(group.id)}
                                                    style={{ cursor: 'pointer', backgroundColor: '#f9f9f9', fontWeight: 'bold' }}
                                                >
                                                    <td colSpan={6}>
                                                        <i className={`fa ${expandedRows.has(group.id) ? 'fa-minus-square-o' : 'fa-plus-square-o'}`} style={{ marginRight: '10px' }}></i>
                                                        <span style={group.status === 'removido' ? { textDecoration: 'line-through', color: '#999' } : {}}>
                                                            {group.nome}
                                                        </span>
                                                        {group.status === 'removido' && (
                                                            <span className="badge bg-secondary text-light" style={{ marginLeft: '10px' }}>REMOVIDO</span>
                                                        )}
                                                        <span className="badge bg-info" style={{ marginLeft: '10px' }}>{group.payments.length} pagamento(s)</span>
                                                    </td>
                                                    <td className="last">
                                                        <Link to={`/mensalistas/perfil/${group.id}`} className="btn btn-xs btn-default" onClick={(e) => e.stopPropagation()}>
                                                            <i className="fa fa-user"></i> Ver Perfil
                                                        </Link>
                                                    </td>
                                                </tr>
                                                
                                                {/* Detail Rows (if expanded) */}
                                                {expandedRows.has(group.id) && group.payments.map((p, idx) => (
                                                    <tr key={p.id} className="detail-row" style={{ backgroundColor: '#fff', fontSize: '0.95em' }}>
                                                        <td style={{ paddingLeft: '40px', color: '#777' }}>— {idx + 1}º Registro</td>
                                                        <td>{String(p.mesReferencia).padStart(2, '0')}/{p.anoReferencia}</td>
                                                        <td>R$ {(p.valorPago || 0).toFixed(2)}</td>
                                                        <td>{p.dataPagamento || '-'}</td>
                                                        <td>{getPaymentMethodLabel(p.formaPagamento)}</td>
                                                        <td>{p.observacoes || '-'}</td>
                                                        <td className="last">
                                                            <div className="btn-group">
                                                                <Link to={`/pagamentos/novo?mensalistaId=${p.mensalistaId}&paymentId=${p.docId}`} className="btn btn-xs btn-info" title="Editar">
                                                                    <i className="fa fa-edit"></i>
                                                                </Link>
                                                                <button 
                                                                    className="btn btn-xs btn-danger" 
                                                                    onClick={() => handleDeletePayment(p.id, p.mensalistaId)}
                                                                    title="Excluir"
                                                                >
                                                                    <i className="fa fa-trash"></i>
                                                                </button>
                                                            </div>
                                                        </td>
                                                    </tr>
                                                ))}
                                            </React.Fragment>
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

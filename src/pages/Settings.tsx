import React, { useState, useEffect } from 'react';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useGlobalConfig } from '../hooks/useGlobalConfig';
import { useCollections } from '../hooks/useCollections';
import { useAudit } from '../hooks/useAudit';
import type { GlobalConfig } from '../types';

export const Settings: React.FC = () => {
    const { config: remoteConfig, loading: configLoading } = useGlobalConfig();
    const { getCollection } = useCollections();
    const { logAction } = useAudit();
    const [config, setConfig] = useState<Partial<GlobalConfig>>({
        nome: '',
        cnpj: '',
        endereco: '',
        telefone: '',
        horario: '',
        horariosEstruturados: [
            { diaSemana: 'Segunda a Sexta', abertura: '07:30', fechamento: '22:30', fechado: false },
            { diaSemana: 'Sábado', abertura: '08:00', fechamento: '13:00', fechado: false },
            { diaSemana: 'Domingo', abertura: '', fechamento: '', fechado: true }
        ],
        formasPagamento: []
    });
    const [priceConfig, setPriceConfig] = useState<any>({
        mensalidadeCarroDiurno: 0,
        mensalidadeCarroNoturno: 0,
        mensalidadeMotoDiurno: 0,
        mensalidadeMotoNoturno: 0,
        mensalidadeBicicletaDiurno: 0,
        mensalidadeBicicletaNoturno: 0,
        cobrarMensalistaForaDoDia: false,
        adicionalFimDeSemanaCarro: 0,
        diariaExtraMensalistaCarro: 0,
        adicionalFimDeSemanaMoto: 0,
        diariaExtraMensalistaMoto: 0,
        adicionalFimDeSemanaBicicleta: 0,
        diariaExtraMensalistaBicicleta: 0,
        carroDiurno: 0,
        carroNoturno: 0,
        carroAdicional: 0,
        motoDiurno: 0,
        motoNoturno: 0,
        motoAdicional: 0,
        bicicletaDiurno: 0,
        bicicletaNoturno: 0,
        bicicletaAdicional: 0,
        inicioNoturnoIsoFormat: '18:00',
        vagasCapacete: 0,
        vagasCarroDiurno: 0,
        vagasCarroNoturno: 0,
        vagasMotoDiurno: 0,
        vagasMotoNoturno: 0,
        vagasBicicletaDiurno: 0,
        vagasBicicletaNoturno: 0
    });
    const [isSaving, setIsSaving] = useState(false);
    const [showFdsExplanation, setShowFdsExplanation] = useState(false);

    useEffect(() => {
        if (remoteConfig) {
            setConfig({
                ...remoteConfig,
                // Ensure default values for new fields
                assinaturaUrl: remoteConfig.assinaturaUrl || '',
                horariosEstruturados: remoteConfig.horariosEstruturados || [
                    { diaSemana: 'Segunda a Sexta', abertura: '07:30', fechamento: '22:30', fechado: false },
                    { diaSemana: 'Sábado', abertura: '08:00', fechamento: '13:00', fechado: false },
                    { diaSemana: 'Domingo', abertura: '', fechamento: '', fechado: true }
                ]
            });
        }
    }, [remoteConfig]);

    const [signatureFile, setSignatureFile] = useState<string | null>(null);
    const [cropArea, setCropArea] = useState({ x: 10, y: 10, width: 80, height: 80 }); // Percentages
    const imgRef = React.useRef<HTMLImageElement>(null);

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) {
            const reader = new FileReader();
            reader.onload = () => {
                setSignatureFile(reader.result as string);
                setCropArea({ x: 10, y: 10, width: 80, height: 80 });
            };
            reader.readAsDataURL(file);
        }
    };

    const applyCrop = () => {
        if (imgRef.current && signatureFile) {
            const img = imgRef.current;
            const canvas = document.createElement('canvas');
            const scaleX = img.naturalWidth / 100;
            const scaleY = img.naturalHeight / 100;
            
            const targetW = (cropArea.width * scaleX);
            const targetH = (cropArea.height * scaleY);

            canvas.width = targetW;
            canvas.height = targetH;
            const ctx = canvas.getContext('2d');
            
            if (ctx) {
                ctx.drawImage(
                    img,
                    cropArea.x * scaleX, 
                    cropArea.y * scaleY, 
                    targetW, 
                    targetH,
                    0, 0, targetW, targetH
                );
                const base64 = canvas.toDataURL('image/png');
                setConfig({ ...config, assinaturaUrl: base64 });
                setSignatureFile(null);
            }
        }
    };

    useEffect(() => {
        const fetchPrices = async () => {
            const collName = getCollection('configuracoes');
            const snap = await getDoc(doc(db, collName, 'tabela_atual'));
            if (snap.exists()) {
                setPriceConfig(snap.data() as any);
            }
        };
        fetchPrices();
    }, [getCollection]);

    const handleSave = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsSaving(true);
        try {
            const collName = getCollection('configuracoes');
            const globalData = { ...config };
            
            if (globalData.horariosEstruturados && globalData.horariosEstruturados.length > 0) {
                globalData.horario = globalData.horariosEstruturados.map(h => {
                    if (h.fechado) return `${h.diaSemana}: Fechado`;
                    return `${h.diaSemana}: ${h.abertura} às ${h.fechamento}`;
                }).join('\n');
            }

            delete (globalData as any).id;
            await setDoc(doc(db, collName, 'global'), globalData);
            
            // Save Prices
            await setDoc(doc(db, collName, 'tabela_atual'), priceConfig, { merge: true });

            await logAction(
                'UPDATE',
                'configuracao',
                'global',
                'Atualização das configurações gerais e tabela de preços do estacionamento'
            );

            alert('Configurações salvas com sucesso!');
        } catch (err) {
            console.error("Error saving config:", err);
            alert('Erro ao salvar configurações.');
        } finally {
            setIsSaving(false);
        }
    };

    if (configLoading) return <div className="text-center p-5">Carregando configurações...</div>;

    return (
        <div className="">
            <div className="page-title">
                <div className="title_left">
                    <h3>Configurações do Estacionamento</h3>
                </div>
            </div>
            <div className="clearfix"></div>

            <div className="row">
                <div className="col-md-12 col-sm-12">
                    <div className="x_panel">
                        <div className="x_title">
                            <h2>Dados Públicos <small>Exibidos no ParaFatec Client</small></h2>
                            <div className="clearfix"></div>
                        </div>
                        <div className="x_content">
                            <form className="form-horizontal form-label-left" onSubmit={handleSave}>
                                <div className="form-group row">
                                    <label className="control-label col-md-3 col-sm-3">Nome Fantasia</label>
                                    <div className="col-md-9 col-sm-9">
                                        <input 
                                            type="text" 
                                            className="form-control" 
                                            value={config.nome}
                                            onChange={e => setConfig({...config, nome: e.target.value})}
                                            required
                                        />
                                    </div>
                                </div>
                                <div className="form-group row">
                                    <label className="control-label col-md-3 col-sm-3">CNPJ</label>
                                    <div className="col-md-9 col-sm-9">
                                        <input 
                                            type="text" 
                                            className="form-control" 
                                            value={config.cnpj || ''}
                                            onChange={e => setConfig({...config, cnpj: e.target.value})}
                                            placeholder="XX.XXX.XXX/0001-XX"
                                        />
                                        <small className="text-muted">Usado no cabeçalho dos recibos emitidos.</small>
                                    </div>
                                </div>
                                <div className="form-group row">
                                    <label className="control-label col-md-3 col-sm-3">Endereço Completo</label>
                                    <div className="col-md-9 col-sm-9">
                                        <input 
                                            type="text" 
                                            className="form-control" 
                                            value={config.endereco}
                                            onChange={e => setConfig({...config, endereco: e.target.value})}
                                            required
                                        />
                                    </div>
                                </div>
                                <div className="form-group row">
                                    <label className="control-label col-md-3 col-sm-3">Telefone Suporte</label>
                                    <div className="col-md-9 col-sm-9">
                                        <input 
                                            type="text" 
                                            className="form-control" 
                                            value={config.telefone}
                                            onChange={e => setConfig({...config, telefone: e.target.value})}
                                            required
                                        />
                                    </div>
                                </div>
                                <div className="form-group row">
                                    <label className="control-label col-md-3 col-sm-3">Horário de Funcionamento</label>
                                    <div className="col-md-9 col-sm-9">
                                        <div className="card p-3 bg-light border-0">
                                            {config.horariosEstruturados?.map((h, i) => (
                                                <div key={i} className="row mb-2 align-items-center">
                                                    <div className="col-md-4 mb-1 mb-md-0">
                                                        <input type="text" className="form-control form-control-sm" value={h.diaSemana} onChange={e => {
                                                            const arr = [...(config.horariosEstruturados || [])];
                                                            arr[i] = { ...arr[i], diaSemana: e.target.value };
                                                            setConfig({...config, horariosEstruturados: arr});
                                                        }} placeholder="Ex: Segunda a Sexta" required />
                                                    </div>
                                                    <div className="col-md-3 mb-1 mb-md-0">
                                                        <input type="time" className="form-control form-control-sm" value={h.abertura} disabled={h.fechado} onChange={e => {
                                                            const arr = [...(config.horariosEstruturados || [])];
                                                            arr[i] = { ...arr[i], abertura: e.target.value };
                                                            setConfig({...config, horariosEstruturados: arr});
                                                        }} required={!h.fechado} />
                                                    </div>
                                                    <div className="col-md-3 mb-1 mb-md-0">
                                                        <input type="time" className="form-control form-control-sm" value={h.fechamento} disabled={h.fechado} onChange={e => {
                                                            const arr = [...(config.horariosEstruturados || [])];
                                                            arr[i] = { ...arr[i], fechamento: e.target.value };
                                                            setConfig({...config, horariosEstruturados: arr});
                                                        }} required={!h.fechado} />
                                                    </div>
                                                    <div className="col-md-2 d-flex align-items-center justify-content-between">
                                                        <div className="form-check m-0">
                                                            <input type="checkbox" className="form-check-input" checked={h.fechado} onChange={e => {
                                                                const arr = [...(config.horariosEstruturados || [])];
                                                                arr[i] = { ...arr[i], fechado: e.target.checked };
                                                                setConfig({...config, horariosEstruturados: arr});
                                                            }} id={`fechado-${i}`} />
                                                            <label className="form-check-label text-muted small" htmlFor={`fechado-${i}`}>Fechado</label>
                                                        </div>
                                                        <button type="button" className="btn btn-sm btn-link text-danger p-0" onClick={() => {
                                                            const arr = config.horariosEstruturados!.filter((_, idx) => idx !== i);
                                                            setConfig({...config, horariosEstruturados: arr});
                                                        }}>
                                                            <i className="fa fa-trash"></i>
                                                        </button>
                                                    </div>
                                                </div>
                                            ))}
                                            <button type="button" className="btn btn-sm btn-outline-secondary mt-2" onClick={() => {
                                                setConfig({...config, horariosEstruturados: [...(config.horariosEstruturados || []), {diaSemana: '', abertura: '', fechamento: '', fechado: false}]});
                                            }}>
                                                + Adicionar dia
                                            </button>
                                            <small className="text-muted mt-2 d-block">
                                                * Ao salvar, isso gerará automaticamente a configuração de texto padrão para os apps legados.
                                            </small>
                                        </div>
                                    </div>
                                </div>
                                <div className="form-group row">
                                    <label className="control-label col-md-3 col-sm-3">Chave PIX (Autoatendimento)</label>
                                    <div className="col-md-9 col-sm-9">
                                        <input 
                                            type="text" 
                                            className="form-control" 
                                            value={config.chavePix || ''}
                                            onChange={e => setConfig({...config, chavePix: e.target.value})}
                                            placeholder="E-mail, CPF/CNPJ, Celular ou Chave Aleatória"
                                        />
                                        <small className="text-muted">Usada para gerar o QR Code Dinâmico no terminal e renovação via App do Mensalista.</small>
                                    </div>
                                </div>
                                <div className="form-group row">
                                    <label className="control-label col-md-3 col-sm-3">Tipo da Chave PIX</label>
                                    <div className="col-md-9 col-sm-9">
                                        <select 
                                            className="form-control" 
                                            value={config.tipoChavePix || 'aleatoria'}
                                            onChange={e => setConfig({...config, tipoChavePix: e.target.value as any})}
                                        >
                                            <option value="cpf_cnpj">CPF / CNPJ</option>
                                            <option value="email">E-mail</option>
                                            <option value="telefone">Telefone</option>
                                            <option value="aleatoria">Chave Aleatória</option>
                                        </select>
                                    </div>
                                </div>
                                <div className="form-group row">
                                    <label className="control-label col-md-3 col-sm-3">Nome do Recebedor PIX</label>
                                    <div className="col-md-9 col-sm-9">
                                        <input 
                                            type="text" 
                                            className="form-control" 
                                            value={config.nomeRecebedorPix || ''}
                                            onChange={e => setConfig({...config, nomeRecebedorPix: e.target.value})}
                                            placeholder="Nome que aparece no banco (ex: João Silva, Estacionamento LTDA)"
                                        />
                                        <small className="text-muted">Obrigatório para gerar o QR Code PIX (BACEN) compatível com todos os bancos.</small>
                                    </div>
                                </div>

                                <div className="ln_solid"></div>
                                
                                <div className="form-group row">
                                    <label className="control-label col-md-3 col-sm-3 font-weight-bold">Tabela de Preços (Mensalistas)</label>
                                    <div className="col-md-9 col-sm-9">
                                        <div className="row">
                                            <div className="col-md-3 mb-3">
                                                <label className="small">Carro - Diurno</label>
                                                <div className="input-group">
                                                    <div className="input-group-prepend"><span className="input-group-text">R$</span></div>
                                                    <input type="number" step="0.01" className="form-control" value={priceConfig.mensalidadeCarroDiurno} onChange={e => setPriceConfig({...priceConfig, mensalidadeCarroDiurno: parseFloat(e.target.value)})}/>
                                                </div>
                                            </div>
                                            <div className="col-md-3 mb-3">
                                                <label className="small">Carro - Noturno</label>
                                                <div className="input-group">
                                                    <div className="input-group-prepend"><span className="input-group-text">R$</span></div>
                                                    <input type="number" step="0.01" className="form-control" value={priceConfig.mensalidadeCarroNoturno} onChange={e => setPriceConfig({...priceConfig, mensalidadeCarroNoturno: parseFloat(e.target.value)})}/>
                                                </div>
                                            </div>
                                            <div className="col-md-3 mb-3">
                                                <label className="small">Moto - Diurno</label>
                                                <div className="input-group">
                                                    <div className="input-group-prepend"><span className="input-group-text">R$</span></div>
                                                    <input type="number" step="0.01" className="form-control" value={priceConfig.mensalidadeMotoDiurno} onChange={e => setPriceConfig({...priceConfig, mensalidadeMotoDiurno: parseFloat(e.target.value)})}/>
                                                </div>
                                            </div>
                                            <div className="col-md-3 mb-3">
                                                <label className="small">Moto - Noturno</label>
                                                <div className="input-group">
                                                    <div className="input-group-prepend"><span className="input-group-text">R$</span></div>
                                                    <input type="number" step="0.01" className="form-control" value={priceConfig.mensalidadeMotoNoturno} onChange={e => setPriceConfig({...priceConfig, mensalidadeMotoNoturno: parseFloat(e.target.value)})}/>
                                                </div>
                                            </div>
                                            <div className="col-md-3 mb-3">
                                                <label className="small">Bike - Diurno</label>
                                                <div className="input-group">
                                                    <div className="input-group-prepend"><span className="input-group-text">R$</span></div>
                                                    <input type="number" step="0.01" className="form-control" value={priceConfig.mensalidadeBicicletaDiurno} onChange={e => setPriceConfig({...priceConfig, mensalidadeBicicletaDiurno: parseFloat(e.target.value)})}/>
                                                </div>
                                            </div>
                                            <div className="col-md-3 mb-3">
                                                <label className="small">Bike - Noturno</label>
                                                <div className="input-group">
                                                    <div className="input-group-prepend"><span className="input-group-text">R$</span></div>
                                                    <input type="number" step="0.01" className="form-control" value={priceConfig.mensalidadeBicicletaNoturno} onChange={e => setPriceConfig({...priceConfig, mensalidadeBicicletaNoturno: parseFloat(e.target.value)})}/>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                <div className="ln_solid"></div>

                                <div className="form-group row">
                                    <label className="control-label col-md-3 col-sm-3 font-weight-bold">Finais de Semana (Mensalistas)</label>
                                    <div className="col-md-9 col-sm-9">
                                        <div className="mb-3 p-3 bg-light border rounded">
                                            <div className="d-flex justify-content-between align-items-center mb-3 flex-wrap">
                                                <div className="form-check m-0">
                                                    <input 
                                                        type="checkbox" 
                                                        className="form-check-input" 
                                                        id="chkCobrarForaDoDia"
                                                        checked={!!priceConfig.cobrarMensalistaForaDoDia}
                                                        onChange={e => setPriceConfig({...priceConfig, cobrarMensalistaForaDoDia: e.target.checked})}
                                                    />
                                                    <label className="form-check-label font-weight-bold" htmlFor="chkCobrarForaDoDia">
                                                        Cobrar Diária Avulsa de Mensalistas fora dos dias permitidos
                                                    </label>
                                                </div>
                                                <button type="button" className="btn btn-sm btn-info m-0 mt-2 mt-md-0" onClick={() => setShowFdsExplanation(!showFdsExplanation)}>
                                                    <i className={`fa fa-${showFdsExplanation ? 'times' : 'question-circle'} mr-1`}></i>
                                                    {showFdsExplanation ? 'Fechar Explicação' : 'Entender como funciona'}
                                                </button>
                                            </div>

                                            {showFdsExplanation && (
                                                <div className="alert alert-info small shadow-sm mb-4">
                                                    <h6 className="font-weight-bold text-info border-bottom border-info pb-2"><i className="fa fa-info-circle"></i> Como funciona a Cobrança de Mensalistas?</h6>
                                                    <p className="mt-2 text-dark">Esta funcionalidade permite que você gerencie mensalistas que usam o estacionamento em dias específicos ou cobrá-los de forma avulsa quando utilizam fora do contratado (ex: finais de semana).</p>
                                                    <ul className="text-dark" style={{ paddingLeft: '20px' }}>
                                                        <li className="mb-2"><strong>Como configurar os dias:</strong> Na aba de <em>Cadastro de Mensalista</em>, você escolhe quais dias da semana o plano daquele cliente cobre. Se não marcar nada, por padrão, ele pode entrar todos os dias.</li>
                                                        <li className="mb-2"><strong>Adicional na Mensalidade (Plano FDS):</strong> Se um cliente quiser incluir o fim de semana no pacote mensal de forma definitiva, você pode marcar "Sábado" ou "Domingo" no cadastro dele. O sistema somará o valor preenchido no campo <em>"Adicional na Mensalidade"</em> ao valor da mensalidade base que ele paga todo mês.</li>
                                                        <li className="mb-2"><strong>Diária Extra Avulsa (Pay-per-use):</strong> Se o cliente <strong>NÃO</strong> tem o final de semana no pacote, mas vem ao estacionamento em um sábado e entra (Check-in), o sistema gera um ticket automático onde a flag <code>isUsoExtraMensalista</code> é ativada. Na saída, o Totem/Cancela ou o App do Operador (POS) vão cobrar dele automaticamente o valor estipulado no campo <em>"Diária Extra Avulsa"</em>.</li>
                                                        <li className="mb-1"><strong>Visão do Cliente:</strong> O aplicativo do usuário (ParaFatec Client) avisa o cliente, diretamente no seu Perfil de Assinatura, sobre quais dias ele tem cobertura e os exatos valores extras que ele terá que pagar caso venha ao estacionamento nos dias não autorizados.</li>
                                                    </ul>
                                                </div>
                                            )}

                                            <small className="text-muted d-block mb-3">
                                                Se ativado, mensalistas que entrarem em dias que não estão no seu plano (ex: Sábado) pagarão a diária extra configurada abaixo.
                                            </small>
                                            
                                            <div className="row">
                                                <div className="col-md-12"><h6 className="text-primary border-bottom pb-1 mb-3">Carros</h6></div>
                                                <div className="col-md-4 mb-3">
                                                    <label className="small">Adicional na Mensalidade (Plano FDS)</label>
                                                    <div className="input-group">
                                                        <div className="input-group-prepend"><span className="input-group-text">R$</span></div>
                                                        <input type="number" step="0.01" className="form-control" value={priceConfig.adicionalFimDeSemanaCarro || 0} onChange={e => setPriceConfig({...priceConfig, adicionalFimDeSemanaCarro: parseFloat(e.target.value) || 0})}/>
                                                    </div>
                                                </div>
                                                <div className="col-md-4 mb-3">
                                                    <label className="small">Diária Extra Avulsa (Se cobrar fora do dia)</label>
                                                    <div className="input-group">
                                                        <div className="input-group-prepend"><span className="input-group-text">R$</span></div>
                                                        <input type="number" step="0.01" className="form-control" value={priceConfig.diariaExtraMensalistaCarro || 0} onChange={e => setPriceConfig({...priceConfig, diariaExtraMensalistaCarro: parseFloat(e.target.value) || 0})}/>
                                                    </div>
                                                </div>
                                            </div>
                                            <div className="row">
                                                <div className="col-md-12"><h6 className="text-secondary border-bottom pb-1 mb-3">Motos</h6></div>
                                                <div className="col-md-4 mb-3">
                                                    <label className="small">Adicional na Mensalidade (Plano FDS)</label>
                                                    <div className="input-group">
                                                        <div className="input-group-prepend"><span className="input-group-text">R$</span></div>
                                                        <input type="number" step="0.01" className="form-control" value={priceConfig.adicionalFimDeSemanaMoto || 0} onChange={e => setPriceConfig({...priceConfig, adicionalFimDeSemanaMoto: parseFloat(e.target.value) || 0})}/>
                                                    </div>
                                                </div>
                                                <div className="col-md-4 mb-3">
                                                    <label className="small">Diária Extra Avulsa</label>
                                                    <div className="input-group">
                                                        <div className="input-group-prepend"><span className="input-group-text">R$</span></div>
                                                        <input type="number" step="0.01" className="form-control" value={priceConfig.diariaExtraMensalistaMoto || 0} onChange={e => setPriceConfig({...priceConfig, diariaExtraMensalistaMoto: parseFloat(e.target.value) || 0})}/>
                                                    </div>
                                                </div>
                                            </div>
                                            <div className="row">
                                                <div className="col-md-12"><h6 className="text-info border-bottom pb-1 mb-3">Bicicletas</h6></div>
                                                <div className="col-md-4 mb-3">
                                                    <label className="small">Adicional na Mensalidade (Plano FDS)</label>
                                                    <div className="input-group">
                                                        <div className="input-group-prepend"><span className="input-group-text">R$</span></div>
                                                        <input type="number" step="0.01" className="form-control" value={priceConfig.adicionalFimDeSemanaBicicleta || 0} onChange={e => setPriceConfig({...priceConfig, adicionalFimDeSemanaBicicleta: parseFloat(e.target.value) || 0})}/>
                                                    </div>
                                                </div>
                                                <div className="col-md-4 mb-3">
                                                    <label className="small">Diária Extra Avulsa</label>
                                                    <div className="input-group">
                                                        <div className="input-group-prepend"><span className="input-group-text">R$</span></div>
                                                        <input type="number" step="0.01" className="form-control" value={priceConfig.diariaExtraMensalistaBicicleta || 0} onChange={e => setPriceConfig({...priceConfig, diariaExtraMensalistaBicicleta: parseFloat(e.target.value) || 0})}/>
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                <div className="ln_solid"></div>

                                <div className="form-group row">
                                    <label className="control-label col-md-3 col-sm-3 font-weight-bold">Tabela de Preços (Diaristas)</label>
                                    <div className="col-md-9 col-sm-9">
                                        <div className="row mb-3">
                                            <div className="col-md-12"><h6 className="text-primary border-bottom pb-1 mb-3">Carros</h6></div>
                                            <div className="col-md-4 mb-3">
                                                <label className="small">Valor Diurno (1ª hora)</label>
                                                <div className="input-group">
                                                    <div className="input-group-prepend"><span className="input-group-text">R$</span></div>
                                                    <input type="number" step="0.01" className="form-control" value={priceConfig.carroDiurno} onChange={e => setPriceConfig({...priceConfig, carroDiurno: parseFloat(e.target.value)})}/>
                                                </div>
                                            </div>
                                            <div className="col-md-4 mb-3">
                                                <label className="small">Valor Noturno (1ª hora)</label>
                                                <div className="input-group">
                                                    <div className="input-group-prepend"><span className="input-group-text">R$</span></div>
                                                    <input type="number" step="0.01" className="form-control" value={priceConfig.carroNoturno} onChange={e => setPriceConfig({...priceConfig, carroNoturno: parseFloat(e.target.value)})}/>
                                                </div>
                                            </div>
                                            <div className="col-md-4 mb-3">
                                                <label className="small">Valor Adicional (por hora)</label>
                                                <div className="input-group">
                                                    <div className="input-group-prepend"><span className="input-group-text">R$</span></div>
                                                    <input type="number" step="0.01" className="form-control" value={priceConfig.carroAdicional} onChange={e => setPriceConfig({...priceConfig, carroAdicional: parseFloat(e.target.value)})}/>
                                                </div>
                                            </div>
                                        </div>

                                        <div className="row">
                                            <div className="col-md-12"><h6 className="text-secondary border-bottom pb-1 mb-3">Motos</h6></div>
                                            <div className="col-md-4 mb-3">
                                                <label className="small">Valor Diurno (1ª hora)</label>
                                                <div className="input-group">
                                                    <div className="input-group-prepend"><span className="input-group-text">R$</span></div>
                                                    <input type="number" step="0.01" className="form-control" value={priceConfig.motoDiurno} onChange={e => setPriceConfig({...priceConfig, motoDiurno: parseFloat(e.target.value)})}/>
                                                </div>
                                            </div>
                                            <div className="col-md-4 mb-3">
                                                <label className="small">Valor Noturno (1ª hora)</label>
                                                <div className="input-group">
                                                    <div className="input-group-prepend"><span className="input-group-text">R$</span></div>
                                                    <input type="number" step="0.01" className="form-control" value={priceConfig.motoNoturno} onChange={e => setPriceConfig({...priceConfig, motoNoturno: parseFloat(e.target.value)})}/>
                                                </div>
                                            </div>
                                            <div className="col-md-4 mb-3">
                                                <label className="small">Valor Adicional (por hora)</label>
                                                <div className="input-group">
                                                    <div className="input-group-prepend"><span className="input-group-text">R$</span></div>
                                                    <input type="number" step="0.01" className="form-control" value={priceConfig.motoAdicional} onChange={e => setPriceConfig({...priceConfig, motoAdicional: parseFloat(e.target.value)})}/>
                                                </div>
                                            </div>
                                        </div>

                                        <div className="row">
                                            <div className="col-md-12"><h6 className="text-info border-bottom pb-1 mb-3">Bicicletas</h6></div>
                                            <div className="col-md-4 mb-3">
                                                <label className="small">Valor Diurno (1ª hora)</label>
                                                <div className="input-group">
                                                    <div className="input-group-prepend"><span className="input-group-text">R$</span></div>
                                                    <input type="number" step="0.01" className="form-control" value={priceConfig.bicicletaDiurno} onChange={e => setPriceConfig({...priceConfig, bicicletaDiurno: parseFloat(e.target.value)})}/>
                                                </div>
                                            </div>
                                            <div className="col-md-4 mb-3">
                                                <label className="small">Valor Noturno (1ª hora)</label>
                                                <div className="input-group">
                                                    <div className="input-group-prepend"><span className="input-group-text">R$</span></div>
                                                    <input type="number" step="0.01" className="form-control" value={priceConfig.bicicletaNoturno} onChange={e => setPriceConfig({...priceConfig, bicicletaNoturno: parseFloat(e.target.value)})}/>
                                                </div>
                                            </div>
                                            <div className="col-md-4 mb-3">
                                                <label className="small">Valor Adicional (por hora)</label>
                                                <div className="input-group">
                                                    <div className="input-group-prepend"><span className="input-group-text">R$</span></div>
                                                    <input type="number" step="0.01" className="form-control" value={priceConfig.bicicletaAdicional} onChange={e => setPriceConfig({...priceConfig, bicicletaAdicional: parseFloat(e.target.value)})}/>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                <div className="ln_solid"></div>

                                <div className="ln_solid"></div>
                                
                                <div className="form-group row">
                                    <label className="control-label col-md-3 col-sm-3 font-weight-bold">Capacidade de Pátio</label>
                                    <div className="col-md-9 col-sm-9">
                                        <div className="row">
                                            <div className="col-md-3 mb-3">
                                                <label className="small">Vagas Carro - Diurno</label>
                                                <input type="number" className="form-control" value={priceConfig.vagasCarroDiurno || 0} onChange={e => setPriceConfig({...priceConfig, vagasCarroDiurno: parseInt(e.target.value) || 0})}/>
                                            </div>
                                            <div className="col-md-3 mb-3">
                                                <label className="small">Vagas Carro - Noturno</label>
                                                <input type="number" className="form-control" value={priceConfig.vagasCarroNoturno || 0} onChange={e => setPriceConfig({...priceConfig, vagasCarroNoturno: parseInt(e.target.value) || 0})}/>
                                            </div>
                                            <div className="col-md-3 mb-3">
                                                <label className="small">Vagas Moto - Diurno</label>
                                                <input type="number" className="form-control" value={priceConfig.vagasMotoDiurno || 0} onChange={e => setPriceConfig({...priceConfig, vagasMotoDiurno: parseInt(e.target.value) || 0})}/>
                                            </div>
                                            <div className="col-md-3 mb-3">
                                                <label className="small">Vagas Moto - Noturno</label>
                                                <input type="number" className="form-control" value={priceConfig.vagasMotoNoturno || 0} onChange={e => setPriceConfig({...priceConfig, vagasMotoNoturno: parseInt(e.target.value) || 0})}/>
                                            </div>
                                            <div className="col-md-3 mb-3">
                                                <label className="small">Vagas Bike - Diurno</label>
                                                <input type="number" className="form-control" value={priceConfig.vagasBicicletaDiurno || 0} onChange={e => setPriceConfig({...priceConfig, vagasBicicletaDiurno: parseInt(e.target.value) || 0})}/>
                                            </div>
                                            <div className="col-md-3 mb-3">
                                                <label className="small">Vagas Bike - Noturno</label>
                                                <input type="number" className="form-control" value={priceConfig.vagasBicicletaNoturno || 0} onChange={e => setPriceConfig({...priceConfig, vagasBicicletaNoturno: parseInt(e.target.value) || 0})}/>
                                            </div>
                                            <div className="col-md-6 mt-2">
                                                <label className="small">Número de Ganchos (Capacetes)</label>
                                                <input 
                                                    type="number" 
                                                    className="form-control" 
                                                    value={priceConfig.vagasCapacete || 0}
                                                    onChange={e => setPriceConfig({...priceConfig, vagasCapacete: parseInt(e.target.value) || 0})}
                                                />
                                                <small className="text-muted">Total de espaços numerados disponíveis para pendurar capacetes.</small>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                                
                                <div className="ln_solid"></div>

                                <div className="form-group row">
                                    <label className="control-label col-md-3 col-sm-3 font-weight-bold">Configurações de Período</label>
                                    <div className="col-md-9 col-sm-9">
                                        <div className="row">
                                            <div className="col-md-6">
                                                <label className="small">Início do Período Noturno</label>
                                                <input 
                                                    type="time" 
                                                    className="form-control" 
                                                    value={priceConfig.inicioNoturnoIsoFormat || '18:00'}
                                                    onChange={e => setPriceConfig({...priceConfig, inicioNoturnoIsoFormat: e.target.value})}
                                                />
                                                <small className="text-muted">A partir deste horário será cobrada a tarifa noturna.</small>
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                <div className="ln_solid"></div>
                                
                                <div className="form-group row">
                                    <label className="control-label col-md-3 col-sm-3 font-weight-bold">Assinatura do Emitente</label>
                                    <div className="col-md-9 col-sm-9">
                                        <div className="card shadow-none border p-3 bg-light">
                                            <div className="d-flex align-items-center gap-3 flex-wrap">
                                                {config.assinaturaUrl ? (
                                                    <div className="text-center">
                                                        <div className="mb-2 small text-muted">Assinatura Atual:</div>
                                                        <div style={{ background: '#fff', padding: '10px', border: '1px dashed #ccc', borderRadius: '4px' }}>
                                                            <img src={config.assinaturaUrl} alt="Assinatura" style={{ maxHeight: '60px', maxWidth: '200px' }} />
                                                        </div>
                                                        <button 
                                                            type="button" 
                                                            className="btn btn-sm btn-outline-danger mt-2"
                                                            onClick={() => setConfig({...config, assinaturaUrl: ''})}
                                                        >
                                                            Remover
                                                        </button>
                                                    </div>
                                                ) : (
                                                    <div className="text-muted small py-2">
                                                        Nenhuma assinatura cadastrada. Faça o upload de uma foto da sua assinatura em papel branco.
                                                    </div>
                                                )}

                                                <div className="flex-grow-1" style={{ minWidth: '200px' }}>
                                                    <input 
                                                        type="file" 
                                                        accept="image/*" 
                                                        className="form-control" 
                                                        onChange={handleFileChange}
                                                    />
                                                    <small className="text-muted d-block mt-1">
                                                        Recomendado: Assine em um papel branco liso com caneta preta ou azul escura.
                                                    </small>
                                                </div>
                                            </div>

                                            {signatureFile && (
                                                <div className="mt-4 border-top pt-3">
                                                    <div className="mb-2 font-weight-bold text-primary">Selecione a área da assinatura (Aproxime do texto):</div>
                                                    <div className="position-relative" style={{ maxHeight: '500px', overflow: 'auto', background: '#333', textAlign: 'center' }}>
                                                        <div className="position-relative d-inline-block">
                                                            <img 
                                                                ref={imgRef} 
                                                                src={signatureFile} 
                                                                alt="To crop" 
                                                                style={{ maxWidth: '100%', display: 'block' }} 
                                                            />
                                                            {/* Manual Crop Overlay */}
                                                            <div style={{
                                                                position: 'absolute',
                                                                border: '2px dashed #1ABB9C',
                                                                background: 'rgba(26, 187, 156, 0.1)',
                                                                left: `${cropArea.x}%`,
                                                                top: `${cropArea.y}%`,
                                                                width: `${cropArea.width}%`,
                                                                height: `${cropArea.height}%`,
                                                                pointerEvents: 'none'
                                                            }} />
                                                        </div>
                                                    </div>
                                                    
                                                    {/* Controls */}
                                                    <div className="row mt-3 px-3">
                                                        <div className="col-md-6">
                                                            <div className="mb-2 small">Posição Vertical e Horizontal:</div>
                                                            <input type="range" className="mb-1" value={cropArea.y} min="0" max="90" onChange={e => setCropArea({...cropArea, y: parseInt(e.target.value)})} />
                                                            <input type="range" value={cropArea.x} min="0" max="90" onChange={e => setCropArea({...cropArea, x: parseInt(e.target.value)})} />
                                                        </div>
                                                        <div className="col-md-6">
                                                            <div className="mb-2 small">Altura e Largura do Recorte:</div>
                                                            <input type="range" className="mb-1" value={cropArea.height} min="5" max="100" onChange={e => setCropArea({...cropArea, height: parseInt(e.target.value)})} />
                                                            <input type="range" value={cropArea.width} min="5" max="100" onChange={e => setCropArea({...cropArea, width: parseInt(e.target.value)})} />
                                                        </div>
                                                    </div>

                                                    <div className="mt-3 text-right">
                                                        <button 
                                                            type="button" 
                                                            className="btn btn-secondary mr-2"
                                                            onClick={() => setSignatureFile(null)}
                                                        >
                                                            Cancelar
                                                        </button>
                                                        <button 
                                                            type="button" 
                                                            className="btn btn-success"
                                                            onClick={applyCrop}
                                                        >
                                                            Gerar Assinatura
                                                        </button>
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                </div>

                                <div className="ln_solid"></div>

                                <div className="form-group row">
                                    <div className="col-md-9 col-sm-9 offset-md-3">
                                        <button type="submit" className="btn btn-primary" disabled={isSaving || !!signatureFile}>
                                            {isSaving ? 'Salvando...' : 'Salvar Alterações'}
                                        </button>
                                    </div>
                                </div>
                            </form>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

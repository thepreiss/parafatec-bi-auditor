import React, { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { doc, getDoc, addDoc, updateDoc, collection } from 'firebase/firestore';
import { db } from '../lib/firebase';
import type { Mensalista } from '../types';
import { useCollections } from '../hooks/useCollections';
import { useConfigs } from '../hooks/useConfigs';
import { useAudit } from '../hooks/useAudit';
import { maskPhone, validatePhone, validatePlate } from '../utils/validation';
import { encryptData, decryptData } from '../utils/encryption';

const toLocaleDate = (dateStr: string) => {
    if (!dateStr) return '';
    const [year, month, day] = dateStr.split('-');
    return `${day}/${month}/${year}`;
};

const fromLocaleDate = (dateStr: string) => {
    if (!dateStr || !dateStr.includes('/')) return dateStr;
    const [day, month, year] = dateStr.split('/');
    return `${year}-${month}-${day}`;
};

const CORES_PADRONIZADAS = ['Branco', 'Preto', 'Prata', 'Cinza', 'Vermelho', 'Azul', 'Marrom', 'Verde', 'Amarelo', 'Laranja', 'Dourado', 'Outra'];

// Sub-componente para gerenciar as chamadas de API por veículo
const VehicleRow = ({ v, onChange, onRemove, readonlyBike = false }: { v: any, index: number, onChange: (v: any) => void, onRemove?: () => void, readonlyBike?: boolean }) => {
    const [marcas, setMarcas] = useState<any[]>([]);
    const [modelos, setModelos] = useState<any[]>([]);
    const [loadingMarcas, setLoadingMarcas] = useState(false);
    const [loadingModelos, setLoadingModelos] = useState(false);

    const vehicleTypeStr = v.tipo === 1 ? 'motos' : (v.tipo === 2 ? 'carros' : '');

    useEffect(() => {
        if (!vehicleTypeStr) {
            setMarcas([]);
            return;
        }
        const fetchMarcas = async () => {
            setLoadingMarcas(true);
            try {
                const res = await fetch(`https://parallelum.com.br/fipe/api/v1/${vehicleTypeStr}/marcas`);
                const data = await res.json();
                setMarcas(data);
            } catch (e) { console.error(e); }
            setLoadingMarcas(false);
        };
        fetchMarcas();
    }, [vehicleTypeStr]);

    useEffect(() => {
        if (!v.marca || !vehicleTypeStr || marcas.length === 0) {
            setModelos([]);
            return;
        }
        // Descobre o código da marca pelo nome salvo
        const marcaEncontrada = marcas.find(m => m.nome === v.marca);
        if (!marcaEncontrada) return;

        const fetchModelos = async () => {
            setLoadingModelos(true);
            try {
                const res = await fetch(`https://parallelum.com.br/fipe/api/v1/${vehicleTypeStr}/marcas/${marcaEncontrada.codigo}/modelos`);
                const data = await res.json();
                setModelos(data.modelos);
            } catch (e) { console.error(e); }
            setLoadingModelos(false);
        };
        fetchModelos();
    }, [v.marca, vehicleTypeStr, marcas]);

    return (
        <div style={{ marginBottom: '15px', border: '1px solid #e5e5e5', padding: '15px', borderRadius: '4px', backgroundColor: '#fafafa' }}>
            <div className="row">
                <div className="col-md-3">
                    <label>Tipo</label>
                    <select 
                        className="form-control" 
                        value={v.tipo} 
                        onChange={e => {
                            const newType = Number(e.target.value);
                            let newPlaca = v.placa;
                            if (newType === 3 && !newPlaca.startsWith('BIK')) {
                                newPlaca = `BIK${Math.floor(1000 + Math.random() * 9000)}`;
                            }
                            onChange({ ...v, tipo: newType, placa: newPlaca, marca: '', modelo: '', cor: '' });
                        }}
                    >
                        <option value={2}>Carro</option>
                        <option value={1}>Moto</option>
                        <option value={3}>Bicicleta</option>
                    </select>
                </div>
                <div className="col-md-3">
                    <label>Placa</label>
                    <input 
                        type="text" 
                        className="form-control" 
                        placeholder={v.tipo === 3 ? "Placa Gerada" : "Placa"} 
                        required
                        value={v.placa} 
                        maxLength={7}
                        readOnly={v.tipo === 3 || readonlyBike}
                        style={(v.tipo === 3 || readonlyBike) ? { backgroundColor: '#eee', cursor: 'not-allowed', fontWeight: 'bold' } : {}}
                        onChange={e => onChange({ ...v, placa: e.target.value.replace(/[^a-zA-Z0-9]/g, '').toUpperCase() })} 
                    />
                </div>
                {v.tipo !== 3 && (
                    <>
                        <div className="col-md-3">
                            <label>Cor</label>
                            <select className="form-control" value={v.cor || ''} onChange={e => onChange({ ...v, cor: e.target.value })}>
                                <option value="">Selecione...</option>
                                {CORES_PADRONIZADAS.map(c => <option key={c} value={c}>{c}</option>)}
                            </select>
                        </div>
                        <div className="col-md-3" style={{ display: 'flex', alignItems: 'flex-end' }}>
                            {onRemove && (
                                <button type="button" className="btn btn-danger w-100 mb-0" onClick={onRemove}>
                                    <i className="fa fa-trash"></i> Remover Veículo
                                </button>
                            )}
                        </div>
                    </>
                )}
            </div>
            
            {v.tipo !== 3 && (
                <div className="row mt-2">
                    <div className="col-md-6">
                        <label>Marca {loadingMarcas && <i className="fa fa-spinner fa-spin"></i>}</label>
                        <select className="form-control" value={v.marca || ''} onChange={e => onChange({ ...v, marca: e.target.value, modelo: '' })}>
                            <option value="">Selecione a marca...</option>
                            {marcas.map(m => <option key={m.codigo} value={m.nome}>{m.nome}</option>)}
                        </select>
                    </div>
                    <div className="col-md-6">
                        <label>Modelo {loadingModelos && <i className="fa fa-spinner fa-spin"></i>}</label>
                        <select className="form-control" value={v.modelo || ''} onChange={e => onChange({ ...v, modelo: e.target.value })} disabled={!v.marca}>
                            <option value="">Selecione o modelo...</option>
                            {modelos.map(m => <option key={m.codigo} value={m.nome}>{m.nome}</option>)}
                        </select>
                    </div>
                </div>
            )}
        </div>
    );
};

export const MensalistaForm: React.FC = () => {
    const { id } = useParams();
    const navigate = useNavigate();
    const { getCollection } = useCollections();
    const { getPrice } = useConfigs();
    const { logAction } = useAudit();
    const [loading, setLoading] = useState(false);
    const [suggestedPrice, setSuggestedPrice] = useState(0);
    const [cityResults, setCityResults] = useState<any[]>([]);
    const [citySearch, setCitySearch] = useState('');
    const [searchingCity, setSearchingCity] = useState(false);
    const [successId, setSuccessId] = useState<string | null>(null);

    const generateQRToken = () => {
        return Math.random().toString(36).substring(2, 12).toUpperCase();
    };

    const commonCities = [
        { id: 3501608, nome: "Americana" },
        { id: 3545803, nome: "Santa Bárbara d'Oeste" },
        { id: 3533403, nome: "Nova Odessa" },
        { id: 3552403, nome: "Sumaré" },
        { id: 3526902, nome: "Limeira" },
        { id: 3536505, nome: "Paulínia" },
        { id: 3509502, nome: "Campinas" }
    ];

    const courses = [
        { id: 1, nome: "ADS" },
        { id: 2, nome: "Gestão Empresarial" },
        { id: 3, nome: "Jogos Digitais" },
        { id: 4, nome: "Logística" },
        { id: 5, nome: "Produção Têxtil" },
        { id: 6, nome: "Segurança da Informação" },
        { id: 7, nome: "Têxtil e Moda" },
        { id: 8, nome: "Outros" }
    ];

    const initialFormState: Partial<Mensalista> = {
        nome: '',
        telefone: '',
        celular: '',
        endereco: '',
        numero: '',
        bairro: '',
        cidadeNome: '',
        cidadeIbge: 0,
        cpf: '',
        email: '',
        dataNascimento: '',
        dataInicio: new Date().toISOString().split('T')[0],
        periodo: 3, // Noite
        curso: 1,
        semestre: 1,
        statusPagamento: 2, // Não pago
        ultimaDataPagamento: '',
        qrToken: generateQRToken(),
        veiculos: [{ placa: '', tipo: 2 }],
        diasPermitidos: [0, 1, 2, 3, 4, 5, 6]
    };

    const [formData, setFormData] = useState<Partial<Mensalista>>(initialFormState);

    const resetForm = () => {
        setFormData({ ...initialFormState, qrToken: generateQRToken() });
        setCitySearch('');
        setSuccessId(null);
    };

    useEffect(() => {
        if (id) {
            const fetchMensalista = async () => {
                const collName = getCollection('mensalistas');
                const docRef = doc(db, collName, id);
                const docSnap = await getDoc(docRef);
                if (docSnap.exists()) {
                    const data = docSnap.data() as any;
                    
                    // Legacy migration: if curso is string, find ID
                    let cursoId = 1;
                    if (typeof data.curso === 'string') {
                        const found = courses.find(c => c.nome.toLowerCase() === data.curso.toLowerCase());
                        cursoId = found ? found.id : 8;
                    } else {
                        cursoId = data.curso || 1;
                    }

                    // Legacy migration: period mapping
                    let periodoId = data.periodo || 3;
                    if (data.periodo === 'Diurno') periodoId = 1;
                    if (data.periodo === 'Noturno') periodoId = 3;

                    setFormData({
                        ...data,
                        cpf: data.cpf ? decryptData(data.cpf) : '',
                        email: data.email || '',
                        dataNascimento: data.dataNascimento ? decryptData(data.dataNascimento) : '',
                        curso: cursoId,
                        periodo: periodoId,
                        celular: data.celular || data.telefone || '',
                        endereco: data.endereco || '',
                        numero: data.numero || '',
                        bairro: data.bairro || '',
                        dataInicio: fromLocaleDate(data.dataInicio || (data.dataCadastro ? new Date(data.dataCadastro.seconds * 1000).toISOString().split('T')[0] : '')),
                        qrToken: data.qrToken || generateQRToken(),
                        statusPagamento: typeof data.statusPagamento === 'number' ? data.statusPagamento : 2,
                        veiculos: data.veiculos || [{ placa: data.placa || '', tipo: 2 }],
                        diasPermitidos: data.diasPermitidos || [0, 1, 2, 3, 4, 5, 6]
                    });
                    if (data.cidadeNome) setCitySearch(data.cidadeNome);
                }
            };
            fetchMensalista();
        }
    }, [id, getCollection]);

    // Auto-calculate Suggested Price (UI only)
    useEffect(() => {
        const primaryVehicle = formData.veiculos && formData.veiculos[0];
        if (primaryVehicle && formData.periodo) {
            const price = getPrice(primaryVehicle.tipo, formData.periodo);
            setSuggestedPrice(price);
        }
    }, [formData.veiculos, formData.periodo, getPrice]);

    const handleCitySearch = async (val: string) => {
        setCitySearch(val);
        
        // If user is typing and it doesn't match selected city, clear the IBGE ID to force re-selection
        if (formData.cidadeNome && val !== formData.cidadeNome) {
            setFormData(prev => ({ ...prev, cidadeIbge: 0, cidadeNome: '' }));
        }

        if (val.length < 3) {
            setCityResults([]);
            return;
        }
        setSearchingCity(true);
        try {
            const response = await fetch(`https://servicodados.ibge.gov.br/api/v1/localidades/municipios`);
            const data = await response.json();
            const filtered = data
                .filter((c: any) => c.nome.toLowerCase().includes(val.toLowerCase()))
                .slice(0, 8); 
            setCityResults(filtered);
        } catch (err) {
            console.error("City search error:", err);
        } finally {
            setSearchingCity(false);
        }
    };

    const selectCity = (city: any) => {
        setFormData({ ...formData, cidadeIbge: Number(city.id), cidadeNome: city.nome });
        setCitySearch(city.nome);
        setCityResults([]);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        try {
            if (!formData.celular || formData.celular.trim() === '') {
                setLoading(false);
                alert("Por favor, informe o celular.");
                return;
            }

            if (!validatePhone(formData.celular)) {
                setLoading(false);
                alert("Por favor, insira um celular válido com DDD (Ex: 11999999999).");
                return;
            }

            if (!formData.endereco || formData.endereco.trim() === '') {
                setLoading(false);
                alert("Por favor, informe o endereço da residência.");
                return;
            }

            if (!formData.numero || formData.numero.trim() === '') {
                setLoading(false);
                alert("Por favor, informe o número da residência (ou 'S/N').");
                return;
            }

            if (!formData.bairro || formData.bairro.trim() === '') {
                setLoading(false);
                alert("Por favor, informe o bairro.");
                return;
            }

            if (!formData.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
                setLoading(false);
                alert("Por favor, informe um e-mail válido.");
                return;
            }

            if (formData.veiculos?.some(v => v.tipo !== 3 && !validatePlate(v.placa))) {
                setLoading(false);
                alert("Por favor, verifique se todas as placas de Carro/Moto inseridas são válidas.");
                return;
            }

            if (!formData.cidadeIbge || formData.cidadeIbge === 0) {
                setLoading(false);
                alert("Por favor, selecione uma cidade válida da lista ou dos botões de sugestão.");
                return;
            }

            const collName = getCollection('mensalistas');
            const today = new Date().toISOString();
            
            // Clean up data for Firestore (Strict Standard)
            const { id: _, ...cleanData } = formData;

            const inicioStr = toLocaleDate(formData.dataInicio || '');

            const dataToSave = {
                ...cleanData,
                cpf: formData.cpf ? encryptData(formData.cpf) : '',
                dataNascimento: formData.dataNascimento ? encryptData(formData.dataNascimento) : '',
                cidadeIbge: Number(formData.cidadeIbge),
                dataInicio: inicioStr,
                dataCadastro: id ? (formData.dataCadastro || toLocaleDate(today.split('T')[0])) : toLocaleDate(today.split('T')[0]),
                proximoVencimento: id ? (formData.proximoVencimento || inicioStr) : inicioStr,
                diasPermitidos: formData.diasPermitidos || [0, 1, 2, 3, 4, 5, 6],
                updatedAt: today
            };
            
            if (id) {
                await updateDoc(doc(db, collName, id), dataToSave);
                await logAction(
                    'UPDATE',
                    'mensalista',
                    id,
                    `Mensalista atualizado: ${formData.nome}`,
                    dataToSave
                );
                alert("Mensalista atualizado com sucesso!");
                navigate('/mensalistas');
            } else {
                const newDoc = await addDoc(collection(db, collName), dataToSave);
                await logAction(
                    'CREATE',
                    'mensalista',
                    newDoc.id,
                    `Novo mensalista cadastrado: ${formData.nome}`,
                    dataToSave
                );
                setSuccessId(newDoc.id);
            }
        } catch (err: any) {
            console.error("Error saving mensalista:", err);
            const msg = err.code === 'permission-denied' 
                ? "Erro: Permissão negada no Firestore. (Verifique o App Check ou as Regras de Segurança)" 
                : (err.message || "Erro desconhecido.");
            alert(`Erro ao salvar mensalista: ${msg}`);
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="">
            <div className="page-title">
                <div className="title_left">
                    <button className="btn btn-sm btn-default" onClick={() => navigate(-1)} style={{ marginRight: '10px' }}>
                        <i className="fa fa-arrow-left"></i>
                    </button>
                    <h3>{id ? 'Editar Mensalista' : 'Novo Mensalista'}</h3>
                </div>
                <div className="title_right">
                    <div className="pull-right">
                        <span className="badge badge-info" style={{ fontSize: '14px', padding: '8px 12px' }}>
                            Mensalidade Sugerida: R$ {(suggestedPrice || 0).toFixed(2)}
                        </span>
                    </div>
                </div>
            </div>
            <div className="clearfix"></div>

            <div className="row">
                <div className="col-md-12 col-sm-12">
                    <div className="x_panel">
                        {successId ? (
                            <div className="x_content text-center" style={{ padding: '40px 20px' }}>
                                <i className="fa fa-check-circle text-success" style={{ fontSize: '80px', marginBottom: '20px' }}></i>
                                <h2 className="mb-4">Mensalista Cadastrado com Sucesso!</h2>
                                <p className="lead mb-5">O que você deseja fazer agora?</p>
                                
                                <div className="d-flex justify-content-center gap-3" style={{ display: 'flex', justifyContent: 'center', gap: '15px' }}>
                                    <button className="btn btn-lg btn-primary" onClick={() => navigate(`/pagamentos/novo?mensalistaId=${successId}`)}>
                                        <i className="fa fa-credit-card"></i> Registrar Pagamento
                                    </button>
                                    <button className="btn btn-lg btn-info" onClick={resetForm}>
                                        <i className="fa fa-plus"></i> Cadastrar Outro
                                    </button>
                                    <button className="btn btn-lg btn-default" onClick={() => navigate('/mensalistas')}>
                                        <i className="fa fa-list"></i> Voltar para Lista
                                    </button>
                                </div>
                            </div>
                        ) : (
                            <>
                                <div className="x_title">
                                    <h2>Informações Cadastrais <small>Preencha os campos abaixo</small></h2>
                                    <div className="clearfix"></div>
                                </div>
                                <div className="x_content">
                                    <br />
                                    <form className="form-horizontal form-label-left" onSubmit={handleSubmit}>
                                        {/* ... (Existing form content) ... */}
                                        {/* Note: I'm wrapping the existing form content in this condition */}
                                        <div className="item form-group">
                                            <label className="col-form-label col-md-3 col-sm-3 label-align">Nome Completo <span className="required">*</span></label>
                                            <div className="col-md-6 col-sm-6 ">
                                                <input 
                                                    type="text" 
                                                    className="form-control" 
                                                    required 
                                                    maxLength={60}
                                                    placeholder="Nome Completo"
                                                    value={formData.nome} 
                                                    onChange={e => setFormData({...formData, nome: e.target.value})} 
                                                />
                                            </div>
                                        </div>
                                        <div className="item form-group">
                                            <label className="col-form-label col-md-3 col-sm-3 label-align">CPF</label>
                                            <div className="col-md-2 col-sm-2">
                                                <input 
                                                    type="text" 
                                                    className="form-control" 
                                                    placeholder="000.000.000-00"
                                                    value={formData.cpf || ''} 
                                                    onChange={e => setFormData({...formData, cpf: e.target.value})} 
                                                />
                                            </div>
                                            <label className="col-form-label col-md-1 col-sm-1 label-align">Nasc.</label>
                                            <div className="col-md-2 col-sm-2">
                                                <input 
                                                    type="date" 
                                                    className="form-control" 
                                                    value={formData.dataNascimento || ''} 
                                                    onChange={e => setFormData({...formData, dataNascimento: e.target.value})} 
                                                />
                                            </div>
                                        </div>
                                        <div className="item form-group">
                                            <label className="col-form-label col-md-3 col-sm-3 label-align">E-mail</label>
                                            <div className="col-md-6 col-sm-6">
                                                <input 
                                                    type="email" 
                                                    className="form-control" 
                                                    placeholder="E-mail (opcional, para contato)"
                                                    value={formData.email || ''} 
                                                    onChange={e => setFormData({...formData, email: e.target.value})} 
                                                />
                                            </div>
                                        </div>
                                        <div className="item form-group">
                                            <label className="col-form-label col-md-3 col-sm-3 label-align">Telefone/Celular <span className="required">*</span></label>
                                            <div className="col-md-3 col-sm-3 ">
                                                <input 
                                                    type="text" 
                                                    className="form-control" 
                                                    placeholder="Telefone (Fixo)" 
                                                    value={formData.telefone} 
                                                    onChange={e => setFormData({...formData, telefone: maskPhone(e.target.value)})} 
                                                />
                                            </div>
                                            <div className="col-md-3 col-sm-3 ">
                                                <input 
                                                    type="text" 
                                                    className="form-control" 
                                                    placeholder="Celular (Obrigatório)" 
                                                    required 
                                                    value={formData.celular} 
                                                    onChange={e => setFormData({...formData, celular: maskPhone(e.target.value)})} 
                                                />
                                            </div>
                                        </div>
                                        
                                        <div className="item form-group">
                                            <label className="col-form-label col-md-3 col-sm-3 label-align">Cidade (IBGE) <span className="required">*</span></label>
                                            <div className="col-md-6 col-sm-6 " style={{ position: 'relative' }}>
                                                <div className="city-suggestions mb-2" style={{ marginBottom: '10px', display: 'flex', flexWrap: 'wrap', gap: '5px' }}>
                                                    {commonCities.map(city => (
                                                        <button 
                                                            key={city.id} 
                                                            type="button" 
                                                            className={`btn btn-xs ${formData.cidadeIbge === city.id ? 'btn-success' : 'btn-info'}`}
                                                            onClick={() => selectCity(city)}
                                                            style={{ margin: 0 }}
                                                        >
                                                            {city.nome}
                                                        </button>
                                                    ))}
                                                </div>
                                                <div className={`input-group ${formData.cidadeIbge ? 'has-success' : (citySearch.length > 2 ? 'has-error' : '')}`}>
                                                    <input 
                                                        type="text" 
                                                        className="form-control" 
                                                        placeholder="Digite para buscar cidade..."
                                                        value={citySearch} 
                                                        onChange={e => handleCitySearch(e.target.value)} 
                                                        required
                                                    />
                                                    {formData.cidadeIbge ? (
                                                        <span className="input-group-addon" style={{ background: '#dff0d8', color: '#3c763d', border: '1px solid #d6e9c6' }}>
                                                            <i className="fa fa-check"></i>
                                                        </span>
                                                    ) : null}
                                                </div>
                                                {searchingCity && <small>Buscando...</small>}
                                                {cityResults.length > 0 && (
                                                    <ul className="list-group" style={{ position: 'absolute', zIndex: 100, width: '95%', boxShadow: '0 4px 12px rgba(0,0,0,0.15)' }}>
                                                        {cityResults.map(city => (
                                                            <li 
                                                                key={city.id} 
                                                                className="list-group-item list-group-item-action" 
                                                                style={{ cursor: 'pointer', padding: '10px' }}
                                                                onClick={() => selectCity(city)}
                                                            >
                                                                <strong>{city.nome}</strong> - {city.microrregiao.mesorregiao.UF.sigla}
                                                            </li>
                                                        ))}
                                                    </ul>
                                                )}
                                                {!formData.cidadeIbge && citySearch.length > 2 && (
                                                    <small className="text-danger"><i className="fa fa-warning"></i> Por favor, selecione uma cidade da lista.</small>
                                                )}
                                            </div>
                                        </div>
                                        <div className="item form-group">
                                            <label className="col-form-label col-md-3 col-sm-3 label-align">Endereço <span className="required">*</span></label>
                                            <div className="col-md-4 col-sm-4 ">
                                                <input 
                                                    type="text" 
                                                    className="form-control" 
                                                    placeholder="Rua / Av" 
                                                    required 
                                                    maxLength={50}
                                                    value={formData.endereco} 
                                                    onChange={e => setFormData({...formData, endereco: e.target.value})} 
                                                />
                                            </div>
                                            <div className="col-md-2 col-sm-2 ">
                                                <input 
                                                    type="text" 
                                                    className="form-control" 
                                                    placeholder="Nº" 
                                                    required 
                                                    maxLength={10}
                                                    value={formData.numero} 
                                                    onChange={e => setFormData({...formData, numero: e.target.value})} 
                                                />
                                            </div>
                                        </div>
                                        <div className="item form-group">
                                            <label className="col-form-label col-md-3 col-sm-3 label-align">Bairro <span className="required">*</span></label>
                                            <div className="col-md-6 col-sm-6 ">
                                                <input 
                                                    type="text" 
                                                    className="form-control" 
                                                    placeholder="Bairro"
                                                    required 
                                                    maxLength={40}
                                                    value={formData.bairro} 
                                                    onChange={e => setFormData({...formData, bairro: e.target.value})} 
                                                />
                                            </div>
                                        </div>
                                        
                                        <div className="ln_solid"></div>
                                        <div className="item form-group">
                                            <label className="col-form-label col-md-3 col-sm-3 label-align">Curso / Instituição <span className="required">*</span></label>
                                            <div className="col-md-6 col-sm-6 ">
                                                <select 
                                                    className="form-control" 
                                                    required 
                                                    value={formData.curso} 
                                                    onChange={e => setFormData({...formData, curso: Number(e.target.value)})}
                                                >
                                                    <option value="">Selecione o curso...</option>
                                                    {courses.map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}
                                                </select>
                                            </div>
                                        </div>
                                        <div className="item form-group">
                                            <label className="col-form-label col-md-3 col-sm-3 label-align">Semestre <span className="required">*</span></label>
                                            <div className="col-md-2 col-sm-2 ">
                                                <input 
                                                    type="number" 
                                                    className="form-control" 
                                                    min="1" 
                                                    max="10" 
                                                    required 
                                                    value={formData.semestre} 
                                                    onChange={e => {
                                                        const val = Math.max(1, Math.min(10, Number(e.target.value)));
                                                        setFormData({...formData, semestre: val});
                                                    }} 
                                                />
                                            </div>
                                        </div>
                                        
                                        <div className="ln_solid"></div>
                                        <div className="item form-group">
                                            <label className="col-md-3 col-sm-3 label-align">
                                                Veículos <span className="required">*</span>
                                            </label>
                                            <div className="col-md-8 col-sm-8">
                                                {formData.veiculos?.map((v, index) => (
                                                    <VehicleRow 
                                                        key={index} 
                                                        v={v} 
                                                        index={index}
                                                        readonlyBike={v.tipo === 3}
                                                        onChange={(newV) => {
                                                            const newVeiculos = [...(formData.veiculos || [])];
                                                            newVeiculos[index] = newV;
                                                            setFormData({...formData, veiculos: newVeiculos});
                                                        }}
                                                        onRemove={index > 0 ? () => {
                                                            const newVeiculos = formData.veiculos?.filter((_, i) => i !== index);
                                                            setFormData({...formData, veiculos: newVeiculos});
                                                        } : undefined}
                                                    />
                                                ))}
                                                <button type="button" className="btn btn-sm btn-info" onClick={() => {
                                                    const newVeiculos = [...(formData.veiculos || []), { placa: '', tipo: 2 }];
                                                    setFormData({...formData, veiculos: newVeiculos});
                                                }}>
                                                    <i className="fa fa-plus"></i> Adicionar Veículo
                                                </button>
                                            </div>
                                        </div>
                                        <div className="item form-group">
                                            <label className="col-form-label col-md-3 col-sm-3 label-align">Data de Início <span className="required">*</span></label>
                                            <div className="col-md-6 col-sm-6 ">
                                                <input type="date" className="form-control" required value={formData.dataInicio} onChange={e => setFormData({...formData, dataInicio: e.target.value})} />
                                            </div>
                                        </div>
                                        <div className="ln_solid"></div>
                                        <div className="item form-group">
                                            <label className="col-form-label col-md-3 col-sm-3 label-align">Período <span className="required">*</span></label>
                                            <div className="col-md-6 col-sm-6 ">
                                                <select className="form-control" required value={formData.periodo} onChange={e => setFormData({...formData, periodo: Number(e.target.value)})}>
                                                    <option value={1}>Manhã</option>
                                                    <option value={2}>Tarde</option>
                                                    <option value={3}>Noite</option>
                                                </select>
                                            </div>
                                        </div>
                                        <div className="ln_solid"></div>
                                        <div className="item form-group">
                                            <label className="col-form-label col-md-3 col-sm-3 label-align">Dias Permitidos <span className="required">*</span></label>
                                            <div className="col-md-6 col-sm-6">
                                                <div className="d-flex flex-wrap gap-3 mt-2" style={{ display: 'flex', gap: '15px', flexWrap: 'wrap' }}>
                                                    {[
                                                        { id: 1, label: 'Seg' },
                                                        { id: 2, label: 'Ter' },
                                                        { id: 3, label: 'Qua' },
                                                        { id: 4, label: 'Qui' },
                                                        { id: 5, label: 'Sex' },
                                                        { id: 6, label: 'Sáb' },
                                                        { id: 0, label: 'Dom' },
                                                    ].map(day => (
                                                        <div className="form-check" key={day.id}>
                                                            <input 
                                                                className="form-check-input" 
                                                                type="checkbox" 
                                                                id={`day-${day.id}`}
                                                                checked={formData.diasPermitidos?.includes(day.id)}
                                                                onChange={e => {
                                                                    const currentDays = formData.diasPermitidos || [];
                                                                    if (e.target.checked) {
                                                                        setFormData({...formData, diasPermitidos: [...currentDays, day.id]});
                                                                    } else {
                                                                        setFormData({...formData, diasPermitidos: currentDays.filter(d => d !== day.id)});
                                                                    }
                                                                }}
                                                            />
                                                            <label className="form-check-label" htmlFor={`day-${day.id}`} style={{ cursor: 'pointer' }}>
                                                                {day.label}
                                                            </label>
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>
                                        </div>
                                        <div className="ln_solid"></div>
                                        <div className="item form-group">
                                            <div className="col-md-6 col-sm-6 offset-md-3">
                                                <button className="btn btn-primary" type="button" onClick={() => navigate(-1)}>Cancelar</button>
                                                <button type="submit" className="btn btn-success" disabled={loading}>
                                                    {loading ? 'Salvando...' : 'Salvar Registro'}
                                                </button>
                                            </div>
                                        </div>
                                    </form>
                                </div>
                            </>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};

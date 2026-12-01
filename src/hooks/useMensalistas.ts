import { useState, useEffect, useMemo } from 'react';
import { collection, query, orderBy, onSnapshot } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useCollections } from './useCollections';
import { useConfigs } from './useConfigs';
import { useAuth } from './useAuth';
import { calculateStatus } from '../lib/dateUtils';
import type { Mensalista } from '../types';

export const useMensalistas = () => {
    const { getCollection } = useCollections();
    const { getPrice } = useConfigs();
    const { user } = useAuth();
    const [rawMensalistas, setRawMensalistas] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);

    // Global cache for city names to avoid redundant IBGE calls
    const [cityCache, setCityCache] = useState<Record<number, string>>({});

    useEffect(() => {
        if (!user) {
            setLoading(false);
            return;
        }

        const collName = getCollection('mensalistas');
        const q = query(collection(db, collName), orderBy('nome', 'asc'));
        
        const unsubscribe = onSnapshot(q, (snapshot) => {
            const docs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
            setRawMensalistas(docs);
            setLoading(false);
        }, (err) => {
            console.error("Mensalistas Hook Error:", err);
            setLoading(false);
        });

        return unsubscribe;
    }, [getCollection, user]);

    const mensalistas = useMemo(() => {
        const courses = {
            1: "ADS",
            2: "Gestão Empresarial",
            3: "Jogos Digitais",
            4: "Logística",
            5: "Produção Têxtil",
            6: "Segurança da Informação",
            7: "Têxtil e Moda",
            8: "Outros"
        };

        const periods = {
            1: "Manhã",
            2: "Tarde",
            3: "Noite"
        };

        return rawMensalistas.map(d => {
            const ibgeId = Number(d.cidade || d.cidadeIbge || d.cidade_ibge || d.id_cidade || 0);

            // Map Course ID to Name
            let cursoNome = 'N/A';
            if (typeof d.curso === 'number') {
                cursoNome = (courses as any)[d.curso] || 'N/A';
            } else if (typeof d.curso === 'string') {
                cursoNome = d.curso; // Legacy
            } else if (d.cursoNome) {
                cursoNome = d.cursoNome;
            }

            // Map Period ID to Label
            let periodoLabel = 'N/A';
            if (typeof d.periodo === 'number') {
                periodoLabel = (periods as any)[d.periodo] || 'N/A';
            } else if (typeof d.periodo === 'string') {
                periodoLabel = d.periodo; // Legacy
            } else if (d.periodo === 3) {
                periodoLabel = 'Noite';
            }

            // Calculate valorMensal locally based on primary vehicle
            const veiculos = d.veiculos || [];
            const primaryVehicle = veiculos[0] || { tipo: 2, placa: '' };
            let valorMensal = getPrice(primaryVehicle.tipo, d.periodo || 3) || 0;

            // DYNAMIC STATUS CALCULATION
            // Standard: 0=Em Dia, 1=Atrasado/Vencendo Hoje, 2=Não Pago
            const statusPagamento = calculateStatus(d.proximoVencimento, d.ultimaDataPagamento || '');


            // Handle "Isento" (Exempt)
            if (d.status === 'isento') {
                valorMensal = 0;
            }

            // Derive UI Status Label
            const uiStatus = d.status === 'removido' ? 'removido' :
                           d.status === 'isento' ? 'isento' : 
                           d.status === 'inativo' ? 'inativo' :
                          (statusPagamento === 0 ? 'ativo' : 
                          (statusPagamento === 1 ? 'atrasado' : 'não pago'));

            return {
                ...d,
                nome: d.nome || 'Sem Nome',
                telefone: d.celular || d.telefone || '',
                placa: primaryVehicle.placa || (d.placa || ''),
                periodoLabel,
                cursoNome,
                semestre: d.semestre || 0,
                valorMensal,
                cidadeIbge: ibgeId,
                cidadeNome: d.cidadeNome || d.cidade_nome || d.nm_cidade || d.cidade || cityCache[ibgeId] || (ibgeId ? `Cid: ${ibgeId}` : ''),
                status: uiStatus,
                statusPagamento
            } as Mensalista;
        });
    }, [rawMensalistas, cityCache, getPrice]);

    useEffect(() => {
        const idsToFetch = mensalistas
            .filter(m => !m.cidadeNome || m.cidadeNome.startsWith('Cid:'))
            .map(m => m.cidadeIbge)
            .filter((id): id is number => typeof id === 'number' && id > 0 && !cityCache[id]);
            
        if (idsToFetch.length > 0) {
            const uniqueIds = Array.from(new Set(idsToFetch));
            
            const fetchNames = async () => {
                const newMappings: Record<number, string> = { ...cityCache };
                let changed = false;
                for (const id of uniqueIds) {
                    try {
                        const resp = await fetch(`https://servicodados.ibge.gov.br/api/v1/localidades/municipios/${id}`);
                        if (resp.ok) {
                            const city = await resp.json();
                            if (id) {
                                newMappings[id] = city.nome;
                                changed = true;
                            }
                        }
                    } catch (e) {
                        console.error("IBGE Fetch error:", e);
                    }
                }
                if (changed) setCityCache(newMappings);
            };
            fetchNames();
        }
    }, [mensalistas, cityCache]);

    return { mensalistas, loading };
};

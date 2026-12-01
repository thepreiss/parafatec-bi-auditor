import { GoogleGenerativeAI } from '@google/generative-ai';

const GEMINI_API_KEY = import.meta.env.VITE_GEMINI_API_KEY || '';

export interface FinancialSnapshot {
    // Period
    period: string; // e.g. "últimos 3 meses (Jan-Mar/2026)"
    // Mensalistas
    totalMensalistasAtivos: number;
    mensalistasPorTurno: { manha: number; tarde: number; noite: number };
    mensalistasPorTipo: { carro: number; moto: number; bicicleta: number };
    receitaMensalistasPorMes: number[]; // últimos 3 meses
    
    // Frequência Semanal Média (Dias/Semana) por Turno
    frequenciaSemanalPorTurno: { manha: number; tarde: number; noite: number };

    // Capacidade Física (Vagas Totais)
    capacidade: {
        carroDiurno: number;
        carroNoturno: number;
        motoDiurno: number;
        motoNoturno: number;
        bicicletaDiurno: number;
        bicicletaNoturno: number;
    };
    
    // Detalhamento de Saúde Financeira (Padrão 2026)
    // Atrasado: < 60 dias (Cenário A - Recuperável)
    // Inadimplente: > 60 dias (Cenário B - Vaga Disponível)
    saudeMensalistas: {
        emDia: number;
        atrasados: number;
        inadimplentes: number;
    };

    // Diaristas
    receitaDiaristasPorMes: number[]; // últimos 3 meses
    qtdDiariasPorMes: number[];
    ticketMedioDiarista: number;
    diariasPorTurno: { manha: number; tarde: number; noite: number }; // % distribuição
    // Despesas
    despesasFixasMensais: number;
    despesasOcasionaisMedia: number;
    // Preços atuais
    mensalidadeCarroDiurno: number;
    mensalidadeCarroNoturno: number;
    mensalidadeMotoDiurno: number;
    mensalidadeMotoNoturno: number;
    mensalidadeBicicletaDiurno: number;
    mensalidadeBicicletaNoturno: number;
    diariaCarro: number;
    diariaMoto: number;
    diariaBicicleta: number;
    // Métricas calculadas
    receitaTotalMedia: number;
    lucroMedioMensal: number;
    margemMedia: number; // %
    crescimentoMensalistas: number; // % últimos 3 meses
    pontoEquilibrio: number; // qtd mensalistas
    // Market & Inflation (Real metrics)
    inflacaoIPCA: number; // % accumulated 12 months (e.g. 4.6)
}

export interface GeminiInsight {
    tipo: 'destaque' | 'atencao' | 'sugestao' | 'oportunidade' | 'risco';
    titulo: string;
    descricao: string;
}

export interface SecurityAlertIA {
    alerta: boolean;
    nivel: 'baixo' | 'medio' | 'alto';
    titulo: string;
    descricao: string;
    recomendacao: string;
}

export interface PerformanceReportIA {
    resumo: string;
    pontosChave: string[];
    proximosPassos: string;
}

export interface GeminiPricingStrategy {
    insights: GeminiInsight[];
    sugestaoSimulacao: {
        precos: {
            mensalidadeCarroDiurno: number;
            mensalidadeCarroNoturno: number;
            mensalidadeMotoDiurno: number;
            mensalidadeMotoNoturno: number;
            mensalidadeBicicletaDiurno: number;
            mensalidadeBicicletaNoturno: number;
            carroDiurno: number;
            motoDiurno: number;
            bicicletaDiurno: number;
            bicicletaNoturno: number;
        };
        quantidades: {
            manhaCarro: number;
            manhaMoto: number;
            tardeCarro: number;
            tardeMoto: number;
            noiteCarro: number;
            noiteMoto: number;
            manhaBicicleta: number;
            tardeBicicleta: number;
            noiteBicicleta: number;
        };
        diaristas: {
            volumeMensal: number;
            precoCarroSugerido: number;
            precoMotoSugerido: number;
            precoBicicletaSugerido: number;
        };
        analiseElasticidade: {
            ganhoEstimadoClientes: number;
            riscoPerdaClientes: number;
            justificativaValor: string;
        };
        performanceReal: {
            lucroAjustadoIPCA: number;
            poderCompraVencido: boolean;
        };
    };
}

export async function gerarInsightsComIA(snapshot: FinancialSnapshot): Promise<GeminiInsight[]> {
    if (!GEMINI_API_KEY) {
        throw new Error('VITE_GEMINI_API_KEY não configurada no .env');
    }

    const genAI = new GoogleGenerativeAI(GEMINI_API_KEY);
    const model = genAI.getGenerativeModel({ model: 'gemini-2.5-flash' });

    const prompt = `
Você é um consultor financeiro especializado em pequenos negócios de estacionamento no Brasil.
Analise os dados abaixo (dados AGREGADOS e ANONIMIZADOS de um estacionamento) e gere exatamente 5 insights práticos e objetivos.

DADOS DO ESTACIONAMENTO:
Período analisado: ${snapshot.period}

MENSALISTAS:
- Total ativo: ${snapshot.totalMensalistasAtivos} mensalistas
- Por turno: Manhã ${snapshot.mensalistasPorTurno.manha}, Tarde ${snapshot.mensalistasPorTurno.tarde}, Noite ${snapshot.mensalistasPorTurno.noite}
- Por tipo: Carro ${snapshot.mensalistasPorTipo.carro}, Moto ${snapshot.mensalistasPorTipo.moto}, Bicicleta ${snapshot.mensalistasPorTipo.bicicleta}
- Receita mensal (últimos 3 meses): R$ ${snapshot.receitaMensalistasPorMes.map(v => v.toFixed(2)).join(', R$ ')}
- Crescimento de mensalistas: ${snapshot.crescimentoMensalistas.toFixed(1)}%

DIARISTAS (AVULSOS):
- Receita mensal (últimos 3 meses): R$ ${snapshot.receitaDiaristasPorMes.map(v => v.toFixed(2)).join(', R$ ')}
- Quantidade de diárias por mês: ${snapshot.qtdDiariasPorMes.join(', ')}
- Ticket médio por diária: R$ ${snapshot.ticketMedioDiarista.toFixed(2)}
- Distribuição por turno: Manhã ${(snapshot.diariasPorTurno.manha * 100).toFixed(0)}%, Tarde ${(snapshot.diariasPorTurno.tarde * 100).toFixed(0)}%, Noite ${(snapshot.diariasPorTurno.noite * 100).toFixed(0)}%

DESPESAS:
- Fixas/Recorrentes mensais: R$ ${snapshot.despesasFixasMensais.toFixed(2)}
- Ocasionais (média): R$ ${snapshot.despesasOcasionaisMedia.toFixed(2)}

TABELA DE PREÇOS ATUAL:
- Mensalidade Carro Diurno: R$ ${snapshot.mensalidadeCarroDiurno.toFixed(2)}
- Mensalidade Carro Noturno: R$ ${snapshot.mensalidadeCarroNoturno.toFixed(2)}
- Mensalidade Moto Diurno: R$ ${snapshot.mensalidadeMotoDiurno.toFixed(2)}
- Mensalidade Moto Noturno: R$ ${snapshot.mensalidadeMotoNoturno.toFixed(2)}
- Mensalidade Bicicleta Diurno: R$ ${snapshot.mensalidadeBicicletaDiurno.toFixed(2)}
- Mensalidade Bicicleta Noturno: R$ ${snapshot.mensalidadeBicicletaNoturno.toFixed(2)}
- Diária Carro: R$ ${snapshot.diariaCarro.toFixed(2)}
- Diária Moto: R$ ${snapshot.diariaMoto.toFixed(2)}
- Diária Bicicleta: R$ ${snapshot.diariaBicicleta.toFixed(2)}

MÉTRICAS CALCULADAS:
- Receita total média/mês: R$ ${snapshot.receitaTotalMedia.toFixed(2)}
- Lucro médio/mês: R$ ${snapshot.lucroMedioMensal.toFixed(2)}
- Margem de lucro média: ${snapshot.margemMedia.toFixed(1)}%
- Ponto de equilíbrio: ${snapshot.pontoEquilibrio} mensalistas
- Inflação (IPCA 12m): ${snapshot.inflacaoIPCA.toFixed(2)}%

CONTEXTO COMPETITIVO:
- Existem vagas de rua gratuitas e concorrente agressivo em preço ao lado.
- Nossos diferenciais: Tecnologia ParaFatec (gestão profissional), Segurança (Câmeras), Maior Espaço e Infraestrutura superior.

INSTRUÇÕES:
Gere exatamente 5 insights no seguinte formato JSON (sem markdown, apenas o JSON):
{
  "insights": [
    {
      "tipo": "destaque|atencao|sugestao|oportunidade|risco",
      "titulo": "Título curto e impactante (máx 8 palavras)",
      "descricao": "Análise clara e objetiva com números específicos. Considere se o lucro está acompanhando a inflação do IPCA. Sugira ações que usem o diferencial de segurança para combater o preço do vizinho."
    }
  ]
}

Distribua os tipos de forma equilibrada. Seja específico com números.
`;

    const result = await model.generateContent(prompt);
    const text = result.response.text();

    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (!jsonMatch) throw new Error('Resposta inválida do Gemini');

    const parsed = JSON.parse(jsonMatch[0]);
    return parsed.insights as GeminiInsight[];
}

export async function analisarSegurancaComIA(logs: any[]): Promise<SecurityAlertIA> {
    if (!GEMINI_API_KEY) throw new Error('API Key não configurada');

    const genAI = new GoogleGenerativeAI(GEMINI_API_KEY);
    const model = genAI.getGenerativeModel({ model: 'gemini-2.5-flash' });

    const prompt = `
Analise os seguintes logs de auditoria de um sistema de estacionamento e identifique anomalias ou riscos de segurança/fraude.
Considere: exclusões em horários atípicos, logins falhos repetidos, alterações de preços ou cancelamentos suspeitos.

LOGS (Últimos 100):
${JSON.stringify(logs.map(l => ({ ts: new Date(l.timestamp).toLocaleString(), user: l.usuarioEmail, action: l.acao, entity: l.entidade, desc: l.resumo })))}

Retorne APENAS um JSON:
{
  "alerta": boolean, // true se encontrar algo realmente suspeito
  "nivel": "baixo|medio|alto",
  "titulo": "Título curto",
  "descricao": "O que foi detectado de forma direta",
  "recomendacao": "Ação recomendada"
}
`;

    const result = await model.generateContent(prompt);
    const text = result.response.text();
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (!jsonMatch) return { alerta: false, nivel: 'baixo', titulo: '', descricao: '', recomendacao: '' };
    
    return JSON.parse(jsonMatch[0]) as SecurityAlertIA;
}

export async function gerarRelatorioPerformanceIA(snapshot: FinancialSnapshot): Promise<PerformanceReportIA> {
    if (!GEMINI_API_KEY) throw new Error('API Key não configurada');

    const genAI = new GoogleGenerativeAI(GEMINI_API_KEY);
    const model = genAI.getGenerativeModel({ model: 'gemini-2.5-flash' });

    const prompt = `
Gere um relatório de performance operacional DIRETO e OBJETIVO para o dono do estacionamento.
Não use juridiquês ou formalismos excessivos. Seja o braço direito dele nos números.

DADOS:
- Receita Média: R$ ${snapshot.receitaTotalMedia.toFixed(2)}
- Lucro Médio: R$ ${snapshot.lucroMedioMensal.toFixed(2)}
- Margem: ${snapshot.margemMedia.toFixed(1)}%
- Mensalistas: ${snapshot.totalMensalistasAtivos} (Carro: ${snapshot.mensalistasPorTipo.carro}, Moto: ${snapshot.mensalistasPorTipo.moto}, Bicicleta: ${snapshot.mensalistasPorTipo.bicicleta})
- Diárias: Ticket médio R$ ${snapshot.ticketMedioDiarista.toFixed(2)}

Retorne APENAS um JSON:
{
  "resumo": "Texto curto (2 frases) sobre o estado geral do negócio",
  "pontosChave": ["Ponto 1 sobre receita/custo", "Ponto 2 sobre mensalistas vs diárias", "Ponto 3 sobre turnos"],
  "proximosPassos": "Ação operacional imediata sugerida"
}
`;

    const result = await model.generateContent(prompt);
    const text = result.response.text();
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (!jsonMatch) throw new Error('Erro ao gerar relatório');
    
    return JSON.parse(jsonMatch[0]) as PerformanceReportIA;
}

export async function gerarEstrategiaPrecosIA(snapshot: FinancialSnapshot): Promise<GeminiPricingStrategy> {
    if (!GEMINI_API_KEY) throw new Error('API Key não configurada');

    const genAI = new GoogleGenerativeAI(GEMINI_API_KEY);
    const model = genAI.getGenerativeModel({ model: 'gemini-2.5-flash' });

    const prompt = `
Analise a ocupação e sugira uma estratégia de PRECIFICAÇÃO DINÂMICA e ELASTICIDADE para este estacionamento.

DADOS ATUAIS:
- Ocupação Mensalistas: M: ${snapshot.mensalistasPorTurno.manha}, T: ${snapshot.mensalistasPorTurno.tarde}, N: ${snapshot.mensalistasPorTurno.noite}
- Capacidade Máxima: Carros (D: ${snapshot.capacidade.carroDiurno}, N: ${snapshot.capacidade.carroNoturno}), Motos (D: ${snapshot.capacidade.motoDiurno}, N: ${snapshot.capacidade.motoNoturno}), Bicicletas (D: ${snapshot.capacidade.bicicletaDiurno}, N: ${snapshot.capacidade.bicicletaNoturno})
- Frequência Semanal: M: ${snapshot.frequenciaSemanalPorTurno.manha} dias/sem, T: ${snapshot.frequenciaSemanalPorTurno.tarde} dias/sem, N: ${snapshot.frequenciaSemanalPorTurno.noite} dias/sem.
- Saúde Financeira: ${snapshot.saudeMensalistas.emDia} em dia, ${snapshot.saudeMensalistas.atrasados} atrasados (<60d), ${snapshot.saudeMensalistas.inadimplentes} inadimplentes (>60d).
- Distribuição Diaristas: M: ${snapshot.diariasPorTurno.manha*100}%, T: ${snapshot.diariasPorTurno.tarde*100}%, N: ${snapshot.diariasPorTurno.noite*100}%
- Preço Atual Carro: R$ ${snapshot.mensalidadeCarroDiurno} (D) / R$ ${snapshot.mensalidadeCarroNoturno} (N)
- Inflação IPCA (12 meses): ${snapshot.inflacaoIPCA}%

CONTEXTO DE MERCADO REALISTA:
- CONCORRÊNCIA: Há muitas vagas nas ruas próximas (sem custo) e um concorrente vizinho agressivo no preço.
- DIFERENCIAIS: Nosso pátio possui Sistema ParaFatec (gestão e confiança), Câmeras (Segurança), maior espaço físico e melhorias contínuas.

REGRAS DE NEGÓCIO E ELASTICIDADE:
1. ELASTICIDADE DE PREÇO: Dado que há ruas grátis e vizinho barato, qualquer aumento deve ser justificado pela SEGURANÇA e TECNOLOGIA. Se o preço subir muito (> IPCA), a IA deve prever um Churn (perda). Se o preço baixar, deve prever atração de clientes da rua.
2. LUCRO REAL: Calcule o lucro simulado descontando a inflação IPCA. Lucro nominal não é ganho real.
3. FOCO EM MENSALISTAS: Lote os turnos ociosos priorizando receita recorrente.
4. RETENÇÃO: Use a tech ParaFatec como barreira de saída.

Gere um JSON com exatamente 3 insights e uma sugestão técnica:
{
  "insights": [
    { "tipo": "oportunidade|risco|sugestao", "titulo": "...", "descricao": "..." }
  ],
    "sugestaoSimulacao": {
      "precos": { ... },
      "quantidades": { ... },
      "diaristas": { ... },
      "analiseElasticidade": {
        "ganhoEstimadoClientes": number, // quantos novos mensalistas a mudança atrai
        "riscoPerdaClientes": number, // quantos mensalistas podemos perder para o vizinho/rua
        "justificativaValor": "Como usar a segurança/tech para justificar o preço sugerido"
      },
      "performanceReal": {
        "lucroAjustadoIPCA": number, // lucro simulado - impacto inflacionário
        "poderCompraVencido": boolean // true se o novo lucro supera a inflação
      }
    }
}
`;

    const result = await model.generateContent(prompt);
    const text = result.response.text();
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (!jsonMatch) throw new Error('Erro ao gerar estratégia');
    
    const parsed = JSON.parse(jsonMatch[0]);
    return parsed as GeminiPricingStrategy;
}

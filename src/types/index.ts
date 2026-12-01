export interface Mensalista {
    id: string;
    nome: string;
    telefone?: string;
    celular: string;
    endereco: string;
    numero: string;
    bairro: string;
    cidadeIbge: number;
    cpf?: string;
    dataNascimento?: string;
    email?: string;
    
    
    // UI/Derived fields (Strict Mobile Alignment)
    cidadeNome?: string;
    placa?: string; // Derived from veiculos[0]

    dataInicio: string; // ISO YYYY-MM-DD
    statusPagamento: number; // 0=Em dia, 1=Em atraso, 2=Não pago
    ultimaDataPagamento: string; // "dd/MM/yyyy"
    ultimoValorPago?: number;
    ultimaValorPago?: number; // Legacy support
    proximoVencimento?: string; // "dd/MM/yyyy"
    qrToken: string;
    periodo: number; // 1=Manhã, 2=Tarde, 3=Noite
    periodoLabel?: string; // Derived: "Manhã", "Tarde", "Noite"
    curso: number; // 1-8
    semestre: number;
    veiculos: Array<{
        placa: string;
        tipo: number; // 1=Moto, 2=Carro, 3=Bicicleta
        marca?: string;
        modelo?: string;
        cor?: string;
    }>;
    
    // Auto-registration status
    autoCadastro?: boolean;
    cursoNome?: string;
    valorMensal?: number;
    
    
    // Internal usage for legacy data conversion if needed but not for new entries
    dataCadastro?: any;
    status?: string; // Derived: 'ativo', 'atrasado', 'inativo', 'isento'
    updatedAt?: any;
    
    // Weekend billing features
    diasPermitidos?: number[]; // [0,1,2,3,4,5,6] (0=Domingo, 6=Sábado)
}

export interface PrecoConfig {
    id: string;
    carroDiurno: number;
    carroNoturno: number;
    carroAdicional: number;
    motoDiurno: number;
    motoNoturno: number;
    motoAdicional: number;
    bicicletaDiurno: number;
    bicicletaNoturno: number;
    bicicletaAdicional: number;
    mensalidadeCarroDiurno: number;
    mensalidadeCarroNoturno: number;
    mensalidadeMotoDiurno: number;
    mensalidadeMotoNoturno: number;
    mensalidadeBicicletaDiurno: number;
    mensalidadeBicicletaNoturno: number;
    inicioNoturnoIsoFormat: string;
    vagasCapacete: number;
    vagasCarroDiurno?: number;
    vagasCarroNoturno?: number;
    vagasMotoDiurno?: number;
    vagasMotoNoturno?: number;
    vagasBicicletaDiurno?: number;
    vagasBicicletaNoturno?: number;

    // Weekend billing features
    cobrarMensalistaForaDoDia?: boolean;
    adicionalFimDeSemanaCarro?: number;
    diariaExtraMensalistaCarro?: number;
    adicionalFimDeSemanaMoto?: number;
    diariaExtraMensalistaMoto?: number;
    adicionalFimDeSemanaBicicleta?: number;
    diariaExtraMensalistaBicicleta?: number;
}

export interface Payment {
    id: string;
    mensalistaId: string;
    mensalistaNome?: string; // UI Only
    valorPago: number;
    dataPagamento: string; // dd/MM/yyyy
    dataVencimento: string; // dd/MM/yyyy
    mesReferencia: number;
    anoReferencia: number;
    formaPagamento: number; // 1=Dinheiro, 2=Pix, 3=CC, 4=CD, 5=Isento
    observacoes?: string;
    registradoPor?: string;
    timestamp?: number;
}

export interface Expense {
    id: string;
    description: string;
    value: number;
    type: 1 | 2; // 1: Fixa, 2: Ocasional
    category: string;
    referenceMonth: number;
    referenceYear: number;
    dueDate: string; // ISO YYYY-MM-DD
    status: 0 | 1; // 0: Pendente, 1: Pago
    paymentDate?: string; // ISO YYYY-MM-DD
    createdAt: string;
}

export interface DailyUsage {
    id: string;
    placa: string;
    veiculoTipo: number;
    entradaTimestamp: number;
    saidaTimestamp?: number;
    valorCobrado: number;
    isPago: boolean;
    formaPagamento: number;
    status: number; // 0: Aberto, 1: Concluído
    mensalIstaIdRef?: string;
    capacete?: number;
    capacetes?: number[];
    isUsoExtraMensalista?: boolean; // Flag to identify weekend extra usage for reports
}

export interface Recurrence {
    id: string;
    description: string;
    value: number;
    category: string;
    frequency: 1 | 2 | 3 | 4; // 1:Diário, 2:Semanal, 3:Mensal, 4:Anual
    targetDay?: number; // 0-6 (Semanal) ou 1-31 (Mensal/Anual)
    targetMonth?: number; // 1-12 (Anual)
    startDate: string; // ISO YYYY-MM-DD
    endDate: string | null; // ISO YYYY-MM-DD or null
    type: 1 | 2; // 1:Fixa, 2:Ocasional (Geralmente 1 para recorrência)
    createdAt: string;
}

export interface HorarioConfig {
    diaSemana: string;
    abertura: string;
    fechamento: string;
    fechado: boolean;
}

export interface GlobalConfig {
    id: string;
    nome: string;
    cnpj?: string;
    endereco: string;
    telefone: string;
    horario: string; // Legacy string
    horariosEstruturados?: HorarioConfig[]; // New structured array
    formasPagamento: string[];
    tabelaPrecos: Array<{ label: string; valor: number }>;
    assinaturaUrl?: string; // Base64 signature image
    chavePix?: string;
    tipoChavePix?: 'cpf_cnpj' | 'email' | 'telefone' | 'aleatoria';
    nomeRecebedorPix?: string;
}

export interface Notice {
    id: string;
    titulo: string;
    mensagem: string;
    data: string; // dd/MM
    ativo: boolean;
    timestamp: number;
}

export interface PendingRegistration {
    id: string;
    placa: string;
    veiculoTipo: number;
    concluido: boolean;
    criadoEm: any;
    concluidoEm?: any;
    mensalistaId?: string;
}

export interface Recibo {
    id: string;
    numero: string;
    pagadorNome: string;
    pagadorCpfCnpj?: string;
    valor: number;
    valorExtenso: string;
    referente: string;
    formaPagamento: number; // 1:Dinheiro, 2:PIX, 3:Débito, 4:Crédito, 5:Outro
    dataEmissao: string; // dd/MM/yyyy
    cidade: string;
    emitidoEm: number;
    emitidoPor: string;
    cancelado: boolean;
}

export interface Aluguel {
    id: string;
    contratante: string;
    telefone?: string;
    espaco: string;
    vagasOcupadas: number;
    dataInicio: string; // ISO YYYY-MM-DD
    valorMensal: number;
    status: number; // 1=Ativo, 0=Inativo
    statusPagamento: number; // 0=Em dia, 1=Atrasado, 2=Não pago
    ultimaDataPagamento?: string; // "dd/MM/yyyy"
    proximoVencimento?: string; // "dd/MM/yyyy"
    createdAt?: number;
}

export interface AluguelPayment {
    id: string;
    aluguelId: string;
    aluguelContratante?: string; // UI Only
    valorPago: number;
    dataPagamento: string; // dd/MM/yyyy
    dataVencimento: string; // dd/MM/yyyy
    mesReferencia: number;
    anoReferencia: number;
    formaPagamento: number; // 1=Dinheiro, 2=Pix, 3=CC, 4=CD, 5=Isento
    observacoes?: string;
    registradoPor?: string;
    timestamp?: number;
}

export interface PendenteRenovacao {
    id: string;
    mensalistaId: string;
    mensalistaNome: string;
    mensalistaPeriodo: number; // 1=Manhã, 2=Tarde, 3=Noite
    tipoVeiculo: number; // 1=Moto, 2=Carro
    valorEsperado: number;
    status: 'pendente' | 'confirmado' | 'cancelado';
    criadoEm: number;
    dataConfirmacao?: number;
    confirmadoPor?: string;
}

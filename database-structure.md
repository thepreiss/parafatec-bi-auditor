# Estrutura do Banco de Dados (Firestore)

Documentação técnica do esquema v2.0 (Refinado).

## Coleção: `mensalistas`
Ambiente Produção: `mensalistas` | Ambiente Dev/Demo: `mensalistas_demo`

| Campo | Tipo | Descrição | Exemplo |
| :--- | :--- | :--- | :--- |
| `id` | string | ID único do documento | `AVGndlepBgJT0ZHlNq7B` |
| `nome` | string | Nome completo do cliente | "Cliente Exemplo" |
| `celular` | string | Telefone celular (Legado/Principal) | "(11) 99999-0001" |
| `telefone` | string | Telefone fixo ou alternativo | "(19) 3456-7890" |
| `endereco` | string | Rua / Avenida | "Rua das Flores" |
| `numero` | string | Número residencial | "123" |
| `cidadeIbge` | number | **Obrigatório: Código IBGE da cidade**. | 3538709 |
| `cidadeNome` | string | *Derived: Obtido via API IBGE (Não salvo no DB)* | "Piracicaba" |
| `dataInicio` | string | Data de início (ISO YYYY-MM-DD) | "2026-03-13" |
| `periodo` | number | 1: Manhã, 2: Tarde, 3: Noite | 1 |
| `curso` | number | ID do curso (1-8) | 1 |
| `valorMensal` | number | *Derived: Calculado via configuracoes (Não salvo no DB)* | 150 |
| `cursoNome` | string | *Derived: Mapeado via ID (Não salvo no DB)* | "ADS" |
| `semestre` | number | Semestre (1-10) | 5 |
| `veiculos` | array | Lista de veículos (Placa, Tipo, Marca, Modelo, Cor) | `[{ "placa": "ABC1234", "tipo": 2, "marca": "Honda", "modelo": "Civic", "cor": "Prata" }]` |
| `qrToken` | string | Token MD5/UUID para acesso offline | "A1B2C3D4E5" |
| `statusPagamento`| number | 0: Em Dia, 1: Em Atraso, 2: Não Pago | 2 |
| `ultimaDataPagamento`| string | Data do último pagamento (dd/MM/yyyy) | "13/03/2026" |
| `cpf` | string | **Opcional (AES/Base64)** - CPF do mensalista | "U2FsdGVkX1..." |
| `dataNascimento`| string | **Opcional (AES/Base64)** - Aniversário (DD/MM) | "U2FsdGVkX1..." |
| `email` | string | **Opcional** - E-mail de contato para login/recuperação | "cliente@email.com" |

> **Aviso de Segurança (AES)**: Os campos `cpf` e `dataNascimento` são armazenados de forma criptografada via AES. Os clientes que consomem esses dados (Migration, Mobile, AutoAtendimento) devem utilizar a chave `VITE_ENCRYPTION_KEY` definida no `.env` para descriptografar os dados na camada visual.

## Sub-coleção: `aceites_contrato`
Localização: `/mensalistas/{id}/aceites_contrato/{aceiteId}`

| Campo | Tipo | Descrição | Exemplo |
| :--- | :--- | :--- | :--- |
| `contratoId` | string | ID do contrato (`contratos`) assinado | `DOC12345` |
| `versaoContrato` | number | Versão exata que foi assinada | 1 |
| `aceitoEm` | string | Data e Hora do aceite (ISO YYYY-MM-DDTHH:mm:ssZ) | "2026-06-12T14:00:00Z" |
| `assinaturaBase64` | string | **Obrigatório (AES/Base64)** - Imagem da assinatura | "U2FsdGVkX1..." |
| `ipAddress` | string | (Opcional) IP do usuário | "YOUR_API_KEY" |
| `userAgent` | string | (Opcional) Navegador/Aparelho do usuário | "Mozilla/5.0..." |

> **Aviso LGPD / Assinaturas**: O campo `assinaturaBase64` deve ser criptografado via AES no frontend antes de ser salvo no banco, garantindo o sigilo de dados biométricos/pessoais.

## Sub-coleção: `pagamentos`
Localização: `/mensalistas/{id}/pagamentos/{pagamentoId}`

| Campo | Tipo | Descrição | Exemplo |
| :--- | :--- | :--- | :--- |
| `mensalistaId` | string | ID do mensalista (Consistência) | `AVGndlep...` |
| `mesReferencia` | number | Mês (1-12) | 3 |
| `anoReferencia` | number | Ano | 2026 |
| `valorPago` | number | Valor realmente pago | 150 |
| `dataPagamento` | string | Data do pagamento (dd/MM/yyyy) | "13/03/2026" |
| `dataVencimento` | string | Próximo vencimento sugerido (dd/MM/yyyy) | "13/04/2026" |
| `formaPagamento` | number | 1:Dinheiro, 2:Pix, 3:CC, 4:CD, 5:Isento | 2 |
| `observacoes` | string | Notas adicionais | "Pago via app" |
| `registradoPor` | string | Operador do sistema | "Sistema Migration" |
| `timestamp` | number | Timestamp Unix para ordenação | 1773423013774 |

## Coleção: `patio_diarias`
Ambiente Produção: `patio_diarias` | Ambiente Dev/Demo: `patio_diarias_demo`
Armazena registros de estadia rotativa e vinculada.

| Campo | Tipo | Descrição | Exemplo |
| :--- | :--- | :--- | :--- |
| `placa` | string | Placa do veículo | "MOT0001" |
| `veiculoTipo` | number | 1: Moto, 2: Carro, 3: Bicicleta | 2 |
| `entradaTimestamp` | number | Timestamp de entrada | 1773077417449 |
| `saidaTimestamp` | number | Timestamp de saída | 1773205768110 |
| `entryPeriod` | number | Período (1: Manhã, 2: Tarde, 3: Noite) | 1 |
| `valorCobrado` | number | Valor final da estadia | 10 |
| `metodoPagamento` | string | Descrição do método | "PIX" |
| `isPago` | boolean | Status do pagamento | true |
| `mensalIstaIdRef` | string | ID do mensalista se houver vínculo | "AVGndlep..." |
| `capacete` | number | Gancho primário ocupado (Legado/Primeiro do array) | 5 |
| `capacetes` | array | Lista de todos os ganchos ocupados (ex: [5, 6]) | `[5, 6]` |
| `status` | number | 0: Aberto, 1: Concluído | 1 |
| `formaPagamento` | number | 1:Dinheiro, 2:Pix, 3:CC, 4:CD (Padrão Global) | 2 |

## Coleção: `configuracoes` (Documento: `tabela_atual`)
Responsável pelos valores base do sistema e limites físicos do pátio.

- `mensalidadeCarroDiurno`: valor da mensalidade diurna para carros.
- `mensalidadeCarroNoturno`: valor da mensalidade noturna para carros.
- `mensalidadeMotoDiurno`: valor da mensalidade diurna para motos.
- `mensalidadeMotoNoturno`: valor da mensalidade noturna para motos.
- `mensalidadeBicicletaDiurno`: valor da mensalidade diurna para bicicletas.
- `mensalidadeBicicletaNoturno`: valor da mensalidade noturna para bicicletas.
- `carroDiurno`: valor da diária de carro.
- `motoDiurno`: valor da diária de moto.
- `bicicletaDiurno`: valor da diária de bicicleta.
- `bicicletaNoturno`: valor da diária de bicicleta noturna.
- `vagasCarroDiurno`: capacidade máxima física de carros no período diurno.
- `vagasCarroNoturno`: capacidade máxima física de carros no período noturno.
- `vagasMotoDiurno`: capacidade máxima física de motos no período diurno.
- `vagasMotoNoturno`: capacidade máxima física de motos no período noturno.
- `vagasBicicletaDiurno`: capacidade máxima física de bicicletas no período diurno.
- `vagasBicicletaNoturno`: capacidade máxima física de bicicletas no período noturno.

| Campo | Tipo | Descrição | Exemplo |
| :--- | :--- | :--- | :--- |
| `mensalidadeCarro` | number | Valor base mensalista carro | 120 |
| `mensalidadeMoto` | number | Valor base mensalista moto | 60 |
| `carroDiurno` | number | Valor diária carro | 10 |
| `carroNoturno` | number | Valor noturna carro | 12 |
| `carroAdicional` | number | Valor hora adicional carro | 3 |
| `motoDiurno` | number | Valor diária moto | 5 |
| `motoNoturno` | number | Valor noturna moto | 6 |
| `motoAdicional` | number | Valor hora adicional moto | 2 |
| `mensalidadeBicicletaDiurno`| number | Valor mensalidade bike dia | 50 |
| `mensalidadeBicicletaNoturno`| number | Valor mensalidade bike noite | 40 |
| `bicicletaDiurno` | number | Valor diária bike dia | 3 |
| `bicicletaNoturno` | number | Valor diária bike noite | 4 |
| `inicioNoturnoIsoFormat`| string | Início da tarifa noturna | "18:00:00" |
| `descontoAntecipado` | number | Valor opcional de desconto | 5 |
| `vagasCapacete` | number | Capacidade de espaços p/ capacetes | 10 |

### Documento: `global`
Contém informações públicas do estacionamento para o ParaFatec Client.

| Campo | Tipo | Descrição | Exemplo |
| :--- | :--- | :--- | :--- |
| `nome` | string | Nome do estacionamento | "ParaFatec Parking" |
| `cnpj` | string | CNPJ da empresa | "12.345.678/0001-90" |
| `endereco` | string | Endereço completo | "Rua das Flores, 123" |
| `telefone` | string | Telefone de contato | "+55 47 99442-332" |
| `horario` | string | Horário de funcionamento | "Seg-Sex: 07:30 - 22:30" |
| `formasPagamento` | array | Métodos aceitos | `["Pix", "Cartão", "Dinheiro"]` |
| `tabelaPrecos` | array | Tabela visível ao cliente | `[{ "label": "Hora", "valor": 10 }]` |

## Coleção: `pato_avisos`
Ambiente Produção: `pato_avisos` | Ambiente Dev/Demo: `pato_avisos_demo`
Mensagens do "Notice Feed" para o ParaFatec Client.

| Campo | Tipo | Descrição | Exemplo |
| :--- | :--- | :--- | :--- |
| `id` | string | ID único do aviso | `NOTICE123` |
| `titulo` | string | Título curto do aviso | "Feriado de Páscoa" |
| `mensagem` | string | Conteúdo da mensagem | "Estaremos fechados..." |
| `data` | string | Data de exibição (dd/MM) | "24/03" |
| `ativo` | boolean | Se o aviso deve ser exibido | true |
| `timestamp` | number | Para ordenação cronológica | 1710943200000 |

## Coleção: `despesas`
Ambiente Produção: `despesas` | Ambiente Dev/Demo: `despesas_demo`
Armazena os custos operacionais do estacionamento.

| Campo | Tipo | Descrição | Exemplo |
| :--- | :--- | :--- | :--- |
| `id` | string | ID único do documento | `EXP12345` |
| `descricao` | string | Descrição da despesa | "Aluguel Março" |
| `valor` | number |Valor da despesa | 1200.00 |
| `tipo` | number | 1: Fixa, 2: Ocasional | 1 |
| `categoria` | string | Categoria (Aluguel, Energia, etc) | "Infraestrutura" |
| `mesReferencia` | number | Mês (1-12) | 3 |
| `anoReferencia` | number | Ano | 2026 |
| `dueDate` | string | Vencimento (ISO YYYY-MM-DD) | "2026-03-10" |
| `status` | number | 0: Pendente, 1: Pago | 1 |
| `dataPagamento` | string | Data do pagamento real | "2026-03-08" |
| `createdAt` | string | Data de criação do registro | "2026-03-01T10:00:00Z" |

## Coleção: `auditoria`
Ambiente Produção: `auditoria` | Ambiente Dev/Demo: `auditoria_demo`
Trilha de auditoria centralizada para todo o ecossistema ParaFatec.

| Campo | Tipo | Descrição | Exemplo |
| :--- | :--- | :--- | :--- |
| `id` | string | ID único (usualmente gerado pelo Firestore) | `LOG98765` |
| `timestamp` | number | Timestamp Unix da ação | 1710943200000 |
| `app` | string | Origem: `admin`, `mobile` ou `pos` | "admin" |
| `usuarioEmail` | string | E-mail do operador que realizou a ação | "admin@example.com" |
| `acao` | string | `CREATE`, `UPDATE` ou `DELETE` | "DELETE" |
| `entidade` | string | `pagamento`, `mensalista` ou `despesa` | "pagamento" |
| `entidadeId` | string | ID do documento afetado | "2024_03" |
| `resumo` | string | Texto explicativo da ação | "Exclusão de pagamento Mar/2024" |
| `detalhes` | string | (Opcional) JSON com dados anteriores/novos | `{"valorAntigo": 150, "valorNovo": 0}` |

## Coleção: `pendentes_registro`
Ambiente Produção: `pendentes_registro` | Ambiente Dev/Demo: `pendentes_registro_demo`
Armazena tokens temporários para auto-atendimento de novos mensalistas.

| Campo | Tipo | Descrição | Exemplo |
| :--- | :--- | :--- | :--- |
| `id` | string | Token de acesso único (6 chars) | "K9X2P4" |
| `senha` | string | Senha temporária (4 dígitos) | "1234" |
| `criadoEm` | timestamp | Data de geração do token | `2026-03-25T...` |
| `concluido` | boolean | Status da finalização do cadastro | false |
| `concluidoEm` | timestamp | Data da finalização | null |
| `mensalistaId`| string | ID do mensalista criado após sucesso | "AVGndlep..." |

## Coleção: `recibos`
Ambiente Produção: `recibos` | Ambiente Dev/Demo: `recibos_demo`
Histórico de recibos profissionais emitidos manualmente.

| Campo | Tipo | Descrição | Exemplo |
| :--- | :--- | :--- | :--- |
| `numero` | string | Número sequencial (ano-número) | "2026-0001" |
| `pagadorNome` | string | Nome do pagador | "Gabriel Freire" |
| `pagadorCpfCnpj` | string | Doc do pagador | "123.456.789-00" |
| `valor` | number | Valor numérico | 150.00 |
| `valorExtenso` | string | Valor por extenso | "cento e cinquenta reais" |
| `referente` | string | Descrição do serviço | "Mensalidade Abril" |
| `formaPagamento` | number | 1:Dinheiro, 2:Pix, 3:Débito, 4:Crédito, 5:Outro | 2 |
| `dataEmissao` | string | Data do recibo (dd/MM/yyyy) | "07/04/2026" |
| `cidade` | string | Cidade do estacionamento | "Piracicaba" |
| `emitidoEm` | number | Timestamp da emissão | 1712496000000 |
| `emitidoPor` | string | Email do operador | "admin@example.com" |
| `cancelado` | boolean | Status do recibo | false |

## Coleção: `feedbacks`
Ambiente Produção: `feedbacks` | Ambiente Dev/Demo: `feedbacks_demo`
Armazena reportes de problemas, sugestões de melhorias e novos recursos.

| Campo | Tipo | Descrição | Exemplo |
| :--- | :--- | :--- | :--- |
| `id` | string | ID único do feedback | "FB12345" |
| `app` | string | Origem: `migration` ou `client` | "migration" |
| `userId` | string | Email (Migration) ou uid/token (Client) | "user@email.com" |
| `userName` | string | Nome do usuário | "Operador Exemplo" |
| `tipo` | string | `problema`, `melhoria` ou `novo_recurso` | "melhoria" |
| `titulo` | string | Resumo do feedback | "Filtro por placa" |
| `descricao` | string | Detalhamento completo | "Seria útil poder filtrar..." |
| `status` | number | 0:Aberto, 1:Sendo verificado, 2:Resolvido | 0 |
| `adminFeedback`| string | Resposta/Feedback do administrador | "Em desenvolvimento" |
| `timestamp` | number | Timestamp do envio | 1712496000000 |

## Coleção: `contratos`
Ambiente Produção: `contratos` | Ambiente Dev/Demo: `contratos_demo`
Armazena os termos de uso e contratos de prestação de serviço, com versionamento.

| Campo | Tipo | Descrição | Exemplo |
| :--- | :--- | :--- | :--- |
| `id` | string | ID único do contrato | `DOC12345` |
| `titulo` | string | Título do termo | "Termos de Uso e Adesão v1" |
| `conteudo` | string | Texto rico ou Markdown do contrato | "<h1>Termos</h1>..." |
| `versao` | number | Versão sequencial | 1 |
| `ativo` | boolean | true se for a versão vigente (apenas 1 deve ser true) | true |
| `createdAt` | number | Timestamp de criação | 1712496000000 |

## Coleção: `alugueis`
Ambiente Produção: `alugueis` | Ambiente Dev/Demo: `alugueis_demo`
Armazena os contratos de aluguel de espaços fixos (caminhões, condomínio).

| Campo | Tipo | Descrição | Exemplo |
| :--- | :--- | :--- | :--- |
| `id` | string | ID único do contrato | `ALG12345` |
| `contratante` | string | Nome do responsável | "João Morador" |
| `telefone` | string | Contato | "(11) 99999-9999" |
| `espaco` | string | Identificação do espaço | "Vaga Caminhão 01" |
| `vagasOcupadas` | number | Quantidade de vagas equivalentes | 2 |
| `dataInicio` | string | Data do início do contrato | "2026-06-01" |
| `valorMensal` | number | Valor mensal cobrado | 300.00 |
| `status` | number | 1: Ativo, 0: Inativo | 1 |
| `statusPagamento` | number | 0: Em dia, 1: Atrasado, 2: Não Pago | 0 |
| `ultimaDataPagamento` | string | Data do último pagamento | "01/06/2026" |
| `createdAt` | number | Timestamp de criação | 1712496000000 |

## Sub-coleção: `pagamentos` (de Alugueis)
Localização: `/alugueis/{id}/pagamentos/{pagamentoId}`

| Campo | Tipo | Descrição | Exemplo |
| :--- | :--- | :--- | :--- |
| `aluguelId` | string | ID do contrato de aluguel | `ALG12345` |
| `mesReferencia` | number | Mês (1-12) | 6 |
| `anoReferencia` | number | Ano | 2026 |
| `valorPago` | number | Valor pago | 300.00 |
| `dataPagamento` | string | Data do pagamento (dd/MM/yyyy) | "01/06/2026" |
| `formaPagamento` | number | 1:Dinheiro, 2:Pix, 3:CC, 4:CD, 5:Isento | 2 |
| `observacoes` | string | Notas adicionais | "Ref. Junho" |
| `registradoPor` | string | Operador | "Admin" |
| `timestamp` | number | Timestamp Unix | 1712496000000 |


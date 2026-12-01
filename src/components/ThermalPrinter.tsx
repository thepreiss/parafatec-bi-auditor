import React from 'react';
import { QRCodeSVG } from 'qrcode.react';

interface BasePrintProps {
    parkingInfo?: {
        nome: string;
        endereco: string;
        telefone: string;
    };
}

export interface EntryTicketProps extends BasePrintProps {
    placa: string;
    tipo: 'Carro' | 'Moto';
    dataHora: string;
    valorDiaria?: number;
    obs?: string;
}

export interface ExitTicketProps extends BasePrintProps {
    placa: string;
    tipo: 'Carro' | 'Moto';
    entrada: string;
    saida: string;
    permanencia: string;
    valorTotal: number;
    metodoPagamento: string;
}

export interface MensalistaQRProps extends BasePrintProps {
    nome: string;
    token: string;
}

const TicketWrapper: React.FC<{ children: React.ReactNode }> = ({ children }) => (
    <div className="thermal-ticket-wrapper" style={{
        width: '80mm',
        padding: '5mm',
        backgroundColor: '#fff',
        color: '#000',
        fontFamily: 'monospace',
        fontSize: '12pt',
        lineHeight: '1.2'
    }}>
        {children}
    </div>
);

const Header: React.FC<BasePrintProps> = ({ parkingInfo }) => (
    <div style={{ textAlign: 'center', marginBottom: '10px', borderBottom: '1px dashed #000', paddingBottom: '10px' }}>
        <h2 style={{ margin: '0 0 5px 0', fontSize: '16pt', fontWeight: 'bold' }}>{parkingInfo?.nome || 'ParaFatec PARKING'}</h2>
        <p style={{ margin: 0, fontSize: '10pt' }}>{parkingInfo?.endereco || 'Estacionamento Inteligente'}</p>
        <p style={{ margin: 0, fontSize: '10pt' }}>{parkingInfo?.telefone || ''}</p>
    </div>
);

const Footer: React.FC = () => (
    <div style={{ marginTop: '20px', textAlign: 'center', fontSize: '10pt', borderTop: '1px dashed #000', paddingTop: '10px' }}>
        <p style={{ margin: 0 }}>ParaFatec - Gestão Inteligente</p>
        <p style={{ margin: 0 }}>{new Date().toLocaleString('pt-BR')}</p>
    </div>
);

export const EntryTicket: React.FC<EntryTicketProps> = (props) => (
    <TicketWrapper>
        <Header parkingInfo={props.parkingInfo} />
        <div style={{ textAlign: 'center', marginBottom: '10px' }}>
            <h3 style={{ margin: '0', fontSize: '14pt', fontWeight: 'bold' }}>TICKET DE ENTRADA</h3>
        </div>
        <div style={{ marginBottom: '15px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>PLACA:</span>
                <span style={{ fontWeight: 'bold', fontSize: '14pt' }}>{props.placa}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>TIPO:</span>
                <span>{props.tipo}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>ENTRADA:</span>
                <span>{props.dataHora}</span>
            </div>
            {props.valorDiaria && props.valorDiaria > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span>VALOR BASE:</span>
                    <span>R$ {props.valorDiaria.toFixed(2)}</span>
                </div>
            )}
            {props.obs && (
                <div style={{ marginTop: '5px', fontSize: '10pt' }}>
                    <span>OBS: {props.obs}</span>
                </div>
            )}
        </div>
        
        <div style={{ textAlign: 'center', margin: '20px 0' }}>
            <QRCodeSVG value={props.placa} size={150} />
            <p style={{ marginTop: '5px', fontSize: '9pt' }}>Apresente na saída</p>
        </div>
        <Footer />
    </TicketWrapper>
);

export const ExitTicket: React.FC<ExitTicketProps> = (props) => (
    <TicketWrapper>
        <Header parkingInfo={props.parkingInfo} />
        <div style={{ textAlign: 'center', marginBottom: '10px' }}>
            <h3 style={{ margin: '0', fontSize: '14pt', fontWeight: 'bold' }}>RECIBO DE PAGAMENTO</h3>
        </div>
        <div style={{ marginBottom: '15px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ fontWeight: 'bold', fontSize: '14pt' }}>{props.placa}</span>
                <span>({props.tipo})</span>
            </div>
            <hr style={{ border: 'none', borderTop: '1px solid #ddd' }} />
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10pt' }}>
                <span>ENTRADA:</span>
                <span>{props.entrada}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10pt' }}>
                <span>SAÍDA:</span>
                <span>{props.saida}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10pt' }}>
                <span>PERMANÊNCIA:</span>
                <span>{props.permanencia}</span>
            </div>
            <hr style={{ border: 'none', borderTop: '1px solid #ddd' }} />
            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '5px' }}>
                <span style={{ fontWeight: 'bold' }}>MÉTODO:</span>
                <span>{props.metodoPagamento}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '5px' }}>
                <span style={{ fontWeight: 'bold', fontSize: '14pt' }}>TOTAL:</span>
                <span style={{ fontWeight: 'bold', fontSize: '14pt' }}>R$ {props.valorTotal.toFixed(2)}</span>
            </div>
        </div>
        <Footer />
    </TicketWrapper>
);

export const MensalistaQR: React.FC<MensalistaQRProps> = (props) => (
    <TicketWrapper>
        <Header parkingInfo={props.parkingInfo} />
        <div style={{ textAlign: 'center', marginBottom: '10px' }}>
            <h3 style={{ margin: '0', fontSize: '14pt', fontWeight: 'bold' }}>CARTÃO DE ACESSO</h3>
            <p style={{ margin: '5px 0', fontSize: '11pt' }}>MENSALISTA</p>
        </div>
        <div style={{ textAlign: 'center', marginBottom: '20px' }}>
            <p style={{ fontSize: '12pt', fontWeight: 'bold', margin: '10px 0' }}>{props.nome}</p>
            <div style={{ margin: '20px 0' }}>
                <QRCodeSVG value={props.token} size={180} />
            </div>
            <p style={{ fontSize: '9pt', opacity: '0.7' }}>Aponte para a câmera ao entrar/sair</p>
        </div>
        <Footer />
    </TicketWrapper>
);

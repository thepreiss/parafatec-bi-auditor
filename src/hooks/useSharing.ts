import { useCallback } from 'react';
import type { Mensalista } from '../types';

export const useSharing = () => {
    
    const getShareData = useCallback((mensalista: Mensalista) => {
        const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=500x500&ecc=H&qzone=4&data=${mensalista.qrToken}`;
        const clientUrl = `https://api.empresa-cliente.com/status/${mensalista.qrToken}`;
        const firstName = mensalista.nome.split(' ')[0];
        
        const shareText = `Olá, ${firstName}! 👋\n\nPara fazer seu check-in no estacionamento, use o seu QRCode ou acesse o link abaixo:\n🔗 ${clientUrl}\n\n🖼️ Visualize seu QR Code aqui: ${qrUrl}\n\n💡 *Dica:* Para ter acesso fácil, instale o "App" no seu celular:\n- No Android: toque em "Adicionar à tela inicial"\n- No iPhone: toque em "Compartilhar" > "Tela de Início"`;
        
        return {
            shareText,
            clientUrl,
            qrUrl,
            phone: (mensalista.celular || mensalista.telefone || '').replace(/\D/g, '')
        };
    }, []);

    const shareViaWhatsApp = useCallback((mensalista: Mensalista) => {
        const { shareText, phone } = getShareData(mensalista);
        const encodedText = encodeURIComponent(shareText);
        // Using web.whatsapp.com/send directly to try and skip the platform choice page
        const whatsappUrl = `https://web.whatsapp.com/send?phone=55${phone}&text=${encodedText}`;
        // Using a named window "whatsapp_session" to reuse the same tab if it's already a share tab
        window.open(whatsappUrl, 'whatsapp_session');
    }, [getShareData]);

    const copyToClipboard = useCallback(async (text: string) => {
        try {
            await navigator.clipboard.writeText(text);
            return true;
        } catch (err) {
            console.error('Failed to copy text: ', err);
            return false;
        }
    }, []);

    const copyImageToClipboard = useCallback(async (imageUrl: string) => {
        try {
            const response = await fetch(imageUrl);
            const blob = await response.blob();
            
            // Check if browser supports writing images to clipboard
            if (typeof ClipboardItem !== 'undefined') {
                const item = new ClipboardItem({ 'image/png': blob });
                await navigator.clipboard.write([item]);
                return true;
            } else {
                console.warn('ClipboardItem not supported');
                return false;
            }
        } catch (err) {
            console.error('Failed to copy image: ', err);
            return false;
        }
    }, []);

    return {
        getShareData,
        shareViaWhatsApp,
        copyToClipboard,
        copyImageToClipboard
    };
};

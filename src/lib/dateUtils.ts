/**
 * Utilities for date handling aligned with ParaFatec standards (dd/MM/yyyy)
 */

export const parseDate = (dateStr: string): Date | null => {
    if (!dateStr || typeof dateStr !== 'string' || dateStr.trim() === '') return null;
    
    // Sanitization: Remove invisible characters, marks, and spaces.
    const clean = dateStr.replace(/[\u200B-\u200D\uFEFF\s]/g, '');
    
    // Handle YYYY-MM-DD
    if (clean.includes('-')) {
        const parts = clean.split('-');
        if (parts.length === 3) {
            const [year, month, day] = parts.map(Number);
            if (!isNaN(day) && !isNaN(month) && !isNaN(year)) {
                const date = new Date(year, month - 1, day);
                return isNaN(date.getTime()) ? null : date;
            }
        }
    }
    
    // Handle DD/MM/YYYY
    if (clean.includes('/')) {
        const parts = clean.split('/');
        if (parts.length === 3) {
            const [day, month, year] = parts.map(Number);
            if (!isNaN(day) && !isNaN(month) && !isNaN(year)) {
                const date = new Date(year, month - 1, day);
                return isNaN(date.getTime()) ? null : date;
            }
        }
    }

    return null;
};

export const formatDate = (date: Date): string => {
    const day = String(date.getDate()).padStart(2, '0');
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const year = date.getFullYear();
    return `${day}/${month}/${year}`;
};

/**
 * Calculates payment status based on exact due date or last payment date
 * @returns 0: Em Dia, 1: Atrasado/Vencendo Hoje, 2: NÃ£o Pago
 */
export const calculateStatus = (proximoVencimento?: string | null, ultimaData?: string | null): number => {
    let dueDate: Date | null = null;
    
    // Priority 1: Explicit Database Due Date
    if (proximoVencimento && proximoVencimento.trim() !== '') {
        dueDate = parseDate(proximoVencimento);
    }
    
    // Priority 2: Fallback to last payment + 30 days
    if (!dueDate) {
        if (!ultimaData || ultimaData.trim() === '') return 2; // Nunca pago
        const lastDate = parseDate(ultimaData);
        if (!lastDate) return 2;

        dueDate = new Date(lastDate);
        dueDate.setMonth(dueDate.getMonth() + 1);
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    
    const compareDate = new Date(dueDate);
    compareDate.setHours(0, 0, 0, 0);

    if (today > compareDate) return 1; // Atrasado
    if (today.getTime() === compareDate.getTime()) return 1; // Vence Hoje
    
    return 0; // Em Dia
};

/**
 * Checks if a specific due date string is today or in the past
 */
export const isDueOrOverdue = (dueDateStr: string | null | undefined): boolean => {
    if (!dueDateStr || typeof dueDateStr !== 'string' || dueDateStr.trim() === '') return false;
    const dueDate = parseDate(dueDateStr);
    if (!dueDate) return false;

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    dueDate.setHours(0, 0, 0, 0);

    return dueDate <= today;
};

export const getDueDate = (lastPaymentDate: string | null | undefined): string => {
    if (!lastPaymentDate) return '';
    const date = parseDate(lastPaymentDate);
    if (!date) return '';
    const nextDate = new Date(date);
    nextDate.setMonth(nextDate.getMonth() + 1);
    return formatDate(nextDate);
};

export const getDaysFromNow = (dueDateStr: string | null | undefined): number | null => {
    if (!dueDateStr || typeof dueDateStr !== 'string' || dueDateStr.trim() === '') return null;
    const dueDate = parseDate(dueDateStr);
    if (!dueDate) return null;

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    dueDate.setHours(0, 0, 0, 0);

    const diffTime = dueDate.getTime() - today.getTime();
    return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
};

/**
 * Formats a duration in minutes into a human-readable string (years, months, days, hours, minutes).
 */
export const formatDuration = (totalMinutes: number): string => {
    if (!totalMinutes || totalMinutes <= 0) return '0m';

    const mins = Math.floor(totalMinutes % 60);
    const totalHours = Math.floor(totalMinutes / 60);
    const hours = totalHours % 24;
    const totalDays = Math.floor(totalHours / 24);
    
    let remainingDays = totalDays;
    const years = Math.floor(remainingDays / 365);
    remainingDays %= 365;
    const months = Math.floor(remainingDays / 30);
    const days = remainingDays % 30;

    const parts = [];
    if (years > 0) parts.push(`${years} ${years > 1 ? 'anos' : 'ano'}`);
    if (months > 0) parts.push(`${months} ${months > 1 ? 'meses' : 'mês'}`);
    if (days > 0) parts.push(`${days} ${days > 1 ? 'dias' : 'dia'}`);
    
    if (hours > 0) parts.push(`${hours}h`);
    // Se tiver anos/meses/dias e hora exata, não precisa mostrar 0m, mas se for a única coisa ou houver minutos, mostra
    if (mins > 0 || parts.length === 0) parts.push(`${mins}m`);

    return parts.join(' ');
};

import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';

interface HelpInfoProps {
    title: string;
    description: string;
    placement?: 'top' | 'bottom' | 'left' | 'right';
}

export const HelpInfo: React.FC<HelpInfoProps> = ({ title, description, placement = 'top' }) => {
    const [visible, setVisible] = useState(false);
    const [coords, setCoords] = useState({ top: 0, left: 0, width: 0, height: 0 });
    const triggerRef = useRef<HTMLDivElement>(null);

    const updateCoords = () => {
        if (triggerRef.current) {
            const rect = triggerRef.current.getBoundingClientRect();
            setCoords({
                top: rect.top,
                left: rect.left,
                width: rect.width,
                height: rect.height
            });
        }
    };

    useEffect(() => {
        if (visible) {
            updateCoords();
            // Listen to all scroll events in the capture phase to catch scrolls in any parent container
            window.addEventListener('scroll', updateCoords, true);
            window.addEventListener('resize', updateCoords);
        }
        return () => {
            window.removeEventListener('scroll', updateCoords, true);
            window.removeEventListener('resize', updateCoords);
        };
    }, [visible]);

    const getTooltipStyles = (): React.CSSProperties => {
        const spacing = 10;
        // Basic styles that must be absolutely robust
        const style: React.CSSProperties = {
            position: 'fixed',
            backgroundColor: '#2c3e50',
            color: '#ffffff',
            padding: '14px',
            borderRadius: '10px',
            fontSize: '13px',
            width: '280px',
            maxWidth: '90vw',
            boxShadow: '0 12px 30px rgba(0,0,0,0.5)',
            lineHeight: '1.5',
            pointerEvents: 'none',
            zIndex: 9999999, // Extra high z-index
            border: '1px solid rgba(255,255,255,0.2)',
            display: 'block',
            visibility: visible ? 'visible' : 'hidden',
        };

        // Determine final screen position
        if (placement === 'bottom') {
            style.top = coords.top + coords.height + spacing;
            style.left = coords.left + coords.width / 2;
            style.transform = 'translateX(-50%)';
        } else if (placement === 'left') {
            style.top = coords.top + coords.height / 2;
            style.left = coords.left - spacing;
            style.transform = 'translate(-100%, -50%)';
        } else if (placement === 'right') {
            style.top = coords.top + coords.height / 2;
            style.left = coords.left + coords.width + spacing;
            style.transform = 'translate(0, -50%)';
        } else { // top
            style.top = coords.top - spacing;
            style.left = coords.left + coords.width / 2;
            style.transform = 'translate(-50%, -100%)';
        }

        return style;
    };

    const getArrowStyles = (): React.CSSProperties => {
        const arrowSize = 8;
        const style: React.CSSProperties = {
            position: 'absolute',
            width: 0,
            height: 0,
            borderStyle: 'solid',
        };

        if (placement === 'bottom') {
            style.bottom = '100%';
            style.left = '50%';
            style.marginLeft = -arrowSize;
            style.borderWidth = `0 ${arrowSize}px ${arrowSize}px ${arrowSize}px`;
            style.borderColor = `transparent transparent #2c3e50 transparent`;
        } else if (placement === 'left') {
            style.left = '100%';
            style.top = '50%';
            style.marginTop = -arrowSize;
            style.borderWidth = `${arrowSize}px 0 ${arrowSize}px ${arrowSize}px`;
            style.borderColor = `transparent transparent transparent #2c3e50`;
        } else if (placement === 'right') {
            style.right = '100%';
            style.top = '50%';
            style.marginTop = -arrowSize;
            style.borderWidth = `${arrowSize}px ${arrowSize}px ${arrowSize}px 0`;
            style.borderColor = `transparent #2c3e50 transparent transparent`;
        } else { // top
            style.top = '100%';
            style.left = '50%';
            style.marginLeft = -arrowSize;
            style.borderWidth = `${arrowSize}px ${arrowSize}px 0 ${arrowSize}px`;
            style.borderColor = `#2c3e50 transparent transparent transparent`;
        }

        return style;
    };

    return (
        <>
            <div 
                ref={triggerRef}
                className="help-info-trigger" 
                style={{ 
                    display: 'inline-flex', 
                    alignItems: 'center', 
                    justifyContent: 'center', 
                    verticalAlign: 'middle', 
                    marginLeft: '6px', 
                    cursor: 'help',
                    color: '#1ABB9C',
                    opacity: 0.8
                }}
                onMouseEnter={() => setVisible(true)}
                onMouseLeave={() => setVisible(false)}
            >
                <i className="fa fa-question-circle" style={{ fontSize: '15px' }}></i>
            </div>
            
            {visible && createPortal(
                <div style={getTooltipStyles()}>
                    <div style={{ 
                        fontWeight: 'bold', 
                        borderBottom: '1px solid rgba(255,255,255,0.1)', 
                        marginBottom: '10px', 
                        paddingBottom: '6px', 
                        fontSize: '14px', 
                        color: '#1ABB9C',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px'
                    }}>
                        <i className="fa fa-info-circle"></i>
                        {title}
                    </div>
                    <div style={{ whiteSpace: 'pre-line', fontSize: '13px', color: '#ffffff', fontWeight: '500' }}>
                        {description}
                    </div>
                    <div style={getArrowStyles()} />
                </div>,
                document.body
            )}
        </>
    );
};

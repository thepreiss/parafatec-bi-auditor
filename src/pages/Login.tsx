import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { auth } from '../lib/firebase';
import { useAudit } from '../hooks/useAudit';

export const Login: React.FC = () => {
    const navigate = useNavigate();
    const { logAction } = useAudit();
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [rememberMe, setRememberMe] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);

    React.useEffect(() => {
        const savedEmail = localStorage.getItem('parafatec_remembered_email');
        if (savedEmail) {
            setEmail(savedEmail);
            setRememberMe(true);
        }
    }, []);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);
        setLoading(true);

        try {
            await signInWithEmailAndPassword(auth, email, password);
            
            // Log successful login
            await logAction(
                'LOGIN',
                'auth',
                'system',
                `Login realizado com sucesso: ${email}`,
                undefined,
                email
            );

            if (rememberMe) {
                localStorage.setItem('parafatec_remembered_email', email);
            } else {
                localStorage.removeItem('parafatec_remembered_email');
            }

            navigate('/dashboard');
        } catch (err: any) {
            console.error(err);
            setError('Falha no login. Verifique seu e-mail e senha.');
            
            // Log failed login attempt
            await logAction(
                'LOGIN_FAIL',
                'auth',
                'system',
                `Tentativa de login frustrada para: ${email}`,
                { error: err.message },
                email
            );
        } finally {
            setLoading(false);
        }
    };

    return (
        <div id="login-body" className="min-h-screen">
            <div id="login">
                <form className="card card-body bg-light" onSubmit={handleSubmit}>
                    <div className="text-center mb-4">
                        <img src="/images/logo-p.png" alt="ParaFatec Logo" style={{ maxWidth: '80px', borderRadius: '12px', height: 'auto', marginBottom: '10px' }} />
                        <h2 className="text-2xl font-bold mb-1">ParaFatec</h2>
                    </div>
                    <h6 className="text-muted mb-4 text-center">Gestão Inteligente de Estacionamento</h6>

                    {error && (
                        <div className="alert alert-danger mb-3" role="alert">
                            {error}
                        </div>
                    )}

                    <div className="form-group mb-3">
                        <label className="form-label font-bold">Email</label>
                        <input 
                            type="email" 
                            id="user-tf" 
                            className="form-control"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            required
                            disabled={loading}
                        />
                    </div>
                    <div className="form-group mb-3">
                        <label className="form-label font-bold">Senha</label>
                        <input 
                            type="password" 
                            id="pass-tf" 
                            className="form-control"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            required
                            disabled={loading}
                        />
                    </div>
                    <div id="row1" className="d-flex justify-content-between align-items-center mb-3">
                        <button 
                            type="button" 
                            id="btn_remember" 
                            className={`btn ${rememberMe ? 'btn-primary' : 'btn-light'} btn-left d-flex align-items-center gap-2`}
                            onClick={() => setRememberMe(!rememberMe)}
                        >
                            <span className={`fa ${rememberMe ? 'fa-check-square' : 'fa-square-o'}`}></span>
                            Lembrar-me
                        </button>
                        <button type="submit" id="btn_sign_in" className="btn btn-primary d-flex align-items-center gap-2" disabled={loading}>
                            {loading ? (
                                <span className="spinner-border spinner-border-sm"></span>
                            ) : (
                                <span className="fa fa-lock"></span>
                            )}
                            Entrar
                        </button>
                    </div>
                </form>
                <div className="btm-links text-center mt-3">
                    <p className="text-muted" style={{ fontSize: '12px' }}>
                        Interface por <a href="https://github.com/braitsch" target="_blank" rel="noopener noreferrer">braitsch</a>
                    </p>
                </div>
            </div>

            <style>{`
                #login-body {
                    background: radial-gradient(#F2F9FE, #D6EBF8);
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    height: 100vh;
                }
                #login {
                    width: 360px;
                }
                #login .card {
                    box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06);
                    border: none;
                    border-radius: 8px;
                    padding: 40px;
                }
                #login h2 {
                    color: #2A3F54;
                }
                #login .btn-primary {
                    background-color: #007bff;
                    border-color: #007bff;
                }
                .btm-links a {
                    font-size: 13px;
                }
            `}</style>
        </div>
    );
};

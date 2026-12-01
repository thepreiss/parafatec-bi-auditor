import React, { useEffect } from 'react';
import { useNavigate, Outlet, Link } from 'react-router-dom';
import { signOut } from 'firebase/auth';
import { auth } from '../lib/firebase';
import { useAuth } from '../hooks/useAuth';
import { ChangelogModal } from './ui/ChangelogModal';

export const Layout: React.FC = () => {
    const navigate = useNavigate();
    const { user, updateUserPhoto } = useAuth();
    const [showUserMenu, setShowUserMenu] = React.useState(false);

    useEffect(() => {
        // Set small sidebar by default
        document.body.classList.add('nav-sm');
        document.body.classList.remove('nav-md');

        return () => {
            document.body.classList.remove('nav-sm');
        };
    }, []);

    const [openMenus, setOpenMenus] = React.useState<Record<string, boolean>>({});

    const handleMouseEnter = (menu: string) => {
        setOpenMenus({ [menu]: true });
    };

    const handleMouseLeave = () => {
        setOpenMenus({});
    };

    const handleLogout = async () => {
        try {
            await signOut(auth);
            navigate('/login');
        } catch (err) {
            console.error("Logout error:", err);
        }
    };

    const handleAvatarSelect = async (avatarPath: string) => {
        try {
            await updateUserPhoto(avatarPath);
            setShowUserMenu(false);
        } catch (err) {
            console.error("Avatar error:", err);
            alert('Erro ao atualizar avatar.');
        }
    };

    const userPhoto = user?.photoURL || '/images/img.jpg';
    const staticAvatars = [
        '/images/avatars/avatar_1.png',
        '/images/avatars/avatar_2.png',
        '/images/avatars/avatar_3.png',
        '/images/avatars/avatar_4.png',
        '/images/avatars/avatar_5.png',
        '/images/avatars/avatar_6.png',
    ];

    return (
        <div className="container body">
            <div className="main_container">
                <div className="col-md-3 left_col">
                    <div className="left_col scroll-view">
                        <div className="navbar nav_title" style={{ border: 0 }}>
                            <Link to="/dashboard" className="site_title d-flex align-items-center">
                                <img src="/images/logo-p.png" alt="ParaFatec" style={{ height: '40px', marginRight: '10px' }} />
                                <span>ParaFatec</span>
                            </Link>
                        </div>
                        <div className="clearfix"></div>

                        <div className="profile clearfix">
                            <div className="profile_pic">
                                <img src={userPhoto} alt="..." className="img-circle profile_img" style={{ objectFit: 'cover', height: '56px', width: '56px' }} />
                            </div>
                            <div className="profile_info">
                                <span>Bem-vindo,</span>
                                <h2>{user?.displayName || 'Administrador'}</h2>
                            </div>
                        </div>
                        <br />

                        <div id="sidebar-menu" className="main_menu_side hidden-print main_menu">
                            <div className="menu_section">
                                <h3>Principal</h3>
                                <ul className="nav side-menu">
                                    <li><Link to="/"><i className="fa fa-home"></i> Painel do Pátio</Link></li>
                                    
                                    <li 
                                        className={openMenus.operacional ? 'active' : ''}
                                        onMouseEnter={() => handleMouseEnter('operacional')}
                                        onMouseLeave={handleMouseLeave}
                                    >
                                        <a style={{ cursor: 'pointer' }}>
                                            <i className="fa fa-users"></i> Gestão Operacional <span className="fa fa-chevron-down"></span>
                                        </a>
                                        <ul className="nav child_menu">
                                            <li><Link to="/mensalistas" onClick={handleMouseLeave}>Mensalistas</Link></li>
                                            <li><Link to="/alugueis" onClick={handleMouseLeave}>Aluguéis de Espaço</Link></li>
                                            <li><Link to="/contratos" onClick={handleMouseLeave}>Termos & Contratos</Link></li>
                                            <li><Link to="/pagamentos" onClick={handleMouseLeave}>Pagamentos Efetuados</Link></li>
                                            <li><Link to="/avisos" onClick={handleMouseLeave}>Comunicados Feed</Link></li>
                                        </ul>
                                    </li>

                                    <li 
                                        className={openMenus.financeiro ? 'active' : ''}
                                        onMouseEnter={() => handleMouseEnter('financeiro')}
                                        onMouseLeave={handleMouseLeave}
                                    >
                                        <a style={{ cursor: 'pointer' }}>
                                            <i className="fa fa-usd"></i> Estratégia & Finanças <span className="fa fa-chevron-down"></span>
                                        </a>
                                        <ul className="nav child_menu">
                                            <li><Link to="/financas/dashboard" onClick={handleMouseLeave}>Painel Comercial</Link></li>
                                            <li><Link to="/financas/simulacao" onClick={handleMouseLeave}>Simulação c/ IA</Link></li>
                                            <li><Link to="/financas/despesas" onClick={handleMouseLeave}>Gestão de Despesas</Link></li>
                                            <li><Link to="/financas/recorrencias" onClick={handleMouseLeave}>Despesas Recorrentes</Link></li>
                                            <li><Link to="/financas/recibos" onClick={handleMouseLeave}>Emissão de Recibos</Link></li>
                                        </ul>
                                    </li>

                                    <li 
                                        className={openMenus.relatorios ? 'active' : ''}
                                        onMouseEnter={() => handleMouseEnter('relatorios')}
                                        onMouseLeave={handleMouseLeave}
                                    >
                                        <a style={{ cursor: 'pointer' }}>
                                            <i className="fa fa-bar-chart"></i> Relatórios & Auditoria <span className="fa fa-chevron-down"></span>
                                        </a>
                                        <ul className="nav child_menu">
                                            <li><Link to="/relatorios" onClick={handleMouseLeave}>Relatórios Gerais</Link></li>
                                            <li><Link to="/relatorios/auditoria" onClick={handleMouseLeave}>Trilha de Auditoria</Link></li>
                                        </ul>
                                    </li>

                                    <li><Link to="/configuracoes"><i className="fa fa-gears"></i> Configurações Globais</Link></li>
                                    <li><Link to="/estacao-auto"><i className="fa fa-video-camera text-primary"></i> Estação Auto (Beta)</Link></li>
                                    <li><Link to="/suporte"><i className="fa fa-comments"></i> Suporte & Feedback</Link></li>
                                </ul>
                            </div>
                        </div>
                    </div>
                </div>

                <div className="top_nav">
                    <div className="nav_menu d-flex justify-content-end align-items-center pr-3">
                        <nav className="nav navbar-nav">
                            <ul className=" navbar-right">
                                <li className={`nav-item dropdown open`} style={{ paddingLeft: '15px' }}>
                                    <a 
                                        href="#" 
                                        className="user-profile dropdown-toggle d-flex align-items-center" 
                                        onClick={(e) => {
                                            e.preventDefault();
                                            setShowUserMenu(!showUserMenu);
                                        }}
                                    >
                                        <span className="mr-2">{user?.email}</span>
                                        <img src={userPhoto} alt="" className="rounded-circle" style={{ width: '30px', height: '30px', objectFit: 'cover' }} />
                                    </a>
                                    <div className={`dropdown-menu dropdown-usermenu pull-right ${showUserMenu ? 'show' : ''}`} style={{ display: showUserMenu ? 'block' : 'none', right: 0, left: 'auto', minWidth: '200px' }}>
                                        <div className="dropdown-item" style={{ padding: '10px' }}>
                                            <div className="d-flex justify-content-between align-items-center mb-2">
                                                <strong>Escolher Avatar</strong>
                                            </div>
                                            <div className="d-flex flex-wrap" style={{ gap: '8px' }}>
                                                {staticAvatars.map((src, index) => (
                                                    <img 
                                                        key={index} 
                                                        src={src} 
                                                        alt={`Avatar ${index + 1}`} 
                                                        className={`rounded-circle ${user?.photoURL === src ? 'border border-primary' : ''}`}
                                                        style={{ width: '40px', height: '40px', cursor: 'pointer', border: user?.photoURL === src ? '3px solid #1ABB9C' : '1px solid #ddd' }}
                                                        onClick={() => handleAvatarSelect(src)}
                                                    />
                                                ))}
                                            </div>
                                        </div>
                                        <div className="divider"></div>
                                        <a className="dropdown-item" onClick={handleLogout} style={{ cursor: 'pointer' }}>
                                            <i className="fa fa-sign-out pull-right"></i> Sair
                                        </a>
                                    </div>
                                </li>
                            </ul>
                        </nav>
                    </div>
                </div>

                <div className="right_col" role="main">
                    <Outlet />
                </div>

                <footer>
                    <div className="pull-right">
                        ParaFatec Admin - Gestão de Estacionamento <ChangelogModal />
                    </div>
                    <div className="clearfix"></div>
                </footer>
            </div>
        </div>
    );
};

import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { useAuth } from './hooks/useAuth';
import { Login } from './pages/Login';
import { Layout } from './components/Layout';
import { Home } from './pages/Home';
import { Mensalistas } from './pages/Mensalistas';
import { MensalistaForm } from './pages/MensalistaForm';
import { Payments } from './pages/Payments';
import { MensalistaProfile } from './pages/MensalistaProfile';
import { PaymentForm } from './pages/PaymentForm';
import { Reports } from './pages/Reports';
import { AuditLogs } from './pages/AuditLogs';
import { Expenses } from './pages/Expenses';
import { ExpenseForm } from './pages/ExpenseForm';
import { FinancialDashboard } from './pages/FinancialDashboard';
import { Recurrences } from './pages/Recurrences';
import { RecurrenceForm } from './pages/RecurrenceForm';
import { Notices } from './pages/Notices';
import { Settings } from './pages/Settings';
import { Receipts } from './pages/Receipts';
import { Simulacao } from './pages/Simulacao';
import { AutoCheckInStation } from './pages/AutoCheckInStation';
import { Support } from './pages/Support';
import { Alugueis } from './pages/Alugueis';
import { AluguelForm } from './pages/AluguelForm';
import { AluguelPaymentForm } from './pages/AluguelPaymentForm';
import { Contratos } from './pages/Contratos';


const ProtectedRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const { user, loading } = useAuth();

    if (loading) {
        return (
            <div className="d-flex justify-content-center align-items-center vh-100 bg-light">
                <div className="text-center">
                    <div className="spinner-border text-primary mb-3" role="status"></div>
                    <p className="h5 text-muted">Sincronizando...</p>
                </div>
            </div>
        );
    }

    if (!user) {
        return <Navigate to="/login" replace />;
    }

    return <>{children}</>;
};

function App() {
    return (
        <AuthProvider>
            <BrowserRouter>
                <Routes>
                    <Route path="/login" element={<Login />} />
                    <Route 
                        path="/" 
                        element={
                            <ProtectedRoute>
                                <Layout />
                            </ProtectedRoute>
                        } 
                    >
                        <Route index element={<Home />} />
                        <Route path="mensalistas" element={<Mensalistas />} />
                        <Route path="mensalistas/novo" element={<MensalistaForm />} />
                        <Route path="mensalistas/editar/:id" element={<MensalistaForm />} />
                        <Route path="mensalistas/perfil/:id" element={<MensalistaProfile />} />
                        <Route path="alugueis" element={<Alugueis />} />
                        <Route path="alugueis/novo" element={<AluguelForm />} />
                        <Route path="alugueis/editar/:id" element={<AluguelForm />} />
                        <Route path="alugueis/pagamento/:id" element={<AluguelPaymentForm />} />
                        <Route path="contratos" element={<Contratos />} />
                        <Route path="pagamentos" element={<Payments />} />
                        <Route path="pagamentos/novo" element={<PaymentForm />} />
                        <Route path="financas/dashboard" element={<FinancialDashboard />} />
                        <Route path="financas/despesas" element={<Expenses />} />
                        <Route path="financas/despesas/nova" element={<ExpenseForm />} />
                        <Route path="financas/despesas/editar/:id" element={<ExpenseForm />} />
                        <Route path="financas/recorrencias" element={<Recurrences />} />
                        <Route path="financas/recorrencias/nova" element={<RecurrenceForm />} />
                        <Route path="financas/recorrencias/editar/:id" element={<RecurrenceForm />} />
                        <Route path="financas/recibos" element={<Receipts />} />
                        <Route path="financas/simulacao" element={<Simulacao />} />
                        <Route path="relatorios" element={<Reports />} />
                        <Route path="relatorios/auditoria" element={<AuditLogs />} />
                        <Route path="avisos" element={<Notices />} />
                        <Route path="configuracoes" element={<Settings />} />
                        <Route path="estacao-auto" element={<AutoCheckInStation />} />
                        <Route path="suporte" element={<Support />} />
                        <Route path="dashboard" element={<Navigate to="/" replace />} />

                        <Route path="*" element={<Navigate to="/" replace />} />
                    </Route>
                </Routes>
            </BrowserRouter>
        </AuthProvider>
    );
}

export default App;

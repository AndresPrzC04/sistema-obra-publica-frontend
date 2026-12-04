import React, { useState } from 'react';
import { AuthProvider } from './context/AuthContext';
import { ObraProvider } from './context/ObraContext';
import { ToastProvider } from './components/common/ToastProvider';
import { useAuth } from './hooks/useAuth';
import { useObra } from './hooks/useObra';
import { AppLayout } from './components/layout/AppLayout';
import { LoginPage } from './pages/LoginPage';
import { AdminPage } from './pages/AdminPage';
import { MisObrasPage } from './pages/MisObrasPage';
import { ObraInicioPage } from './pages/ObraInicioPage';
import { CatalogoPage } from './pages/CatalogoPage';
import { ProgramaPage } from './pages/ProgramaPage';
import { BitacoraPage } from './pages/BitacoraPage';
import { EstimacionesPage } from './pages/EstimacionesPage';
import { DocumentosCierrePage } from './pages/DocumentosCierrePage';
import { ReportesPage } from './pages/ReportesPage';

const MainRouter: React.FC = () => {
  const { user, isInitializing } = useAuth();
  const { selectedObra, selectObraById } = useObra();
  const [section, setSection] = useState<string>('inicio');

  if (isInitializing) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-canvas p-4 text-xs text-fg-muted">
        Verificando sesión...
      </div>
    );
  }

  if (!user) {
    return (
      <LoginPage
        onLoginSuccess={(role) =>
          setSection(role === 'ADMINISTRADOR' ? 'admin-usuarios' : 'inicio')
        }
      />
    );
  }

  const isAdminAllowedSection =
    section.startsWith('admin-') || section === 'mis-obras' || section === 'cierre';

  const effectiveSection =
    user.rol === 'ADMINISTRADOR' && !isAdminAllowedSection
      ? 'admin-usuarios'
      : user.rol !== 'ADMINISTRADOR' && section.startsWith('admin-')
      ? 'inicio'
      : section;

  const renderPage = () => {
    if (effectiveSection.startsWith('admin-')) {
      return <AdminPage activeSubSection={effectiveSection} />;
    }

    switch (effectiveSection) {
      case 'mis-obras':
        return (
          <MisObrasPage
            selectedObraId={selectedObra.id}
            onSelectObra={(obra) => {
              selectObraById(obra.id);
              setSection(user.rol === 'ADMINISTRADOR' ? 'cierre' : 'inicio');
            }}
          />
        );
      case 'catalogo':
        return <CatalogoPage onNavigateSection={setSection} />;
      case 'programa':
        return <ProgramaPage />;
      case 'bitacora':
        return <BitacoraPage onNavigateSection={setSection} />;
      case 'estimaciones':
        return <EstimacionesPage onNavigateSection={setSection} />;
      case 'cierre':
        return <DocumentosCierrePage />;
      case 'reportes':
        return <ReportesPage />;
      case 'inicio':
      default:
        return <ObraInicioPage onNavigateSection={setSection} />;
    }
  };

  return (
    <AppLayout activeSection={effectiveSection} onNavigate={setSection}>
      {renderPage()}
    </AppLayout>
  );
};

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <ObraProvider>
          <MainRouter />
        </ObraProvider>
      </AuthProvider>
    </ToastProvider>
  );
}
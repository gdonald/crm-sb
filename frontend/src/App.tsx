import { Container, Nav, Navbar, NavDropdown } from 'react-bootstrap';
import { Link, Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './auth/AuthContext';
import { ProtectedRoute } from './auth/ProtectedRoute';
import LoginPage from './auth/LoginPage';
import SignupPage from './auth/SignupPage';
import BackToTop from './components/BackToTop';
import CompaniesListPage from './companies/CompaniesListPage';
import CompanyDetailPage from './companies/CompanyDetailPage';
import CompanyForm from './companies/CompanyForm';
import ContactsListPage from './contacts/ContactsListPage';
import ContactForm from './contacts/ContactForm';
import DealBoard from './deals/DealBoard';
import DealDetailPage from './deals/DealDetailPage';
import DealForm from './deals/DealForm';
import DealsListPage from './deals/DealsListPage';
import FollowupsListPage from './followups/FollowupsListPage';
import LeadsListPage from './leads/LeadsListPage';
import FormsListPage from './forms/FormsListPage';
import FormDetailPage from './forms/FormDetailPage';
import FormEditPage from './forms/FormEditPage';
import FormSubmitPage from './forms/FormSubmitPage';
import FormRecordsListPage from './forms/FormRecordsListPage';
import FormRecordDetailPage from './forms/FormRecordDetailPage';
import UsersListPage from './users/UsersListPage';

function AppNavbar() {
  const { session, isAuthenticated, isAdmin, canManageTenantUsers, logout } = useAuth();
  const navigate = useNavigate();

  function onLogout() {
    logout();
    navigate('/login', { replace: true });
  }

  return (
    <Navbar bg="dark" variant="dark" expand="lg">
      <Container>
        <Navbar.Brand as={Link} to="/">CRM</Navbar.Brand>
        <Navbar.Toggle aria-controls="main-navbar" />
        <Navbar.Collapse id="main-navbar">
          <Nav className="me-auto">
            {isAuthenticated && (
              <>
                <Nav.Link as={Link} to="/companies">Companies</Nav.Link>
                <Nav.Link as={Link} to="/contacts">Contacts</Nav.Link>
                <Nav.Link as={Link} to="/leads">Leads</Nav.Link>
                <Nav.Link as={Link} to="/deals">Deals</Nav.Link>
                <Nav.Link as={Link} to="/followups">Followups</Nav.Link>
                <Nav.Link as={Link} to="/forms">Forms</Nav.Link>
                {canManageTenantUsers && (
                  <Nav.Link as={Link} to="/users">Users</Nav.Link>
                )}
              </>
            )}
          </Nav>
          <Nav>
            {isAuthenticated && session ? (
              <NavDropdown title={session.email} align="end">
                {isAdmin && (
                  <>
                    <NavDropdown.Item href="/admin" target="_blank" rel="noopener noreferrer"><i className="bi bi-shield-lock me-1"></i>Admin</NavDropdown.Item>
                    <NavDropdown.Divider />
                  </>
                )}
                <NavDropdown.Item onClick={onLogout}><i className="bi bi-box-arrow-right me-1"></i>Sign out</NavDropdown.Item>
              </NavDropdown>
            ) : (
              <>
                <Nav.Link as={Link} to="/login"><i className="bi bi-box-arrow-in-right me-1"></i>Login</Nav.Link>
                <Nav.Link as={Link} to="/signup"><i className="bi bi-person-plus me-1"></i>Sign Up</Nav.Link>
              </>
            )}
          </Nav>
        </Navbar.Collapse>
      </Container>
    </Navbar>
  );
}

function HomeRedirect() {
  const { isAuthenticated } = useAuth();
  return <Navigate to={isAuthenticated ? '/companies' : '/login'} replace />;
}

export default function App() {
  return (
    <AuthProvider>
      <div className="user-shell">
        <AppNavbar />
        <Routes>
          <Route path="/" element={<HomeRedirect />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/signup" element={<SignupPage />} />

          <Route path="/companies" element={<ProtectedRoute><CompaniesListPage /></ProtectedRoute>} />
          <Route path="/companies/new" element={<ProtectedRoute><CompanyForm /></ProtectedRoute>} />
          <Route path="/companies/:id" element={<ProtectedRoute><CompanyDetailPage /></ProtectedRoute>} />
          <Route path="/companies/:id/edit" element={<ProtectedRoute><CompanyForm /></ProtectedRoute>} />
          <Route path="/companies/:companyId/contacts/new" element={<ProtectedRoute><ContactForm mode="create" /></ProtectedRoute>} />

          <Route path="/contacts" element={<ProtectedRoute><ContactsListPage /></ProtectedRoute>} />
          <Route path="/contacts/:id/edit" element={<ProtectedRoute><ContactForm mode="edit" /></ProtectedRoute>} />

          <Route path="/followups" element={<ProtectedRoute><FollowupsListPage /></ProtectedRoute>} />

          <Route path="/leads" element={<ProtectedRoute><LeadsListPage /></ProtectedRoute>} />

          <Route path="/deals" element={<ProtectedRoute><DealBoard /></ProtectedRoute>} />
          <Route path="/deals/list" element={<ProtectedRoute><DealsListPage /></ProtectedRoute>} />
          <Route path="/deals/archived" element={<ProtectedRoute><DealsListPage archived /></ProtectedRoute>} />
          <Route path="/deals/new" element={<ProtectedRoute><DealForm /></ProtectedRoute>} />
          <Route path="/deals/:id" element={<ProtectedRoute><DealDetailPage /></ProtectedRoute>} />
          <Route path="/deals/:id/edit" element={<ProtectedRoute><DealForm /></ProtectedRoute>} />

          <Route path="/forms" element={<ProtectedRoute><FormsListPage /></ProtectedRoute>} />
          <Route path="/forms/:id" element={<ProtectedRoute><FormDetailPage /></ProtectedRoute>} />
          <Route path="/forms/:id/edit" element={<ProtectedRoute><FormEditPage /></ProtectedRoute>} />
          <Route path="/forms/:id/new" element={<ProtectedRoute><FormSubmitPage /></ProtectedRoute>} />
          <Route path="/forms/:id/records" element={<ProtectedRoute><FormRecordsListPage /></ProtectedRoute>} />
          <Route path="/forms/:id/records/:recordId" element={<ProtectedRoute><FormRecordDetailPage /></ProtectedRoute>} />

          <Route path="/users" element={<ProtectedRoute><UsersListPage /></ProtectedRoute>} />

          <Route path="*" element={<HomeRedirect />} />
        </Routes>
      </div>
      <BackToTop />
    </AuthProvider>
  );
}

import { Container, Nav, Navbar, NavDropdown } from 'react-bootstrap';
import { Link, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';

function AdminNavbar() {
  const { session, logout } = useAuth();
  const navigate = useNavigate();

  function onLogout() {
    logout();
    navigate('/login', { replace: true });
  }

  return (
    <Navbar bg="dark" variant="dark" expand="lg" data-testid="admin-navbar">
      <Container>
        <Navbar.Brand as={Link} to="/admin">CRM Admin</Navbar.Brand>
        <Navbar.Toggle aria-controls="admin-navbar-collapse" />
        <Navbar.Collapse id="admin-navbar-collapse">
          <Nav className="me-auto">
            <Nav.Link as={Link} to="/admin/tenants">Tenants</Nav.Link>
            <Nav.Link as={Link} to="/admin/users">Users</Nav.Link>
          </Nav>
          <Nav>
            {session && (
              <NavDropdown title={session.email} align="end">
                <NavDropdown.Item onClick={onLogout}><i className="bi bi-box-arrow-right me-1"></i>Sign out</NavDropdown.Item>
              </NavDropdown>
            )}
          </Nav>
        </Navbar.Collapse>
      </Container>
    </Navbar>
  );
}

export default function AdminLayout() {
  return (
    <div className="admin-shell">
      <AdminNavbar />
      <Outlet />
    </div>
  );
}

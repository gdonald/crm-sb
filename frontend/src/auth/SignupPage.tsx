import { useState } from 'react';
import { Alert, Button, Card, Container, Form } from 'react-bootstrap';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from './AuthContext';
import { signup } from './api';

export default function SignupPage() {
  const { setSession } = useAuth();
  const navigate = useNavigate();

  const [tenantName, setTenantName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const session = await signup({ tenantName, email, password });
      setSession(session);
      navigate('/companies', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Signup failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Container style={{ maxWidth: 480 }} className="mt-5">
      <Card>
        <Card.Body>
          <h2 className="mb-3">Create your tenant</h2>
          {error && <Alert variant="danger">{error}</Alert>}
          <Form onSubmit={onSubmit}>
            <Form.Group className="mb-3" controlId="signup-tenant">
              <Form.Label>Company / tenant name</Form.Label>
              <Form.Control
                value={tenantName}
                onChange={(e) => setTenantName(e.target.value)}
                placeholder="Acme Co"
                required
                autoFocus
              />
              <Form.Text className="text-muted">
                A URL-friendly slug is derived from this name and used at sign-in.
              </Form.Text>
            </Form.Group>
            <Form.Group className="mb-3" controlId="signup-email">
              <Form.Label>Owner email</Form.Label>
              <Form.Control
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </Form.Group>
            <Form.Group className="mb-3" controlId="signup-password">
              <Form.Label>Password</Form.Label>
              <Form.Control
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                minLength={8}
                required
              />
              <Form.Text className="text-muted">At least 8 characters.</Form.Text>
            </Form.Group>
            <Button type="submit" disabled={busy}>{busy ? 'Creating…' : 'Create tenant'}</Button>
          </Form>
          <div className="mt-3 text-muted">
            Already have a tenant? <Link to="/login">Sign in</Link>
          </div>
        </Card.Body>
      </Card>
    </Container>
  );
}

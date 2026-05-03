import { useState } from 'react';
import { Alert, Button, Card, Col, Container, Form, Row } from 'react-bootstrap';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useAuth } from './AuthContext';
import { signup } from './api';

const schema = z.object({
  tenantName: z.string().min(1, 'Company is required'),
  firstName: z.string().min(1, 'First name is required'),
  lastName: z.string().min(1, 'Last name is required'),
  email: z.email('Enter a valid email'),
  password: z.string().min(8, 'At least 8 characters'),
});
type SignupValues = z.infer<typeof schema>;

export default function SignupPage() {
  const { setSession } = useAuth();
  const navigate = useNavigate();

  const [submitError, setSubmitError] = useState<string | null>(null);
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<SignupValues>({
    resolver: zodResolver(schema),
    defaultValues: { tenantName: '', firstName: '', lastName: '', email: '', password: '' },
  });

  async function onSubmit(values: SignupValues) {
    setSubmitError(null);
    try {
      const session = await signup(values);
      setSession(session);
      navigate('/companies', { replace: true });
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Signup failed');
    }
  }

  return (
    <Container className="mt-5">
      <Row className="justify-content-center">
        <Col sm={8} md={6} lg={4}>
          <Card>
            <Card.Body>
              <h2 className="mb-3"><i className="bi bi-person-plus me-2"></i>Sign Up</h2>
              {submitError && <Alert variant="danger">{submitError}</Alert>}
              <Form onSubmit={handleSubmit(onSubmit)} noValidate>
                <Form.Group className="mb-3" controlId="signup-tenant">
                  <Form.Label>Company</Form.Label>
                  <Form.Control
                    placeholder="Acme Co"
                    autoFocus
                    isInvalid={!!errors.tenantName}
                    {...register('tenantName')}
                  />
                  <Form.Control.Feedback type="invalid">{errors.tenantName?.message}</Form.Control.Feedback>
                </Form.Group>
                <Row>
                  <Form.Group as={Col} sm={6} className="mb-3" controlId="signup-first-name">
                    <Form.Label>First name</Form.Label>
                    <Form.Control
                      isInvalid={!!errors.firstName}
                      {...register('firstName')}
                    />
                    <Form.Control.Feedback type="invalid">{errors.firstName?.message}</Form.Control.Feedback>
                  </Form.Group>
                  <Form.Group as={Col} sm={6} className="mb-3" controlId="signup-last-name">
                    <Form.Label>Last name</Form.Label>
                    <Form.Control
                      isInvalid={!!errors.lastName}
                      {...register('lastName')}
                    />
                    <Form.Control.Feedback type="invalid">{errors.lastName?.message}</Form.Control.Feedback>
                  </Form.Group>
                </Row>
                <Form.Group className="mb-3" controlId="signup-email">
                  <Form.Label>Email</Form.Label>
                  <Form.Control
                    type="email"
                    isInvalid={!!errors.email}
                    {...register('email')}
                  />
                  <Form.Control.Feedback type="invalid">{errors.email?.message}</Form.Control.Feedback>
                </Form.Group>
                <Form.Group className="mb-3" controlId="signup-password">
                  <Form.Label>Password</Form.Label>
                  <Form.Control
                    type="password"
                    isInvalid={!!errors.password}
                    {...register('password')}
                  />
                  <Form.Control.Feedback type="invalid">{errors.password?.message}</Form.Control.Feedback>
                  <Form.Text className="text-muted">At least 8 characters.</Form.Text>
                </Form.Group>
                <Button size="sm" type="submit" disabled={isSubmitting}>
                  <i className="bi bi-person-plus me-1"></i>
                  {isSubmitting ? 'Creating…' : 'Create Account'}
                </Button>
              </Form>
              <div className="mt-3 text-muted">
                Already have an account? <Link to="/login">Login</Link>
              </div>
            </Card.Body>
          </Card>
        </Col>
      </Row>
    </Container>
  );
}

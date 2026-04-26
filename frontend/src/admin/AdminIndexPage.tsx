import { Card, Container } from 'react-bootstrap';

export default function AdminIndexPage() {
  return (
    <Container className="mt-4">
      <h1 className="h3 mb-3"><i className="bi bi-speedometer2 me-2"></i>Admin Dashboard</h1>
      <Card>
        <Card.Body />
      </Card>
    </Container>
  );
}

import { Alert, Card, Container, Spinner, Table } from 'react-bootstrap';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { getForm, getFormRecord } from './api';

const COLOR_HEX = /^#[0-9a-fA-F]{6}$/;

export default function FormRecordDetailPage() {
  const { id, recordId } = useParams<{ id: string; recordId: string }>();
  const formId = Number(id);
  const fId = Number(recordId);

  const formQuery = useQuery({
    queryKey: ['form', formId],
    queryFn: () => getForm(formId),
  });

  const recordQuery = useQuery({
    queryKey: ['form-record', formId, fId],
    queryFn: () => getFormRecord(formId, fId),
  });

  if (formQuery.isError) return <Container className="mt-4"><Alert variant="danger">{(formQuery.error as Error).message}</Alert></Container>;
  if (recordQuery.isError) return <Container className="mt-4"><Alert variant="danger">{(recordQuery.error as Error).message}</Alert></Container>;
  if (formQuery.isLoading || recordQuery.isLoading || !formQuery.data || !recordQuery.data) {
    return <Container className="mt-4"><Spinner animation="border" /></Container>;
  }

  const f = formQuery.data;
  const r = recordQuery.data;
  const fieldTypeByFormFieldId = new Map(f.fields.map((ff) => [ff.id, ff.fieldTypeName]));

  return (
    <Container className="mt-4">
      <h1 className="h3 mb-3"><i className="bi bi-file-earmark-text me-2"></i>{f.name} — submission #{r.id}</h1>

      <Card className="mb-4">
        <Card.Body>
          <dl className="row mb-0">
            <dt className="col-sm-3">Submitted</dt><dd className="col-sm-9">{new Date(r.createdAt).toLocaleString()}</dd>
            <dt className="col-sm-3">By user ID</dt><dd className="col-sm-9">{r.userId}</dd>
          </dl>
        </Card.Body>
      </Card>

      <h2 className="h5 mb-2"><i className="bi bi-list-check me-2"></i>Field responses</h2>
      {r.values.length === 0 ? (
        <p className="text-muted">No field responses recorded.</p>
      ) : (
        <Table hover responsive>
          <thead>
            <tr>
              <th>#</th>
              <th>Label</th>
              <th>Name</th>
              <th>Value</th>
            </tr>
          </thead>
          <tbody>
            {r.values.map((v) => {
              const isColor = fieldTypeByFormFieldId.get(v.formFieldId) === 'color' && COLOR_HEX.test(v.value);
              return (
                <tr key={v.id}>
                  <td>{v.position + 1}</td>
                  <td>{v.fieldLabel}</td>
                  <td>{v.fieldName}</td>
                  <td style={{ whiteSpace: 'pre-wrap' }}>
                    {isColor ? (
                      <span className="d-inline-flex align-items-center gap-2">
                        <span
                          aria-label={`Color swatch ${v.value}`}
                          role="img"
                          style={{
                            display: 'inline-block',
                            width: 16,
                            height: 16,
                            backgroundColor: v.value,
                            border: '1px solid #ced4da',
                            borderRadius: 3,
                          }}
                        />
                        {v.value}
                      </span>
                    ) : (
                      v.value || '—'
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </Table>
      )}

      <Link to={`/forms/${formId}/records`} className="btn btn-sm btn-link"><i className="bi bi-arrow-left me-1"></i>Back to submissions</Link>
    </Container>
  );
}

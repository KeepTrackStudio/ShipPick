export function Spinner({ label = '불러오는 중…', inline = false }: { label?: string; inline?: boolean }) {
  return (
    <div className={inline ? 'spinner-wrap spinner-wrap--inline' : 'spinner-wrap'} role="status">
      <span className="spinner" aria-hidden="true" />
      <span className="spinner-label">{label}</span>
    </div>
  );
}

export function PageLoading({ label = '불러오는 중…' }: { label?: string }) {
  return (
    <div className="page-loading">
      <span className="spinner" aria-hidden="true" />
      <span className="spinner-label">{label}</span>
    </div>
  );
}

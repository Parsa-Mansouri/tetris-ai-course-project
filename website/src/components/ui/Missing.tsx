export function Missing({ what }: { what: string }) {
  return <p className="empty">{what} is not available yet. It is created by the results pipeline.</p>;
}

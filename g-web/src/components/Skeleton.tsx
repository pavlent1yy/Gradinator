export default function Skeleton({ grid = false }: { grid?: boolean }) {
  return (
    <div className={grid ? 'skeleton skeleton-grid' : 'skeleton'} role="status" aria-label="Загрузка">
      {Array.from({ length: grid ? 6 : 4 }, (_, i) => (
        <div key={i} aria-hidden="true"><i /><i /><i /></div>
      ))}
    </div>
  );
}

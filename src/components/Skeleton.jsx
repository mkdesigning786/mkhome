// Loading placeholder blocks. <Skeleton h={80} /> or <SkeletonGrid count={4} h={110} cols="col-6 col-lg-3" />
export default function Skeleton({ h = 16, w = '100%', className = '' }) {
  return <div className={`mk-skeleton ${className}`} style={{ height: h, width: w }} aria-hidden="true" />;
}

export function SkeletonGrid({ count = 4, h = 110, cols = 'col-6 col-lg-3' }) {
  return (
    <div className="row g-3" role="status" aria-label="Loading">
      {Array.from({ length: count }, (_, i) => (
        <div className={cols} key={i}>
          <Skeleton h={h} />
        </div>
      ))}
    </div>
  );
}

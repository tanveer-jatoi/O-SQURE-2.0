export function SectionPlaceholderPage({ title, description }) {
  return (
    <div className="rounded-2xl bg-surface-container-lowest p-6 shadow-sm">
      <p className="font-label-sm text-label-sm uppercase tracking-wider text-on-surface-variant">
        Osqure Admin
      </p>
      <h2 className="mt-1 font-headline-lg text-headline-lg text-on-surface">{title}</h2>
      <p className="mt-2 text-body-md text-on-surface-variant">{description}</p>
    </div>
  );
}

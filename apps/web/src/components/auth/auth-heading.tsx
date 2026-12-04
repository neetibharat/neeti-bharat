/** The heading and the line under it on a signed-out screen. */
export function AuthHeading({ title, description }: { title: string; description: string }) {
  return (
    <>
      <h1 className="text-heading font-semibold tracking-tight text-fg">{title}</h1>
      <p className="mt-2 mb-8 text-body text-fg-muted">{description}</p>
    </>
  );
}

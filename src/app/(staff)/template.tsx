/** Each navigation re-mounts this wrapper, so the incoming screen eases in. Reduced motion removes the travel. */
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="animate-page-enter">{children}</div>
}

export const Panel = ({ children, className = '' }) => {
  return (
    <section
      className={`h-screen ${className}`.trim()}
    >
      {children}
    </section>
  )
}

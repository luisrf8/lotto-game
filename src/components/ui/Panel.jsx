export const Panel = ({ children, className = '' }) => {
  return (
    <section
      className={`h-full ${className}`.trim()}
    >
      {children}
    </section>
  )
}

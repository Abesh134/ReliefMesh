/** Two paths that cross and link: a request handed from one carrier to another. */
export function Mark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <path
        d="M4.2 21.6c1.9 3.9 7.3 4.6 10.2 1.4 2.6-2.9 2.2-6.4 4.3-9.6 1.9-2.9 5.6-3.5 9-1.9"
        stroke="#086353"
        strokeWidth="3.4"
        strokeLinecap="round"
      />
      <path d="M4.4 11.2c3.2-2.2 7.1-1.7 9.3 1" stroke="#162621" strokeWidth="3.4" strokeLinecap="round" />
      <path d="M18.9 20.1c2.1 3 5.8 3.5 8.9 1.3" stroke="#162621" strokeWidth="3.4" strokeLinecap="round" />
    </svg>
  )
}

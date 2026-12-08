// Questions that open, with FAQPage structured data built from the same text (shown and marked up never differ).
export type Qa = { q: string; a: string };

export function Faq({ items }: { items: Qa[] }) {
  const ld = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: items.map((x) => ({ '@type': 'Question', name: x.q, acceptedAnswer: { '@type': 'Answer', text: x.a } })),
  };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, '\u003c') }} />
      <div className="faq-list">
        {items.map((x) => (
          <details key={x.q} className="faq-item">
            <summary className="faq-summary">
              {x.q}
              <svg className="faq-plus" viewBox="0 0 20 20" aria-hidden><path d="M10 4v12M4 10h12" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
            </summary>
            <p className="faq-answer">{x.a}</p>
          </details>
        ))}
      </div>
    </>
  );
}

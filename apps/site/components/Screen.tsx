// A real product screen (design build, demo company data) in a plain frame with a caption.
export function Screen({ src, alt, caption, priority = false }: { src: string; alt: string; caption: string; priority?: boolean }) {
  return (
    <figure className="screen reveal">
      <img src={src} alt={alt} width={1600} height={1000} loading={priority ? 'eager' : 'lazy'} decoding="async" />
      <figcaption>{caption}</figcaption>
    </figure>
  );
}

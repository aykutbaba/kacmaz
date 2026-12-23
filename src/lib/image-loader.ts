/** The Xbox image server resizes on request, so our own server never touches images. */
export default function xboxImageLoader({
  src,
  width,
  quality,
}: {
  src: string;
  width: number;
  quality?: number;
}) {
  return `${src}?w=${width}&q=${quality ?? 80}`;
}

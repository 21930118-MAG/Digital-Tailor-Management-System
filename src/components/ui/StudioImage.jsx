import embeddedImages from "virtual:studio-images";
export default function StudioImage({ src, ...props }) {
  return <img {...props} src={embeddedImages[src] || src} />;
}

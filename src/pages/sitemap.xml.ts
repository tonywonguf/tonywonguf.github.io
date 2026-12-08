// The sitemap lists only the main page. Variant and review pages stay out (D8).
import site from "../content/site.json";
export function GET() {
  const body = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${site.siteUrl}</loc></url></urlset>\n`;
  return new Response(body, { headers: { "Content-Type": "application/xml" } });
}

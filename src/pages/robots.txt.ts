// robots.txt names no hidden path: a Disallow line would show the path to everyone.
import site from "../content/site.json";
export function GET() {
  return new Response(`User-agent: *\nAllow: /\n\nSitemap: ${site.siteUrl}sitemap.xml\n`);
}

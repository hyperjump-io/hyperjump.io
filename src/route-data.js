import { defineRouteMiddleware } from "@astrojs/starlight/route-data";
import logo from "./assets/logo.svg?raw";

export const onRequest = defineRouteMiddleware(({ locals }) => {
  const { id, entry, pagination, sidebar } = locals.starlightRoute;

  // Puts the logo in the landing page's hero inline, so CSS can color it.
  // Frontmatter can't import it, so it's added here. Only the landing page,
  // whose id is "", has it: the 404 page has a hero too, and the logo would
  // make it look like a second landing page.
  if (id === "") {
    entry.data.hero.image = { html: logo };
  }

  // The previous and next links stay in the page's package, the first
  // segment of its path, so they don't go from one package's last page to
  // the next package's first in a topic with several. A topic's front page
  // isn't a package's, so it has neither.
  const section = id.split("/")[0];
  for (const direction of ["prev", "next"]) {
    const link = pagination[direction];
    if (link && link.href.split("/")[1] !== section) {
      pagination[direction] = undefined;
    }
  }

  // A page the sidebar doesn't list, like a lint rule's, has the closest
  // page above it as the current one, like the list of rules. Without a
  // current page, nothing is highlighted, and the group it's in is closed.
  const links = linksOf(sidebar);
  if (!links.some((link) => link.isCurrent)) {
    const above = links.filter(({ href }) => href !== "/" && href.endsWith("/") && `/${id}/`.startsWith(href));
    if (above.length > 0) {
      above.reduce((a, b) => b.href.length > a.href.length ? b : a).isCurrent = true;
    }
  }
});

function linksOf(entries) {
  return entries.flatMap((entry) => entry.type === "group" ? linksOf(entry.entries) : [entry]);
}

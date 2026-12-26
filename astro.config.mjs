import { defineConfig } from "astro/config";
import { satteri } from "@astrojs/markdown-satteri";
import starlight from "@astrojs/starlight";
import starlightBlog from "starlight-blog";
import starlightLinksValidator from "starlight-links-validator";
import starlightSidebarTopics from "starlight-sidebar-topics";
import siteLinks from "./plugins/site-links.js";
import versionMarkers from "./plugins/version-markers.js";
import lintMessages from "./plugins/lint-messages.js";
import pluginJsonSchema from "./plugins/expressive-code-json-schema.js";
import pluginReporter from "./plugins/expressive-code-reporter.js";
import pluginTypeErrors from "./plugins/expressive-code-type-errors.js";
import pluginLabels from "./plugins/expressive-code-labels.js";
import { topics, topicPages } from "./sidebar.js";
import { redirects } from "./redirects.js";

export default defineConfig({
  site: "https://hyperjump.io",
  redirects,
  markdown: {
    processor: satteri({ mdastPlugins: [siteLinks, versionMarkers, lintMessages] })
  },
  integrations: [
    starlight({
      title: "Hyperjump",
      components: { SiteTitle: "./src/components/SiteTitle.astro" },
      routeMiddleware: "./src/route-data.js",
      expressiveCode: {
        plugins: [pluginLabels(), pluginJsonSchema(), pluginTypeErrors(), pluginReporter()],
        // Stock themes, so any could be swapped in without restyling
        themes: ["kanagawa-dragon", "ayu-light"],
        // JRef is JSON, highlighted as JSON before its references are marked
        // (plugins/expressive-code-json-schema.js)
        shiki: { langAlias: { jref: "json" } },
        // A block's title says what it is (plugins/expressive-code-labels.js),
        // so its header is a caption in the code's background, over a
        // hairline, not an editor's tab bar, which reads as a file name
        styleOverrides: {
          frames: {
            editorTabBarBackground: ({ resolveSetting }) => resolveSetting("codeBackground"),
            // Transparent, since the hairline is the header's background,
            // under the title
            editorActiveTabBackground: "transparent",
            editorActiveTabBorderColor: "transparent",
            editorActiveTabIndicatorTopColor: "transparent",
            editorActiveTabIndicatorBottomColor: "transparent",
            editorTabBarBorderBottomColor: ({ resolveSetting }) => resolveSetting("borderColor")
          },
          // A highlighted line has the theme's colors for search matches
          textMarkers: {
            markBackground: ({ theme }) => theme.colors["editor.findMatchHighlightBackground"],
            markBorderColor: ({ theme }) => theme.colors["editor.findMatchBackground"]
          }
        },
        defaultProps: {
          overridesByLang: {
            // A command has the same frame as other code, titled
            // "Terminal", not a terminal window's, with its three dots
            "bash,sh,shell": { frame: "code" }
          }
        }
      },
      favicon: "/favicon.svg",
      social: [{ icon: "github", label: "GitHub", href: "https://github.com/hyperjump-io" }],
      customCss: [
        "@fontsource/ibm-plex-sans/400.css",
        "@fontsource/ibm-plex-sans/600.css",
        "@fontsource/ibm-plex-mono/400.css",
        "./src/styles/custom.css"
      ],
      plugins: [
        // The landing page, the 404 page, the legend for schema examples, and
        // the blog aren't a package's.
        starlightSidebarTopics(topics, {
          topics: topicPages,
          exclude: ["/", "/404", "/reading-schemas", "/blog", "/blog/**"]
        }),
        // After sidebar topics, so the blog's sidebar replaces the one
        // Starlight builds for excluded pages
        starlightBlog(),
        starlightLinksValidator()
      ]
    })
  ]
});

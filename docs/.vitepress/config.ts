import type { DefaultTheme } from 'vitepress'
import { transformerTwoslash } from '@shikijs/vitepress-twoslash'
import { createTwoslasher } from '@unocss/twoslash'
import { defineConfig } from 'vitepress'
import { groupIconMdPlugin } from 'vitepress-plugin-group-icons'
import llmstxt from 'vitepress-plugin-llms'
import { version } from '../../package.json' with { type: 'json' }

const ogUrl = 'https://unocss.dev/'
const ogImage = `${ogUrl}og.png#1`
const title = 'UnoCSS'
const description = 'The instant on-demand Atomic CSS engine'

const Guides = [
  { text: 'Getting Started', link: '/guide/' },
  { text: 'Why UnoCSS?', link: '/guide/why' },
  { text: 'Presets', link: '/guide/presets' },
  { text: 'Style reset', link: '/guide/style-reset' },
  { text: 'Config file', link: '/guide/config-file' },
  { text: 'Extracting & Safelist', link: '/guide/extracting' },
] satisfies DefaultTheme.NavItemWithLink[]

const Configs = [
  { text: 'Overview', link: '/config/' },
  { text: 'Rules', link: '/config/rules' },
  { text: 'Variants', link: '/config/variants' },
  { text: 'Shortcuts', link: '/config/shortcuts' },
  { text: 'Theme', link: '/config/theme' },
  { text: 'Extractors', link: '/config/extractors' },
  { text: 'Preflights', link: '/config/preflights' },
  { text: 'Safelist', link: '/config/safelist' },
  { text: 'Layers', link: '/config/layers' },
  { text: 'Presets', link: '/config/presets' },
  { text: 'Transformers', link: '/config/transformers' },
  { text: 'Processors', link: '/config/processors' },
  { text: 'AutoComplete', link: '/config/autocomplete' },
] satisfies DefaultTheme.NavItemWithLink[]

const Integrations = [
  { text: 'Vite', link: '/integrations/vite' },
  { text: 'Nuxt', link: '/integrations/nuxt' },
  { text: 'Next', link: '/integrations/next' },
  { text: 'Astro', link: '/integrations/astro' },
  { text: 'Svelte Scoped', link: '/integrations/svelte-scoped' },
  { text: 'Webpack', link: '/integrations/webpack' },
  { text: 'Rollup and Rolldown', link: '/integrations/rollup' },
  { text: 'Runtime', link: '/integrations/runtime' },
  { text: 'CLI', link: '/integrations/cli' },
  { text: 'PostCSS', link: '/integrations/postcss' },
  { text: 'ESLint', link: '/integrations/eslint' },
  { text: 'Twoslash', link: '/integrations/twoslash' },
  { text: 'LSP Support', link: '/integrations/lsp' },
  { text: 'VS Code Extension', link: '/integrations/vscode' },
  { text: 'JetBrains IDE Plugin', link: '/integrations/jetbrains' },
  { text: 'Zed Extension', link: '/integrations/zed' },
] satisfies DefaultTheme.NavItemWithLink[]

const Presets = [
  { text: 'Mini', link: '/presets/mini' },
  { text: 'Wind3', link: '/presets/wind3' },
  { text: 'Wind4', link: '/presets/wind4' },
  { text: 'Icons', link: '/presets/icons' },
  { text: 'Attributify', link: '/presets/attributify' },
  { text: 'Typography', link: '/presets/typography' },
  { text: 'Web fonts', link: '/presets/web-fonts' },
  { text: 'Legacy Compat', link: '/presets/legacy-compat' },
  { text: 'Tagify', link: '/presets/tagify' },
  { text: 'Rem to px', link: '/presets/rem-to-px' },
] satisfies DefaultTheme.NavItemWithLink[]

const Transformers = [
  { text: 'Variant Group', link: '/transformers/variant-group' },
  { text: 'Directives', link: '/transformers/directives' },
  { text: 'Compile Class', link: '/transformers/compile-class' },
  { text: 'Attributify JSX', link: '/transformers/attributify-jsx' },
] satisfies DefaultTheme.NavItemWithLink[]

const Extractors = [
  { text: 'Pug Extractor', link: '/extractors/pug' },
  { text: 'MDC Extractor', link: '/extractors/mdc' },
  { text: 'Svelte Extractor', link: '/extractors/svelte' },
  { text: 'Arbitrary Variants Extractor', link: '/extractors/arbitrary-variants' },
] satisfies DefaultTheme.NavItemWithLink[]

const Processors = [
  { text: 'Lightning CSS', link: '/processors/lightningcss' },
] satisfies DefaultTheme.NavItemWithLink[]

const Tools = [
  { text: 'Inspector', link: '/tools/inspector' },
  { text: 'Core', link: '/tools/core' },
  { text: 'Autocomplete', link: '/tools/autocomplete' },
] satisfies DefaultTheme.NavItemWithLink[]

const Resources: DefaultTheme.NavItemWithLink[] = [
  { text: 'Interactive Docs', link: '/interactive/', target: '_blank' },
  { text: 'Playground', link: '/play/', target: '_blank' },
  { text: 'Tutorial', link: 'https://tutorial.unocss.dev/', target: '_blank' },
]

const Introes: DefaultTheme.NavItemWithLink[] = [
  { text: 'Team', link: '/team' },
]

const Nav: DefaultTheme.NavItem[] = [
  {
    text: 'Guide',
    items: [
      {
        text: 'Guide',
        items: Guides,
      },
    ],
    activeMatch: '^/guide/',
  },
  {
    text: 'Integrations',
    items: [
      {
        text: 'Overview',
        link: '/integrations/',
      },
      {
        text: 'Integrations',
        items: Integrations,
      },
      {
        text: 'Examples',
        link: '/integrations/#examples',
      },
    ],
    activeMatch: '^/integrations/',
  },
  {
    text: 'Config',
    items: [
      {
        text: 'Config File',
        link: '/guide/config-file',
      },
      {
        text: 'Concepts',
        items: Configs,
      },
    ],
    activeMatch: '^/config/',
  },
  {
    text: 'Presets',
    items: [
      {
        text: 'Overview',
        link: '/presets/',
      },
      {
        text: 'Community Presets',
        link: 'https://github.com/unocss-community',
      },
      {
        text: 'Presets',
        items: Presets,
      },
      {
        text: 'Transformers',
        items: Transformers,
      },
      {
        text: 'Extractors',
        items: Extractors,
      },
      {
        text: 'Processors',
        items: Processors,
      },
    ],
    activeMatch: '^/(presets|transformers|extractors|processors)/',
  },
  {
    text: 'Resources',
    items: [
      ...Resources,
      {
        items: Introes,
      },
    ],
  },
  {
    text: `v${version}`,
    items: [
      {
        text: 'Release Notes',
        link: 'https://github.com/unocss/unocss/releases',
      },
      {
        text: 'Contributing',
        link: 'https://github.com/unocss/unocss/blob/main/.github/CONTRIBUTING.md',
      },
      {
        component: 'RainbowAnimationSwitcher',
        props: {
          text: 'Rainbow Animation',
        },
      },
    ],
  },
]

const SidebarGuide: DefaultTheme.SidebarItem[] = [
  {
    text: 'Guides',
    items: Guides,
  },
  {
    text: 'Integrations',
    items: [
      {
        text: 'Overview',
        link: '/integrations/',
      },
      ...Integrations,
      {
        text: 'Examples',
        link: '/integrations/#examples',
      },
    ],
  },
  {
    text: 'Config',
    link: '/config/',
  },
  {
    text: 'Presets',
    link: '/presets/',
  },
]

const SidebarPresets: DefaultTheme.SidebarItem[] = [
  {
    text: 'Overview',
    link: '/presets/',
  },
  {
    text: 'Presets',
    collapsed: false,
    items: Presets,
  },
  {
    text: 'Community Presets',
    link: 'https://github.com/unocss-community',
  },
  {
    text: 'Transformers',
    collapsed: false,
    items: Transformers,
  },
  {
    text: 'Extractors',
    collapsed: false,
    items: Extractors,
  },
  {
    text: 'Processors',
    collapsed: false,
    items: Processors,
  },
  {
    text: 'Other Packages',
    collapsed: false,
    items: Tools,
  },
]

const SidebarConfig: DefaultTheme.SidebarItem[] = [
  {
    text: 'Config',
    collapsed: false,
    items: Configs,
  },
  {
    text: 'Config File',
    link: '/guide/config-file',
  },
]

export default defineConfig({
  lang: 'en-US',
  locales: {
    root: {
      label: 'English',
      lang: 'en',
    },
    en: {
      label: 'Русский',
      lang: 'ru',
      link: 'https://dragomano.github.io/unocss-russian/',
    },
  },
  title,
  titleTemplate: title,
  description,
  outDir: './dist',
  head: [
    [
      'link',
      { rel: 'icon', href: '/favicon.svg', type: 'image/svg+xml' },
    ],
    [
      'link',
      {
        rel: 'alternate icon',
        href: '/favicon.ico',
        type: 'image/png',
        sizes: '16x16',
      },
    ],
    [
      'meta',
      { name: 'author', content: 'Anthony Fu' },
    ],
    [
      'meta',
      { property: 'og:type', content: 'website' },
    ],
    [
      'meta',
      { name: 'og:title', content: title },
    ],
    [
      'meta',
      { name: 'og:description', content: description },
    ],
    [
      'meta',
      { property: 'og:image', content: ogImage },
    ],
    [
      'meta',
      { name: 'twitter:title', content: title },
    ],
    [
      'meta',
      { name: 'twitter:card', content: 'summary_large_image' },
    ],
    [
      'meta',
      { name: 'twitter:image', content: ogImage },
    ],
    [
      'meta',
      { name: 'twitter:site', content: '@antfu7' },
    ],
    [
      'meta',
      { name: 'twitter:url', content: ogUrl },
    ],
    [
      'link',
      {
        rel: 'search',
        type: 'application/opensearchdescription+xml',
        href: '/search.xml',
        title: 'UnoCSS',
      },
    ],
  ],
  lastUpdated: true,
  cleanUrls: true,
  ignoreDeadLinks: [/^\/play/, /^\/interactive/, /:\/\/localhost/],

  markdown: {
    languages: ['html', 'vue'],
    theme: {
      light: 'vitesse-light',
      dark: 'vitesse-dark',
    },
    // Preload the grammars the twoslash transformers depend on, so a cold
    // build can't race on a lazily-loaded language ("Language `html` not
    // found") — otherwise intermittent in the Netlify deploy build.
    languages: ['vue', 'html'],
    codeTransformers: [
      transformerTwoslash({
        processHoverInfo: info => info.replace(/_unocss_core\./g, ''),
      }),
      transformerTwoslash({
        langs: ['vue', 'html'],
        twoslasher: createTwoslasher(),
      }),
    ],
    config(md) {
      md.use(groupIconMdPlugin)
    },
  },

  vite: {
    plugins: [
      ...llmstxt({
        domain: 'https://unocss.dev',
      }),
    ],
  },

  themeConfig: {
    logo: '/logo.svg',
    nav: Nav,
    search: {
      provider: 'local',
    },
    sidebar: {
      '/guide/': SidebarGuide,
      '/integrations/': SidebarGuide,

      '/tools/': SidebarPresets,
      '/presets/': SidebarPresets,
      '/transformers/': SidebarPresets,
      '/extractors/': SidebarPresets,
      '/processors/': SidebarPresets,

      '/config/': SidebarConfig,
    },
    editLink: {
      pattern: 'https://github.com/unocss/unocss/edit/main/docs/:path',
      text: 'Suggest changes to this page',
    },
    socialLinks: [
      { icon: 'bluesky', link: 'https://bsky.app/profile/unocss.dev' },
      { icon: 'github', link: 'https://github.com/unocss/unocss' },
      { icon: 'discord', link: 'https://chat.antfu.me' },
    ],
    footer: {
      message: 'Released under the MIT License.',
      copyright: 'Copyright © 2021-PRESENT Anthony Fu',
    },
  },
})

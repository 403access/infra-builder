import type { Config } from '@docusaurus/types';
import type { Options } from '@docusaurus/preset-classic';

const docsBaseUrl = (process.env.DOCS_BASE_URL ?? '/docs/').replace(/\/*$/, '/');
const siteUrl = process.env.SITE_URL ?? 'https://403access.github.io';
const repoUrl = 'https://github.com/403access/infra-builder';

const config: Config = {
  title: 'Infra Builder',
  tagline: 'Design, simulate, compile and operate infrastructure.',
  favicon: 'img/favicon.svg',
  url: siteUrl,
  baseUrl: docsBaseUrl,
  trailingSlash: true,
  organizationName: '403access',
  projectName: 'infra-builder',
  onBrokenLinks: 'throw',
  markdown: {
    mermaid: true,
    hooks: {
      onBrokenMarkdownLinks: 'warn',
    },
  },
  themes: ['@docusaurus/theme-mermaid'],
  i18n: { defaultLocale: 'en', locales: ['en'] },
  presets: [
    [
      'classic',
      {
        docs: {
          path: '../../docs',
          routeBasePath: '/',
          sidebarPath: './sidebars.ts',
          editUrl: `${repoUrl}/tree/main/docs/`,
          showLastUpdateTime: false,
        },
        blog: false,
        theme: {
          customCss: './src/css/custom.css',
        },
      } satisfies Options,
    ],
  ],
  themeConfig: {
    image: 'img/social-card.svg',
    colorMode: {
      defaultMode: 'dark',
      disableSwitch: false,
      respectPrefersColorScheme: false,
    },
    navbar: {
      title: 'Infra Builder',
      logo: { alt: 'Infra Builder', src: 'img/logo.svg' },
      items: [
        { to: '/', label: 'Overview', position: 'left' },
        { to: '/roadmap', label: 'Roadmap', position: 'left' },
        { to: '/plugin-sdk', label: 'Plugin SDK', position: 'left' },
        { to: '/api-reference', label: 'API', position: 'left' },
        { href: repoUrl, label: 'GitHub', position: 'right' },
      ],
    },
    footer: {
      style: 'light',
      links: [
        {
          title: 'Product',
          items: [
            { label: 'Overview', to: '/' },
            { label: 'Roadmap', to: '/roadmap' },
            { label: 'Product specification', to: '/product-specification' },
          ],
        },
        {
          title: 'Build',
          items: [
            { label: 'Plugin SDK', to: '/plugin-sdk' },
            { label: 'API reference', to: '/api-reference' },
            { label: 'Testing', to: '/testing' },
          ],
        },
        {
          title: 'Project',
          items: [
            { label: 'GitHub', href: repoUrl },
            { label: 'Issues', href: `${repoUrl}/issues` },
            { label: 'MIT license', href: `${repoUrl}/blob/main/LICENSE` },
          ],
        },
      ],
      copyright: `Built with Bun, React, Drizzle and too much YAML. © ${new Date().getFullYear()} Infra Builder.`,
    },
    prism: {
      additionalLanguages: ['bash', 'yaml', 'json', 'ini'],
    },
    docs: {
      sidebar: {
        hideable: true,
      },
    },
    mermaid: {
      theme: { light: 'default', dark: 'dark' },
    },
  },
};

export default config;

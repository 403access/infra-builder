import type { SidebarsConfig } from '@docusaurus/plugin-content-docs';

const sidebars: SidebarsConfig = {
  docs: [
    {
      type: 'category',
      label: 'Getting started',
      collapsible: false,
      items: ['introduction', 'sample-projects', 'deployment'],
    },
    {
      type: 'category',
      label: 'Concepts',
      items: ['project-definition'],
    },
    {
      type: 'category',
      label: 'Roadmap',
      items: [
        'roadmap',
        'roadmaps/foundation',
        'roadmaps/builder-docker-compose',
        'roadmaps/operations-console',
        'roadmaps/backup-audit',
        'roadmaps/marketing-docs-release',
      ],
    },
    {
      type: 'category',
      label: 'Specifications',
      items: ['product-specification', 'technical-specification'],
    },
    {
      type: 'category',
      label: 'Extend',
      items: ['plugin-sdk'],
    },
    {
      type: 'category',
      label: 'Reference',
      items: ['api-reference', 'testing'],
    },
  ],
};

export default sidebars;

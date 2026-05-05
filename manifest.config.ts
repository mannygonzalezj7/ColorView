import { defineManifest } from '@crxjs/vite-plugin'

export default defineManifest({
  manifest_version: 3,
  name: 'ColorView',
  version: '1.0.0',
  description:
    'Enhance contrast for protanopia, deuteranopia, and tritanopia across web pages and images.',
  permissions: ['storage', 'scripting'],
  host_permissions: ['<all_urls>'],
  icons: {
    16: 'public/icons/icon-16.png',
    48: 'public/icons/icon-48.png',
    128: 'public/icons/icon-128.png',
  },
  action: {
    default_icon: {
      16: 'public/icons/icon-16.png',
      48: 'public/icons/icon-48.png',
      128: 'public/icons/icon-128.png',
    },
    default_title: 'ColorView',
  },
  background: {
    service_worker: 'src/background.ts',
    type: 'module',
  },
  content_scripts: [
    {
      js: ['src/content/index.ts'],
      matches: ['<all_urls>'],
      run_at: 'document_idle',
    },
  ],
  web_accessible_resources: [
    {
      resources: ['src/popup/assets/colorview.svg'],
      matches: ['<all_urls>'],
    },
  ],
})

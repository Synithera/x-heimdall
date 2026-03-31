import { defineManifest } from '@crxjs/vite-plugin'

export default defineManifest({
  manifest_version: 3,
  name: 'X Heimdall',
  version: '1.0.0',
  description: 'Detect who doesn\'t follow you back on X',
  action: {
    default_popup: 'src/popup/index.html',
    default_icon: {
      '16': 'icons/icon16.png',
      '48': 'icons/icon48.png',
      '128': 'icons/icon128.png',
    },
  },
  background: {
    service_worker: 'src/background/index.ts',
    type: 'module',
  },
  content_scripts: [
    {
      matches: ['https://x.com/*'],
      js: ['src/content/index.tsx'],
      run_at: 'document_end',
    },
  ],
  permissions: ['storage', 'tabs', 'scripting'],
  host_permissions: ['https://x.com/*'],
  icons: {
    '16': 'icons/icon16.png',
    '48': 'icons/icon48.png',
    '128': 'icons/icon128.png',
  },
})

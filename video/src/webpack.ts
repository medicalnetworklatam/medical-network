import type { WebpackOverrideFn } from '@remotion/bundler'

/** Lets the video's code read GUION.md as plain text (src/guion.ts turns
    it into scenes). Used by remotion.config.ts and scripts/stills.ts. */
export const readMarkdownAsText: WebpackOverrideFn = (config) => ({
  ...config,
  module: {
    ...config.module,
    rules: [...(config.module?.rules ?? []), { test: /\.md$/, type: 'asset/source' }],
  },
})

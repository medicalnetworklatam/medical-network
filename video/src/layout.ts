/* Where things sit in the 1920 × 1080 picture */

export const VIDEO = { width: 1920, height: 1080 }

/** The drawn browser window: its page area shows a 1440 × 900 screenshot
    at its own size (1 CSS pixel of the site = 1 pixel of the video) */
export const WINDOW = { x: 240, y: 30, barHeight: 46, width: 1440, height: 900 }

/** The band under the window where the subtitles go */
export const SUBTITLE_TOP = WINDOW.y + WINDOW.barHeight + WINDOW.height

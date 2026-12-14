import { Config } from '@remotion/cli/config'
import { readMarkdownAsText } from './src/webpack.ts'

/* Settings for "npm run render" and "npm run studio".

   The export (DECISIONS.md, 14 Dec 2026): H.264 in an .mp4, about
   1.5 Mbit/s for the picture and 128 kbit/s for the sound, so 3 minutes
   stay around 37 MB, under the 50 MB limit for news videos. */
Config.setCodec('h264')
Config.setVideoBitrate('1500k')
Config.setAudioBitrate('128k')
Config.setVideoImageFormat('jpeg')
Config.setJpegQuality(92)
Config.setOverwriteOutput(true)

// GUION.md is read as plain text (src/guion.ts turns it into scenes)
Config.overrideWebpackConfig(readMarkdownAsText)

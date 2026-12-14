// Files Remotion's bundler can import: fonts give their address, GUION.md its text
declare module '*.woff2' {
  const url: string
  export default url
}
declare module '*.md' {
  const text: string
  export default text
}

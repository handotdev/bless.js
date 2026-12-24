// esbuild inject binds only free uses of Buffer in this server bundle.
// The trailing slash selects the portable npm package inside the build.
export { Buffer } from 'buffer/'

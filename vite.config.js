// GitHub Pages serves the site from /<repo>/, so assets need that prefix — but
// only in CI. Locally the dev server runs at the root and a hardcoded base
// would break every asset URL.
const base = process.env.GITHUB_ACTIONS ? '/borji-note-balance/' : '/';

export default {
  base,
  server: {
    // Dual-stack: '::' accepts IPv4-mapped connections too, so http://localhost,
    // http://127.0.0.1 and http://[::1] all answer. Binding '127.0.0.1' would listen
    // on IPv4 only, which browsers (resolving ::1 first on macOS) fail to reach.
    host: '::',
    port: Number(process.env.PORT) || 5184
  },
  build: { target: 'es2020' }
};

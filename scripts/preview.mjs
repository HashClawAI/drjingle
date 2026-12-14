// Shared by Astro dev and the static preview. Only expose the public monitor reads.
export const monitorProxy = {
  '^/patoshi-live/api/(status|events|hits(\\?limit=\\d{1,3})?)$': {
    target: 'https://monitor.drjingle.com',
    changeOrigin: true,
    rewrite: path => path.slice('/patoshi-live'.length),
    bypass(req) {
      if (req.method !== 'GET') return false;
      delete req.headers.cookie;
      delete req.headers.authorization;
      delete req.headers.referer;
    },
  },
};

export default {
  appType: 'mpa',
  preview: { host: '127.0.0.1', port: 4321, strictPort: true, proxy: monitorProxy },
};

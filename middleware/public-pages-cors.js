const pagesOrigin = 'https://noellebukari.github.io';

function isPublicRead(path) {
  return path === '/routes' ||
    /^\/routes\/[1-9]\d*(?:\/reports)?$/.test(path) ||
    path === '/reports/recent' ||
    path === '/safety-guides';
}

function allowPagesPublicReads(req, res, next) {
  const path = req.originalUrl.split('?')[0].replace(/^\/api(?=\/|$)/, '');
  if (req.method === 'GET' && req.headers.origin === pagesOrigin && isPublicRead(path)) {
    res.set('Access-Control-Allow-Origin', pagesOrigin);
    res.vary('Origin');
  }
  next();
}

module.exports = { allowPagesPublicReads, isPublicRead, pagesOrigin };

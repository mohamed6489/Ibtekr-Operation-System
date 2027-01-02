// The storage's door in memory, with the host's own rules: a bucket is private, it takes the size and the types written
// on it, a link for an upload works once, and a link for a download works for its own path until it ends.
const OBJECT = /^\/storage\/v1\/object\/(upload\/sign|sign|authenticated|)\/?(.*)$/;
const TWO_HOURS = 7200;

const json = (status, body) => ({
  status,
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(body),
});
const missing = () => json(404, { statusCode: '404', error: 'not_found', message: 'Object not found' });
const closed = () => json(400, { statusCode: '403', error: 'Unauthorized', message: 'invalid signature' });
const bucketOf = (path) => path.split('/')[0];

/** The buckets as the migrations made them: what each one takes. */
async function bucketsOf(pg) {
  const { rows } = await pg.query(
    'select id, file_size_limit as most, allowed_mime_types as types from storage.buckets',
  );
  return new Map(rows.map((row) => [row.id, row]));
}

/** Why a bucket does not take this file, as the host would say it. */
function refusedBy({ most, types }, { bytes, type }) {
  if (most && bytes.length > Number(most)) return json(413, { statusCode: '413', error: 'Payload too large' });
  if (types?.length && !types.includes(type)) return json(415, { statusCode: '415', error: 'invalid_mime_type' });
  return null;
}

/** The file inside a body: supabase-js sends a form, a plain `fetch` sends the bytes. */
async function fileIn(body, type) {
  if (!type.startsWith('multipart/form-data')) return { bytes: body, type };
  const form = await new Response(body, { headers: { 'content-type': type } }).formData();
  const file = [...form.values()].find((value) => typeof value !== 'string');
  return { bytes: Buffer.from(await file.arrayBuffer()), type: file.type };
}

/** The links that were given: each one for a path and a way, until its time ends. */
function linksOf() {
  const all = new Map();
  return {
    give(way, path, seconds) {
      const token = crypto.randomUUID();
      all.set(token, { way, path, until: Date.now() + seconds * 1000 });
      return token;
    },
    opens(url, way, path) {
      const link = all.get(url.searchParams.get('token'));
      return link?.way === way && link.path === path && link.until > Date.now();
    },
    spend: (url) => all.delete(url.searchParams.get('token')),
  };
}

/** What a visitor with a link may do: put one file where the link says, and read one. */
const linkWays = (links, give, put) => ({
  'PUT upload/sign': (path, ask) => put(path, ask),
  'GET sign': (path, { url }) => (links.opens(url, 'down', path) ? give(path) : closed()),
});

/** What only the server may ask: a link for an upload, one or many for a download, the bytes, and a deletion. */
const serverWays = (files, links, give) => ({
  'POST upload/sign': (path) =>
    json(200, { url: `/object/upload/sign/${path}?token=${links.give('up', path, TWO_HOURS)}` }),
  // one path, or a list of them inside a bucket: a file that is not there has no link
  'POST sign': (path, { body }) => {
    const { paths, expiresIn } = JSON.parse(body);
    const linkOf = (one) => `/object/sign/${one}?token=${links.give('down', one, expiresIn)}`;
    if (!paths) return json(200, { signedURL: linkOf(path) });
    return json(
      200,
      paths.map((name) =>
        files.has(`${path}/${name}`)
          ? { path: name, error: null, signedURL: linkOf(`${path}/${name}`) }
          : { path: name, error: 'Either the object does not exist or you do not have access to it', signedURL: null }
      ),
    );
  },
  'GET ': (path) => give(path),
  'GET authenticated': (path) => give(path),
  'DELETE ': (path, { body }) => {
    const gone = (JSON.parse(body).prefixes || []).filter((one) => files.delete(`${path}/${one}`));
    return json(200, gone.map((name) => ({ name })));
  },
});

/** The door over the files. `isServer(authorization)`: nobody else signs, reads without a link, or deletes. */
export async function storageOf(pg, isServer) {
  const buckets = await bucketsOf(pg);
  const files = new Map();
  const links = linksOf();
  const give = (path) => {
    const file = files.get(path);
    return file ? { status: 200, headers: { 'content-type': file.type }, body: file.bytes } : missing();
  };
  const put = async (path, { url, body, headers }) => {
    if (!links.opens(url, 'up', path)) return closed();
    const file = await fileIn(body, headers['content-type'] || '');
    const no = refusedBy(buckets.get(bucketOf(path)), file);
    if (no) return no;
    links.spend(url);
    files.set(path, file);
    return json(200, { Key: path });
  };
  const open = linkWays(links, give, put);
  const held = serverWays(files, links, give);
  return {
    answer(ask) {
      const [, way = '', path = ''] = OBJECT.exec(decodeURIComponent(ask.url.pathname)) ?? [];
      if (!buckets.has(bucketOf(path))) return missing();
      const key = `${ask.method} ${way}`;
      const act = open[key] ?? (isServer(ask.headers.authorization || '') ? held[key] : closed);
      return act ? act(path, ask) : json(405, { error: 'not built here' });
    },
  };
}
